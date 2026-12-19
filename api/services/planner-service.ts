import { mapRowsToDessV2 } from '../../lib/dess-mapper.ts';
import { availableParallelism } from 'node:os';
import { buildLP } from '../../lib/build-lp.ts';
import { parseSolution, type HighsSolution } from '../../lib/parse-solution.ts';
import { buildPlanSummary } from '../../lib/plan-summary.ts';
import { extractRebalanceWindow, type RebalanceWindow } from '../../lib/lp-vars.ts';
import type { SolverConfig, PlanSummary, PlanRow, TimeSeries } from '../../lib/types.ts';
import { buildSolverConfigFromSettings } from './config-builder.ts';
import { loadSettings, saveSettings } from './settings-store.ts';
import { loadData, saveData } from './data-store.ts';
import { applyPredictionAdjustmentsToData, pruneExpiredPredictionAdjustments } from './prediction-adjustments.ts';
import { normalizeEvScheduleEntries, recordEvLastState } from './ev-schedule-entries.ts';
import { fetchHaEntityState } from './ha-client.ts';
import { loadEvChargeState, updateEvChargeTracking } from './ev-charge-state-store.ts';
import { isEvParked, isNewParkedEvSocSample, parseEvSocSample } from './ev-soc-policy.ts';
import { getQuarterStart } from '../../lib/time-series-utils.ts';
import { refreshSeriesFromVrmAndPersist } from './vrm-refresh.ts';
import { refreshPriceForecastAndPersist } from './price-forecast-service.ts';
import { refreshPublishedPriceFallback } from './published-price-fallback.ts';
import { isDynamicEssScheduleValid, setDynamicEssSchedule } from './mqtt-service.ts';
import { getMonthlyCalibrationWindow, getRebalanceNudge, MONTHLY_CALIBRATION_OVERDUE_GRACE_DAYS, recordFullSocObservation, type RebalanceNudge } from './rebalance-nudge.ts';
import { getSolverInputsVersion } from './solver-inputs-version.ts';
import { solveLp } from './solve-runner.ts';
import { buildWarmStartColumns } from '../../lib/warm-start.ts';
import type { PlanRowWithDess, Data, Settings } from '../types.ts';
import { recordSuccessfulVictronPush } from './victron-push-state.ts';

// How many slots we push into Dynamic ESS
const DESS_SLOTS = 4;
let pushedPlanComputedAtMs: number | null = null;
// Default upper bound for every HiGHS solve, in seconds.
const DEFAULT_SOLVE_TIME_LIMIT_S = 30;
// Large Green horizons use the proven 2% gap to stay within the solve limit.
// The native parallel build helps performance but does not guarantee that
// every hard model will reach a tighter gap in time.
// Hardware writes still require HiGHS to report Optimal.

export type { RebalanceWindow };

export interface ComputePlanResult {
  cfg: SolverConfig;
  data: Data;
  /** Wall-clock time the solve finished; lets clients judge cache freshness. */
  computedAtMs: number;
  /** Solver-inputs version this plan was built from; see solver-inputs-version.ts. */
  inputsVersion: number;
  /**
   * True when settings/data changed while the solve was running on the worker
   * (the await opens a window the old synchronous solve never had). Such a
   * plan is display-only: post-solve bookkeeping was skipped and hardware
   * writes are refused — the caller should recompute.
   */
  inputsChangedDuringSolve: boolean;
  /** Extended horizon: prices past this instant are forecast, not actuals. */
  pricesKnownUntilMs: number | null;
  /** Non-fatal reason a requested Victron write was skipped because pushing is disabled. */
  victronPushSkippedReason?: string;
  timing: { startMs: number; stepMin: number };
  result: HighsSolution;
  rows: PlanRowWithDess[];
  summary: PlanSummary;
  rebalanceWindow?: RebalanceWindow;
  rebalanceNudge: RebalanceNudge;
  monthlyCalibration: {
    enabled: boolean;
    state: 'disabled' | 'waiting' | 'searching' | 'scheduled' | 'active';
    searchAtMs: number | null;
    deadlineMs: number | null;
    scheduledAtMs: number | null;
  };
}

function roundPower(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function valueAtTimestampPrecomputed(series: TimeSeries, timestampMs: number, startMs: number, stepMs: number): number | null {
  if (!Number.isFinite(startMs) || !Number.isFinite(stepMs) || stepMs <= 0) return null;
  const index = Math.floor((timestampMs - startMs) / stepMs);
  if (index < 0 || index >= series.values.length) return null;
  const value = Number(series.values[index]);
  return Number.isFinite(value) ? roundPower(value) : null;
}

function attachOriginalPredictionValues(rows: PlanRow[], data: Data): PlanRow[] {
  const loadStartMs = new Date(data.load.start).getTime();
  const loadStepMs = (data.load.step ?? 15) * 60_000;
  const pvStartMs = new Date(data.pv.start).getTime();
  const pvStepMs = (data.pv.step ?? 15) * 60_000;

  return rows.map(row => {
    const originalLoad = valueAtTimestampPrecomputed(data.load, row.timestampMs, loadStartMs, loadStepMs);
    const originalPv = valueAtTimestampPrecomputed(data.pv, row.timestampMs, pvStartMs, pvStepMs);
    const hasLoad = originalLoad != null && Math.abs(originalLoad - row.load) > 0.001;
    const hasPv = originalPv != null && Math.abs(originalPv - row.pv) > 0.001;
    if (!hasLoad && !hasPv) return row;
    return {
      ...row,
      ...(hasLoad ? { originalLoad } : {}),
      ...(hasPv ? { originalPv } : {}),
    };
  });
}

/**
 * Solver options for a config. The solve runs on a worker thread, so a
 * runaway MIP no longer blocks HTTP requests; the time limit still bounds
 * how long a schedule write can be delayed (a limited solve comes back
 * non-Optimal and is refused for hardware writes). MILP models use the
 * strategy-specific relative MIP gap supplied by settings.
 */
export function selectSolveOptions(
  cfg: SolverConfig,
  timeLimit_s = DEFAULT_SOLVE_TIME_LIMIT_S,
  mipGapPercent = 2,
): { mip_rel_gap?: number; time_limit: number } {
  const hasEv = cfg.ev != null;
  const hasRebalance = (cfg.rebalance?.remainingSlots ?? 0) > 0;
  const strategyUsesMilp = cfg.strategy === 'green' || cfg.strategy === 'winter';
  if (!hasEv && !hasRebalance && !strategyUsesMilp) return { time_limit: timeLimit_s };
  return {
    mip_rel_gap: Math.max(0, Math.min(100, mipGapPercent)) / 100,
    time_limit: timeLimit_s,
  };
}

interface EvLiveState {
  pluggedIn: boolean;
  soc_percent: number;
  charging: boolean;
  chargingSessionStartedAtMs: number | null;
}

/** Read the EV's live plug state and SoC from Home Assistant, if configured. */
async function readEvStateFromHa(settings: Settings): Promise<EvLiveState | undefined> {
  if (!settings.evEnabled || !settings.evSocSensor || !settings.evPlugSensor) return undefined;
  try {
    const [socEntity, plugEntity] = await Promise.all([
      fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: settings.evSocSensor }).catch(() => null),
      fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: settings.evPlugSensor }),
    ]);
    // Clamp so a misreporting sensor (e.g. 255 for "unknown") cannot distort the plan; NaN passes through.
    const chargeState = await loadEvChargeState();
    const lastVehicleSampleAtMs = Date.parse(chargeState.socSensorUpdatedAt ?? '');
    const nowMs = Date.now();
    const parked = isEvParked(plugEntity.state, chargeState.charging, chargeState.chargerEnabled);
    // VW Connect may leave its last captured value unchanged while the car is
    // parked. That value remains valid while locked, but only a newer captured
    // sample may replace OptiVolt's estimate (including a manual correction).
    const socSample = parseEvSocSample(socEntity, nowMs, parked);
    const haSoc = socSample?.percent ?? Number.NaN;
    const vehicleSampleIsFresh = !!socSample && nowMs - socSample.updatedAtMs <= 30 * 60_000;
    const hasNewVehicleSample = vehicleSampleIsFresh
      && (!Number.isFinite(lastVehicleSampleAtMs) || socSample!.updatedAtMs > lastVehicleSampleAtMs);
    const hasNewParkedSample = !!socSample && parked
      && isNewParkedEvSocSample(parked, socSample.updatedAtMs, lastVehicleSampleAtMs);
    let trackedSoc = chargeState.estimatedSocPercent;
    if (hasNewParkedSample) {
      trackedSoc = haSoc;
      await updateEvChargeTracking({
        estimatedSocPercent: haSoc,
        socUpdatedAt: new Date(nowMs).toISOString(),
        socSensorValuePercent: haSoc,
        socSensorUpdatedAt: socSample!.updatedAt,
      });
    }
    const soc_percent = !Number.isFinite(haSoc) || (!vehicleSampleIsFresh && !hasNewParkedSample)
      ? trackedSoc ?? Number.NaN
      : trackedSoc == null || hasNewVehicleSample
        ? haSoc
        : chargeState.charging === true
          ? Math.max(haSoc, trackedSoc)
          : trackedSoc;
    const pluggedIn = plugEntity.state !== 'disconnected'
      && plugEntity.state !== 'unavailable'
      && plugEntity.state !== 'unknown'
      && plugEntity.state !== 'off';
    // soc_percent may be NaN (e.g. the car is away and the sensor is unavailable);
    // an away-charging plan can still proceed using the manual arrival-SoC override.
    return {
      pluggedIn,
      soc_percent,
      charging: chargeState.charging === true,
      chargingSessionStartedAtMs: chargeState.chargingSessionStartedAtMs,
    };
  } catch (err) {
    console.warn('Could not read EV state from HA:', err instanceof Error ? err.message : String(err));
    return undefined;
  }
}

/**
 * Pre-solve normalization of persisted state: record the live EV state, prune
 * expired prediction adjustments, normalize EV schedule entries, and backfill
 * the full-SoC observation (saveData also applies it, but the in-memory data
 * must carry it too — the rebalance nudge is computed from it, and persisted
 * data from before the centralization may lack it).
 */
function normalizePersistedData(loadedData: Data, evState: EvLiveState | undefined, startMs: number): { data: Data; changed: boolean } {
  const withEvState = recordEvLastState(loadedData, evState, startMs);
  const pruned = pruneExpiredPredictionAdjustments(withEvState, startMs);
  // Pass the just-fetched EV state: the persisted evLastState's observedAt only moves on state
  // changes, so normalization would otherwise treat a long-unchanged plug state as stale.
  const prunedEv = normalizeEvScheduleEntries(pruned.data, startMs, evState);
  const observed = recordFullSocObservation(prunedEv.data);
  return {
    data: observed,
    changed: withEvState !== loadedData || pruned.changed || prunedEv.changed || observed !== prunedEv.data,
  };
}

export async function getSolverInputs(): Promise<{
  cfg: SolverConfig;
  pricesKnownUntilMs?: number;
  timing: { startMs: number; stepMin: number };
  data: Data;
  settings: Settings;
  evState?: EvLiveState;
}> {
  const [initialSettings, loadedData] = await Promise.all([loadSettings(), loadData()]);
  let settings = initialSettings;
  const startMs = getQuarterStart(new Date(), settings.stepSize_m);

  // Read the live EV state before normalizing schedule entries: pruning overdue departures and
  // converting departed trips both depend on an up-to-date plug state (persisted as evLastState).
  const evState = await readEvStateFromHa(settings);

  const { data: normalizedData, changed } = normalizePersistedData(loadedData, evState, startMs);
  let data = normalizedData;
  if (changed) await saveData(data);

  const monthlyCalibration = getMonthlyCalibrationWindow(data.lastFullSocAt, startMs);
  const automaticCycleActive = settings.monthlyBatteryCalibrationEnabled
    && data.rebalanceState?.automatic === true;
  const automaticCycleDue = settings.monthlyBatteryCalibrationEnabled && monthlyCalibration.due;
  const manualHoldAlreadyStarted = settings.rebalanceEnabled
    && data.rebalanceState?.startMs != null
    && data.rebalanceState.automatic !== true;
  if ((automaticCycleDue || automaticCycleActive) && !manualHoldAlreadyStarted
    && data.rebalanceState?.automatic !== true) {
    const deadlineMs = monthlyCalibration.deadlineMs > startMs
      ? monthlyCalibration.deadlineMs
      : startMs + MONTHLY_CALIBRATION_OVERDUE_GRACE_DAYS * 24 * 60 * 60 * 1000;
    data = {
      ...data,
      rebalanceState: { startMs: null, automatic: true, deadlineMs },
    };
    settings = { ...settings, rebalanceEnabled: true };
    await Promise.all([saveSettings(settings), saveData(data)]);
    console.info('[battery-calibration] monthly full-charge window opened', {
      timestamp: new Date(startMs).toISOString(),
      lastFullSocAt: data.lastFullSocAt ?? null,
      deadline: new Date(deadlineMs).toISOString(),
    });
  } else if (automaticCycleActive) {
    let dataChanged = false;
    const settingsChanged = !settings.rebalanceEnabled;
    const currentRebalanceState = data.rebalanceState;
    if (currentRebalanceState?.startMs == null
      && currentRebalanceState?.deadlineMs != null
      && currentRebalanceState.deadlineMs <= startMs) {
      data = {
        ...data,
        rebalanceState: {
          startMs: currentRebalanceState.startMs ?? null,
          automatic: true,
          deadlineMs: startMs + MONTHLY_CALIBRATION_OVERDUE_GRACE_DAYS * 24 * 60 * 60 * 1000,
        },
      };
      dataChanged = true;
    }
    if (!settings.rebalanceEnabled) settings = { ...settings, rebalanceEnabled: true };
    await Promise.all([
      ...(dataChanged ? [saveData(data)] : []),
      ...(settingsChanged ? [saveSettings(settings)] : []),
    ]);
  }

  const adjustedData = applyPredictionAdjustmentsToData(data);
  const { cfg, pricesKnownUntilMs } = buildSolverConfigFromSettings(settings, adjustedData, startMs, evState);
  return { cfg, pricesKnownUntilMs, timing: { startMs, stepMin: settings.stepSize_m }, data, settings, evState };
}

/**
 * Post-solve: a completed hold cycle switches rebalancing off and clears its
 * start marker. Deliberately not pre-solve — a failed solve must never mutate
 * user settings.
 */
async function finishCompletedRebalanceCycle(settings: Settings, data: Data): Promise<{ settings: Settings; data: Data }> {
  const nextData = { ...data, rebalanceState: { startMs: null, automatic: false, deadlineMs: null } };
  const nextSettings = { ...settings, rebalanceEnabled: false };
  await Promise.all([saveSettings(nextSettings), saveData(nextData)]);
  return { settings: nextSettings, data: nextData };
}

/** Post-solve: stamp the hold start once the battery has actually reached the target SoC. */
async function recordRebalanceStartIfAtTarget(settings: Settings, data: Data, startMs: number): Promise<Data> {
  if (data.rebalanceState?.startMs != null) return data;
  const targetSoc = data.rebalanceState?.automatic === true ? 100 : settings.maxSoc_percent;
  if (data.soc.value < targetSoc) return data;
  const nextData = { ...data, rebalanceState: { ...data.rebalanceState, startMs } };
  await saveData(nextData);
  return nextData;
}

// Cache of the last computed plan, used by /ev/* endpoints
let lastPlan: ComputePlanResult | undefined;

export function getLastPlan(): ComputePlanResult | undefined {
  return lastPlan;
}

export async function computePlan({ updateData = false } = {}): Promise<ComputePlanResult> {
  if (updateData) {
    try {
      await refreshSeriesFromVrmAndPersist();
    } catch (vrmError) {
      console.error(
        'Failed to refresh VRM data before calculation:',
        vrmError instanceof Error ? vrmError.message : String(vrmError),
      );
    }
    try {
      // No-op unless extendedHorizonDays > 0 and a priceForecastUrl is set.
      // On failure the previously stored forecast is kept and simply ages out.
      await refreshPriceForecastAndPersist();
    } catch (forecastError) {
      console.error(
        'Failed to refresh price forecast before calculation:',
        forecastError instanceof Error ? forecastError.message : String(forecastError),
      );
    }
  }

  try {
    // When the API/HA price push is late or missing, fill its uncovered
    // day-ahead slots from published market data before building the plan.
    // This does not write a schedule to Victron.
    await refreshPublishedPriceFallback();
  } catch (priceError) {
    console.error(
      'Failed to refresh published EPEX price fallback:',
      priceError instanceof Error ? priceError.message : String(priceError),
    );
  }

  const solverInputs = await getSolverInputs();
  const { cfg, pricesKnownUntilMs, timing } = solverInputs;
  let { data, settings } = solverInputs;

  // A just-completed hold cycle solves like any rebalance-free plan
  // (remainingSlots = 0 builds no rebalance constraints); the actual
  // switch-off happens in post-solve bookkeeping.
  const rebalanceCycleComplete = settings.rebalanceEnabled && cfg.rebalance?.remainingSlots === 0;

  // Captured after all pre-solve persistence so a plan built from inputs that
  // are mutated later (even by our own post-solve bookkeeping) reads as stale.
  const inputsVersion = getSolverInputsVersion();

  const lpText = buildLP(cfg);
  const hasRebalance = (cfg.rebalance?.remainingSlots ?? 0) > 0;
  const solveOptions = selectSolveOptions(
    cfg,
    settings.solverTimeLimit_s,
    settings.solverMipGapPercentByStrategy?.[cfg.strategy ?? 'aggressive'] ?? 2,
  );
  // Warm-start hint from the previous plan (#187): consecutive solves differ
  // only marginally, so the previous binary skeleton usually completes to a
  // near-optimal incumbent instantly. Best-effort — a stale or mismatched
  // hint is ignored or discarded by the solver, never producing a wrong plan.
  const warmColumns = lastPlan?.result.Columns != null && lastPlan.timing.stepMin === timing.stepMin
    ? buildWarmStartColumns({
        columns: lastPlan.result.Columns,
        prevStartMs: lastPlan.timing.startMs,
        nextStartMs: timing.startMs,
        stepMin: timing.stepMin,
      })
    : undefined;
  const availableThreads = availableParallelism();
  const configuredMaxThreads = Number.isFinite(settings.solverMaxThreads) && settings.solverMaxThreads > 0
    ? settings.solverMaxThreads
    : availableThreads;
  const solverSettings = {
    multiThreadingEnabled: settings.solverMultiThreadingEnabled !== false,
    maxThreads: Math.min(configuredMaxThreads, 64, availableThreads),
  };
  const queuedAt = performance.now();
  let startedAt: number | undefined;
  const result = await solveLp(lpText, solveOptions, warmColumns, solverSettings, () => {
    startedAt = performance.now();
  }, {
    purpose: 'plan',
    strategy: cfg.strategy,
    horizonDays: settings.extendedHorizonDays,
    slots: cfg.load_W.length,
  });
  const finishedAt = performance.now();
  const queueWaitMs = startedAt == null ? null : Math.round(startedAt - queuedAt);
  const solveMs = Math.round(finishedAt - (startedAt ?? queuedAt));
  const solveWallMs = Math.round(finishedAt - queuedAt);
  // The await above yields the event loop, so settings/data routes can run
  // mid-solve. When they did, this plan's snapshots are stale: persisting
  // them would clobber the newer state, so all post-solve bookkeeping below
  // is skipped (the recompute the stale plan triggers redoes it), and
  // planAndMaybeWrite refuses to push the schedule to hardware.
  const inputsChangedDuringSolve = getSolverInputsVersion() !== inputsVersion;
  if (inputsChangedDuringSolve) {
    console.warn('[calculate] solver inputs changed during solve; plan is display-only');
  }
  const evCfg = cfg.ev;
  const evInfo = evCfg ? {
    windows: evCfg.availabilityWindows.map((w) => [w.startSlot, w.endSlot]),
    targets: evCfg.targets.map((t) => ({ slot: t.slot, soc_Wh: Math.round(t.soc_Wh) })),
    minW: evCfg.evMinChargePower_W,
    maxW: evCfg.evMaxChargePower_W,
  } : null;
  console.log('[calculate] solve', {
    slots: cfg.load_W.length,
    strategy: cfg.strategy,
    horizonDays: settings.extendedHorizonDays,
    lpBytes: Buffer.byteLength(lpText, 'utf8'),
    constraintRows: (lpText.match(/^\s+c_[\w]+:/gm) ?? []).length,
    binaryColumns: (() => {
      const section = lpText.split(/\nBinaries\s*\n/)[1]?.split(/\nEnd\s*$/)[0] ?? '';
      return section.trim() ? section.trim().split(/\s+/).length : 0;
    })(),
    ev: evInfo,
    rebalance: hasRebalance,
    solverBackend: result.Diagnostics?.backend ?? 'unknown',
    highsVersion: result.Diagnostics?.highsVersion ?? null,
    solverThreads: result.Diagnostics?.threads ?? (solverSettings.multiThreadingEnabled ? solverSettings.maxThreads : 1),
    solverParallel: result.Diagnostics?.parallel ?? solverSettings.multiThreadingEnabled,
    warmStartColumns: Object.keys(warmColumns ?? {}).length,
    queueWaitMs,
    solveWallMs,
    ...('mip_rel_gap' in solveOptions ? { mipRelGap: solveOptions.mip_rel_gap } : {}),
    ...(result.Diagnostics?.numRows != null ? { modelRows: result.Diagnostics.numRows } : {}),
    ...(result.Diagnostics?.numColumns != null ? { modelColumns: result.Diagnostics.numColumns } : {}),
    ...(result.Diagnostics?.numNonzeros != null ? { modelNonzeros: result.Diagnostics.numNonzeros } : {}),
    ...(result.Diagnostics?.mipNodeCount != null ? { mipNodeCount: result.Diagnostics.mipNodeCount } : {}),
    ...(result.Diagnostics?.mipGap != null ? { mipGap: result.Diagnostics.mipGap } : {}),
    ...(result.Diagnostics?.mipDualBound != null ? { mipDualBound: result.Diagnostics.mipDualBound } : {}),
    solveMs,
    status: result.Status,
  });

  const rows = attachOriginalPredictionValues(parseSolution(result, cfg, timing), data);

  const rebalanceWindow = extractRebalanceWindow(
    result.Columns ?? {},
    cfg.rebalance?.remainingSlots ?? 0,
  );

  const { perSlot, diagnostics } = mapRowsToDessV2(rows, cfg, {
    blockFeedInOnNegativePrices: settings.blockFeedInOnNegativePrices !== false,
    rebalanceWindow,
  });

  const rowsWithDess: PlanRowWithDess[] = rows.map((row, i) => ({ ...row, dess: perSlot[i] }));

  // Post-solve bookkeeping — reached only when solve + parse succeeded (so a
  // failed solve never flips settings or persisted rebalance state), and only
  // when the snapshots it would persist are still the current state.
  if (!inputsChangedDuringSolve) {
    if (rebalanceCycleComplete) {
      ({ settings, data } = await finishCompletedRebalanceCycle(settings, data));
    }
    if (settings.rebalanceEnabled) {
      data = await recordRebalanceStartIfAtTarget(settings, data, timing.startMs);
    }
  }

  const rebalanceCtx = settings.rebalanceEnabled ? {
    enabled: true,
    startMs: data.rebalanceState?.startMs ?? null,
    remainingSlots: cfg.rebalance?.remainingSlots ?? 0,
  } : undefined;

  const summary = buildPlanSummary(rowsWithDess, cfg, diagnostics, rebalanceCtx);

  const rebalanceNudge = getRebalanceNudge(data);
  const calibrationWindow = getMonthlyCalibrationWindow(data.lastFullSocAt, Date.now());
  const automaticCalibration = settings.monthlyBatteryCalibrationEnabled
    && data.rebalanceState?.automatic === true;
  const monthlyCalibration = {
    enabled: settings.monthlyBatteryCalibrationEnabled,
    state: !settings.monthlyBatteryCalibrationEnabled
      ? 'disabled' as const
      : automaticCalibration
        ? data.rebalanceState?.startMs != null
          ? 'active' as const
          : rebalanceWindow
            ? 'scheduled' as const
            : 'searching' as const
        : 'waiting' as const,
    searchAtMs: data.lastFullSocAt
      ? new Date(data.lastFullSocAt).getTime() + 25 * 24 * 60 * 60 * 1000
      : null,
    deadlineMs: automaticCalibration
      ? data.rebalanceState?.deadlineMs ?? calibrationWindow.deadlineMs
      : data.lastFullSocAt
        ? new Date(data.lastFullSocAt).getTime() + 28 * 24 * 60 * 60 * 1000
        : null,
    scheduledAtMs: rebalanceWindow
      ? rows[rebalanceWindow.startIdx]?.timestampMs ?? null
      : null,
  };

  lastPlan = { cfg, data, computedAtMs: Date.now(), inputsVersion, inputsChangedDuringSolve, pricesKnownUntilMs: pricesKnownUntilMs ?? null, timing, result, rows: rowsWithDess, summary, rebalanceWindow, rebalanceNudge, monthlyCalibration };
  return lastPlan;
}

export async function writePlanToVictron(rows: PlanRowWithDess[], stepMin: number, initialSocPercent?: number): Promise<void> {
  await setDynamicEssSchedule(rows, Math.min(DESS_SLOTS, rows.length), stepMin * 60, initialSocPercent);
  pushedPlanComputedAtMs = lastPlan?.computedAtMs ?? null;
  await recordSuccessfulVictronPush();
}

export function isLastPlanPushedToVictron(): boolean {
  return lastPlan != null && pushedPlanComputedAtMs === lastPlan.computedAtMs;
}

export function isLastPlanVictronReady(nowMs = Date.now()): boolean {
  const plan = lastPlan;
  if (!plan || plan.result.Status !== 'Optimal' || plan.inputsChangedDuringSolve) return false;
  return isDynamicEssScheduleValid(
    plan.rows,
    Math.min(DESS_SLOTS, plan.rows.length),
    plan.timing.stepMin * 60,
    nowMs,
  );
}

export async function planAndMaybeWrite({
  updateData = false,
  writeToVictron = false,
} = {}): Promise<ComputePlanResult> {
  const plan = await computePlan({ updateData });
  if (writeToVictron) {
    if (!(await loadSettings()).pushToVictronEnabled) {
      plan.victronPushSkippedReason = 'Push to Victron is disabled';
      console.info('[calculate] Victron push skipped', {
        timestamp: new Date().toISOString(),
        reason: plan.victronPushSkippedReason,
      });
      return plan;
    }
    // Never push a non-Optimal solve to the hardware: a feasible-but-unproven
    // incumbent (e.g. "Time limit reached") is fine to display but not to write.
    if (plan.result.Status !== 'Optimal') {
      throw new Error(`Refusing to write schedule to Victron: solver status is "${plan.result.Status ?? 'unknown'}" (expected "Optimal")`);
    }
    // Nor a plan whose inputs changed mid-solve: the schedule no longer
    // reflects the current settings/data. The caller should recompute.
    if (plan.inputsChangedDuringSolve) {
      throw new Error('Refusing to write schedule to Victron: solver inputs changed during the solve; recompute first');
    }
    try {
      await writePlanToVictron(plan.rows, plan.timing.stepMin, plan.cfg.initialSoc_percent);
    } catch (error) {
      // The switch can be turned off while the optimizer is solving. Treat
      // that same intentional guard as a successful local calculation, while
      // preserving real MQTT/VRM failures as errors.
      if (error instanceof Error && error.message === 'Schedule not sent: Push to Victron is disabled') {
        plan.victronPushSkippedReason = 'Push to Victron is disabled';
        console.info('[calculate] Victron push skipped', {
          timestamp: new Date().toISOString(),
          reason: plan.victronPushSkippedReason,
        });
        return plan;
      }
      throw error;
    }
  }
  return plan;
}
