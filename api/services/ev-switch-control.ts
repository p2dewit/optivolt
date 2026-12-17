import type { Settings } from '../types.ts';
import { loadSettings } from './settings-store.ts';
import { getLastPlan } from './planner-service.ts';
import { fetchHaEntityState, setHaSwitch } from './ha-client.ts';
import { loadEvChargeState, saveEvChargeState, updateEvChargeTracking } from './ev-charge-state-store.ts';
import { isAddon } from '../env.ts';
import { EV_CHARGE_PHASES, EV_CHARGE_VOLTAGE_V } from '../../lib/ev-electrical.ts';
import { EV_SOC_SAMPLE_MAX_AGE_MS, isEvParked, isNewParkedEvSocSample } from './ev-soc-policy.ts';

const POLL_MS = 30_000;
const EV_TRACKED_SOC_MAX_AGE_MS = 24 * 60 * 60_000;
const EV_ENERGY_SAMPLE_MAX_AGE_MS = 5 * 60_000;
const EV_POWER_SAMPLE_MAX_AGE_MS = 5 * 60_000;
const TARGET_STABLE_MS = 60_000;
const MIN_SWITCH_INTERVAL_MS = 180_000;
const CHARGE_POWER_THRESHOLD_W = 1;
const FULL_SOC_THRESHOLD_PERCENT = 99.9;
const POWER_SAMPLE_MAX_AGE_MS = 60_000;
const MANUAL_CONFIRM_TIMEOUT_MS = 90_000;
const AUTOMATIC_CONFIRM_TIMEOUT_MS = 180_000;
const POWER_CHECK_INTERVAL_MS = 3_000;
const STOP_CONFIRM_RATIO = 0.65;
const VW_STATUS_WATCH_MS = 2 * 60 * 60_000;
const GRID_RECOVERY_CONFIRM_MS = 60_000;

interface PowerPair {
  l1: number;
  l2: number;
  l1UpdatedMs: number;
  l2UpdatedMs: number;
  sampledAtMs: number;
}

interface PendingVerification {
  desiredOn: boolean;
  baseline: PowerPair;
  pulseAtMs: number;
  deadlineMs: number;
  timedOut: boolean;
  socPercentBeforePulse: number | null;
  socSensorUpdatedAt: string | null;
  totalChargedKWhBeforePulse: number | null;
  volkswagenStateBefore: string;
  volkswagenChangedBeforeMs: number;
}

interface VolkswagenStatusWatch {
  desiredOn: boolean;
  pulseAtMs: number;
  powerConfirmedAtMs: number;
  previousState: string;
  previousChangedAtMs: number;
  deadlineMs: number;
}

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;
let pendingTarget: { on: boolean; sinceMs: number } | null = null;
let lastCommandAtMs = 0;
let manualOverride: { on: boolean; untilMs: number } | null = null;
let lastCableConnected: boolean | null = null;
let pendingVerification: PendingVerification | null = null;
let lastFailedDesired: boolean | null = null;
let lastPowerPair: PowerPair | null = null;
let manualCommandInProgress = false;
let volkswagenWatch: VolkswagenStatusWatch | null = null;
let gridOutageDetected: boolean | null = null;
let gridRecoveryCandidateSinceMs: number | null = null;

async function readGridLostAlarm(settings: Settings): Promise<'alarm' | 'no_alarm' | null> {
  if (!settings.evGridLostAlarmSensor) return null;
  try {
    const reading = await fetchHaEntityState({
      haUrl: settings.haUrl,
      haToken: settings.haToken,
      entityId: settings.evGridLostAlarmSensor,
    });
    const state = reading.state.trim().toLowerCase();
    return state === 'alarm' || state === 'no_alarm' ? state : null;
  } catch {
    return null;
  }
}

async function updateGridOutageState(settings: Settings, nowMs = Date.now()): Promise<boolean> {
  if (settings.evGridOutageBehavior !== 'stop') {
    gridOutageDetected = false;
    gridRecoveryCandidateSinceMs = null;
    return false;
  }
  const alarm = await readGridLostAlarm(settings);
  if (alarm === 'alarm') {
    gridRecoveryCandidateSinceMs = null;
    if (gridOutageDetected !== true) {
      gridOutageDetected = true;
      console.warn(`[ev-switch] Grid lost alarm confirmed on ${settings.evGridLostAlarmSensor}; EV starts are blocked and charging will be stopped.`);
    }
  } else if (alarm === 'no_alarm') {
    gridRecoveryCandidateSinceMs ??= nowMs;
    if (gridOutageDetected === true && nowMs - gridRecoveryCandidateSinceMs >= GRID_RECOVERY_CONFIRM_MS) {
      gridOutageDetected = false;
      console.info(`[ev-switch] Grid lost alarm cleared on ${settings.evGridLostAlarmSensor}; normal EV charging control is restored.`);
    } else if (gridOutageDetected === null) {
      gridOutageDetected = false;
    }
  } else {
    // Unknown, unavailable, or warning states do not mean grid loss. They also
    // cannot confirm recovery from an already observed alarm.
    gridRecoveryCandidateSinceMs = null;
    if (gridOutageDetected === null) gridOutageDetected = false;
  }
  return gridOutageDetected === true;
}

async function getSwitchCooldownRemainingMs(nowMs = Date.now()): Promise<number> {
  const state = await loadEvChargeState();
  lastCommandAtMs = Math.max(lastCommandAtMs, state.lastCommandAtMs, state.pendingCommand?.pulseAtMs ?? 0);
  return Math.max(0, MIN_SWITCH_INTERVAL_MS - (nowMs - lastCommandAtMs));
}

function switchCooldownError(remainingMs: number): Error {
  return new Error(`Please wait ${Math.ceil(remainingMs / 1000)} seconds before the next EV charger button press; a minimum 3-minute interval is enforced.`);
}

export function isCableConnectedAndLocked(state: string): boolean {
  const value = state.trim().toLowerCase().replace(/[_-]+/g, ' ');
  // The configured EV plug sensor may use a numeric lock state, a textual
  // state, or a binary sensor whose on state means connected and locked.
  return ['3', 'on', 'true', 'aangesloten', 'connected', 'connected and locked', 'locked and connected', 'plugged and locked'].includes(value);
}

function finiteThreshold(settings: Settings): number {
  return Number.isFinite(settings.evChargingPowerDeltaThreshold_W) && settings.evChargingPowerDeltaThreshold_W >= 500
    ? settings.evChargingPowerDeltaThreshold_W
    : 1800;
}

function minimumPhaseDeltaW(settings: Settings, threshold: number): number {
  const percent = Number.isFinite(settings.evChargingPowerMinPhaseIncrease_percent)
    ? Math.max(0, Math.min(50, settings.evChargingPowerMinPhaseIncrease_percent))
    : 20;
  return Math.max(100, threshold * percent / 100);
}

async function readPowerPair(settings: Settings): Promise<PowerPair> {
  if (!settings.evAcOutPowerL1Sensor || !settings.evAcOutPowerL2Sensor) {
    throw new Error('Configure both Victron AC-OUT power sensors (L1 and L2) before controlling EV charging');
  }
  const [l1State, l2State] = await Promise.all([
    fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: settings.evAcOutPowerL1Sensor }),
    fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: settings.evAcOutPowerL2Sensor }),
  ]);
  const l1 = Number(l1State.state);
  const l2 = Number(l2State.state);
  const l1UpdatedMs = Date.parse(l1State.last_updated);
  const l2UpdatedMs = Date.parse(l2State.last_updated);
  const nowMs = Date.now();
  if (!Number.isFinite(l1) || !Number.isFinite(l2) || !Number.isFinite(l1UpdatedMs) || !Number.isFinite(l2UpdatedMs)) {
    throw new Error('Victron AC-OUT power sensors returned an invalid reading');
  }
  if (nowMs - l1UpdatedMs > POWER_SAMPLE_MAX_AGE_MS || nowMs - l2UpdatedMs > POWER_SAMPLE_MAX_AGE_MS) {
    throw new Error('Victron AC-OUT power readings are stale; EV charging was not toggled');
  }
  return { l1, l2, l1UpdatedMs, l2UpdatedMs, sampledAtMs: nowMs };
}

function pairIsFresh(pair: PowerPair, nowMs = Date.now()): boolean {
  return nowMs - pair.l1UpdatedMs <= POWER_SAMPLE_MAX_AGE_MS && nowMs - pair.l2UpdatedMs <= POWER_SAMPLE_MAX_AGE_MS;
}

function hasExpectedDelta(baseline: PowerPair, current: PowerPair, desiredOn: boolean, settings: Settings): boolean {
  if (!pairIsFresh(current)) return false;
  const threshold = finiteThreshold(settings);
  const minimumPhaseDelta = minimumPhaseDeltaW(settings, threshold);
  const d1 = current.l1 - baseline.l1;
  const d2 = current.l2 - baseline.l2;
  if (desiredOn) {
    return d1 >= minimumPhaseDelta && d2 >= minimumPhaseDelta && d1 + d2 >= threshold;
  }
  return d1 <= -minimumPhaseDelta && d2 <= -minimumPhaseDelta && -(d1 + d2) >= threshold * STOP_CONFIRM_RATIO;
}

function establishInitialOffState(pair: PowerPair, settings: Settings): boolean {
  // A low combined load cannot contain the known ~2.5 kW EV charging load.
  // High consumption is deliberately left unknown because household loads can overlap it.
  return Math.max(0, pair.l1) + Math.max(0, pair.l2) <= finiteThreshold(settings) * STOP_CONFIRM_RATIO;
}

async function readSocSample(settings: Settings, nowMs = Date.now(), allowStale = false): Promise<{ percent: number; updatedAt: string } | null> {
  if (!settings.evSocSensor) return null;
  const state = await fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: settings.evSocSensor });
  const percent = Number(state.state);
  const updatedAt = String(state.attributes?.data_captured_at ?? state.last_updated);
  const updatedMs = Date.parse(updatedAt);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100 || !Number.isFinite(updatedMs)
    || (!allowStale && nowMs - updatedMs > EV_SOC_SAMPLE_MAX_AGE_MS) || updatedMs > nowMs + 60_000) return null;
  return { percent, updatedAt };
}

async function readTotalChargedSample(settings: Settings, nowMs = Date.now()): Promise<{ kWh: number; updatedAt: string } | null> {
  if (!settings.evTotalChargedSensor) return null;
  try {
    const state = await fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: settings.evTotalChargedSensor });
    const value = Number(state.state);
    const unit = String(state.attributes?.unit_of_measurement ?? '').trim().toLowerCase();
    const kWh = unit === 'wh' ? value / 1000 : value;
    const updatedMs = Date.parse(state.last_updated);
    if (!Number.isFinite(kWh) || kWh < 0 || !Number.isFinite(updatedMs)
      || nowMs - updatedMs > EV_ENERGY_SAMPLE_MAX_AGE_MS || updatedMs > nowMs + 60_000) return null;
    if (unit && unit !== 'wh' && unit !== 'kwh') return null;
    return { kWh, updatedAt: state.last_updated };
  } catch {
    return null;
  }
}

async function readTotalChargedKWh(settings: Settings): Promise<number | null> {
  return (await readTotalChargedSample(settings))?.kWh ?? null;
}

async function readChargingPowerSample(settings: Settings, nowMs = Date.now()): Promise<{ watts: number; updatedAt: string } | null> {
  if (!settings.evChargingPowerSensor) return null;
  try {
    const state = await fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: settings.evChargingPowerSensor });
    const value = Number(state.state);
    const unit = String(state.attributes?.unit_of_measurement ?? 'W').trim().toLowerCase();
    const watts = unit === 'kw' ? value * 1000 : value;
    const updatedMs = Date.parse(state.last_updated);
    if (!Number.isFinite(watts) || watts < 0 || watts > 25_000 || !Number.isFinite(updatedMs)
      || nowMs - updatedMs > EV_POWER_SAMPLE_MAX_AGE_MS || updatedMs > nowMs + 60_000
      || (unit !== 'w' && unit !== 'kw')) return null;
    return { watts, updatedAt: state.last_updated };
  } catch {
    return null;
  }
}

async function advanceEstimatedSoc(settings: Settings, nowMs = Date.now()) {
  const state = await loadEvChargeState();
  const [plugEntity, totalSample, chargingPowerSample] = await Promise.all([
    settings.evPlugSensor
      ? fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: settings.evPlugSensor }).catch(() => null)
      : Promise.resolve(null),
    readTotalChargedSample(settings),
    readChargingPowerSample(settings, nowMs),
  ]);
  const parked = isEvParked(plugEntity?.state, state.charging, state.chargerEnabled);
  const sensorSample = await readSocSample(settings, nowMs, parked).catch(() => null);
  if (state.estimatedSocPercent == null || !state.socUpdatedAt) {
    if (!sensorSample) return state;
    return updateEvChargeTracking({
      estimatedSocPercent: sensorSample.percent,
      socUpdatedAt: new Date(nowMs).toISOString(),
      socSensorValuePercent: sensorSample.percent,
      socSensorUpdatedAt: sensorSample.updatedAt,
      ...(state.charging === true ? {
        chargingSessionStartSocPercent: sensorSample.percent,
        chargingSessionStartTotalKWh: totalSample?.kWh ?? null,
      } : {}),
    });
  }
  let estimatedSocPercent = state.estimatedSocPercent;
  const lastSocAt = Date.parse(state.socUpdatedAt);
  const capacityKWh = settings.evBatteryCapacity_kWh;
  let learnedChargeEfficiencyPercent = state.learnedChargeEfficiencyPercent;
  const efficiency = (learnedChargeEfficiencyPercent ?? settings.evChargeEfficiency_percent) / 100;
  let meterEstimateUsed = false;
  if (state.charging === true && state.chargingSessionStartSocPercent != null
    && state.chargingSessionStartTotalKWh != null && totalSample
    && nowMs - Date.parse(totalSample.updatedAt) <= EV_ENERGY_SAMPLE_MAX_AGE_MS
    && totalSample.kWh >= state.chargingSessionStartTotalKWh && capacityKWh > 0) {
    const deliveredKWh = totalSample.kWh - state.chargingSessionStartTotalKWh;
    const meterAtMs = Date.parse(totalSample.updatedAt);
    const powerTailKWh = chargingPowerSample && nowMs > meterAtMs
      ? chargingPowerSample.watts * ((nowMs - meterAtMs) / 3_600_000) / 1000
      : 0;
    estimatedSocPercent = Math.min(100, state.chargingSessionStartSocPercent
      + ((deliveredKWh + powerTailKWh) * efficiency / capacityKWh) * 100);
    meterEstimateUsed = true;
  }
  if (state.charging === true && !meterEstimateUsed && Number.isFinite(lastSocAt) && nowMs > lastSocAt && capacityKWh > 0) {
    const elapsedHours = (nowMs - lastSocAt) / 3_600_000;
    // Prefer measured EV power; if its integration drops out, keep the SoC estimate moving using
    // the configured charging current instead of freezing at the last vehicle reading.
    const chargePowerW = chargingPowerSample?.watts
      ?? (settings.evObservedChargingCurrent_A || 10) * EV_CHARGE_VOLTAGE_V * EV_CHARGE_PHASES;
    const batteryPowerW = chargePowerW * efficiency;
    estimatedSocPercent = Math.min(100, estimatedSocPercent
      + (batteryPowerW * elapsedHours / (capacityKWh * 1000)) * 100);
  }
  const previousSensorAt = Date.parse(state.socSensorUpdatedAt ?? '');
  const sampleAt = Date.parse(sensorSample?.updatedAt ?? '');
  let sensorSocUpdatedAt = state.socSensorUpdatedAt;
  let socSensorValuePercent = state.socSensorValuePercent;
  let chargingSessionStartTotalKWh = state.chargingSessionStartTotalKWh;
  let chargingSessionStartSocPercent = state.chargingSessionStartSocPercent;
  const newParkedSample = sensorSample != null && isNewParkedEvSocSample(
    parked,
    sampleAt,
    previousSensorAt,
  );
  if (sensorSample && Number.isFinite(sampleAt)
    && ((!Number.isFinite(previousSensorAt) || sampleAt > previousSensorAt) || newParkedSample)) {
    // Learn the effective charging efficiency from pairs of fresh Volkswagen SoC and total-energy
    // readings. Ignore small/noisy samples and blend gradually so rounded or delayed SoC updates
    // cannot make the estimate jump.
    if (state.charging === true && chargingSessionStartSocPercent != null
      && chargingSessionStartTotalKWh != null && totalSample && capacityKWh > 0) {
      const deliveredKWh = totalSample.kWh - chargingSessionStartTotalKWh;
      const observedSocGain = sensorSample.percent - chargingSessionStartSocPercent;
      if (deliveredKWh >= 0.75 && observedSocGain >= 1 && observedSocGain <= 25) {
        const observedEfficiencyPercent = observedSocGain * capacityKWh / deliveredKWh;
        if (Number.isFinite(observedEfficiencyPercent) && observedEfficiencyPercent >= 50 && observedEfficiencyPercent <= 100) {
          const previousEfficiency = learnedChargeEfficiencyPercent ?? settings.evChargeEfficiency_percent;
          learnedChargeEfficiencyPercent = Math.min(100, Math.max(50, previousEfficiency * 0.8 + observedEfficiencyPercent * 0.2));
        }
      }
    }
    sensorSocUpdatedAt = sensorSample.updatedAt;
    socSensorValuePercent = sensorSample.percent;
    if (state.charging === true) {
      // A fresh vehicle reading is the new SoC anchor. Reset the energy baseline
      // too, so energy already represented by this reading is not counted twice.
      estimatedSocPercent = sensorSample.percent;
      chargingSessionStartSocPercent = sensorSample.percent;
      chargingSessionStartTotalKWh = totalSample?.kWh ?? null;
    }
    else estimatedSocPercent = sensorSample.percent;
  }
  if (Math.abs(estimatedSocPercent - state.estimatedSocPercent) < 0.001
    && sensorSocUpdatedAt === state.socSensorUpdatedAt
    && learnedChargeEfficiencyPercent === state.learnedChargeEfficiencyPercent) return state;
  return updateEvChargeTracking({
    estimatedSocPercent,
    socUpdatedAt: new Date(nowMs).toISOString(),
    socSensorUpdatedAt: sensorSocUpdatedAt,
    socSensorValuePercent,
    learnedChargeEfficiencyPercent,
    ...(state.charging === true ? { chargingSessionStartTotalKWh, chargingSessionStartSocPercent } : {}),
  });
}

async function markPendingVerificationTimedOut(): Promise<void> {
  const pending = pendingVerification;
  if (!pending) return;
  pendingVerification = null;
  lastFailedDesired = pending.desiredOn;
  await updateEvChargeTracking({ pendingCommand: null });
}

async function clearExpiredPendingVerification(nowMs = Date.now()): Promise<void> {
  if (!pendingVerification) {
    const stored = await loadEvChargeState();
    if (stored.pendingCommand) pendingVerification = stored.pendingCommand;
  }
  if (pendingVerification && (!Number.isFinite(pendingVerification.deadlineMs) || nowMs >= pendingVerification.deadlineMs)) {
    console.warn('[ev-switch] Clearing expired EV charging confirmation; the requested power change was not observed');
    await markPendingVerificationTimedOut();
    if (manualCommandInProgress) {
      manualOverride = null;
      pendingTarget = null;
    }
  }
}

async function getChargingStatus(settings: Settings, pair?: PowerPair) {
  await clearExpiredPendingVerification();
  let state = await loadEvChargeState();
  let currentPair = pair;
  if (!currentPair) {
    try { currentPair = await readPowerPair(settings); } catch { currentPair = undefined; }
  }
  if (state.charging === null && currentPair && establishInitialOffState(currentPair, settings)) {
    state = await saveEvChargeState(false, 'low-load');
  }
  return {
    charging: state.charging,
    chargerEnabled: state.chargerEnabled,
    confirmedAt: state.confirmedAt,
    confirmation: state.confirmation,
    chargingSessionStartTotalKWh: state.chargingSessionStartTotalKWh,
    chargingSessionStartSocPercent: state.chargingSessionStartSocPercent,
    l1_W: currentPair?.l1 ?? null,
    l2_W: currentPair?.l2 ?? null,
    pending: pendingVerification !== null || state.pendingCommand !== null,
    pendingTimedOut: pendingVerification?.timedOut ?? state.pendingCommand?.timedOut ?? false,
    manualOverride: manualOverride && manualOverride.untilMs > Date.now()
      ? { enabled: manualOverride.on, until: new Date(manualOverride.untilMs).toISOString() }
      : null,
    estimatedSocPercent: state.estimatedSocPercent,
    socUpdatedAt: state.socUpdatedAt,
    learnedChargeEfficiencyPercent: state.learnedChargeEfficiencyPercent,
    rangeReferenceSocPercent: state.rangeReferenceSocPercent,
    rangeReferenceKm: state.rangeReferenceKm,
    rangeReferenceTemperatureC: state.rangeReferenceTemperatureC,
    rangeReferenceAt: state.rangeReferenceAt,
    lastVolkswagenLatencySeconds: state.lastVolkswagenLatencySeconds,
    lastVolkswagenLatencyAt: state.lastVolkswagenLatencyAt,
  };
}

export async function fetchEvChargingStatus(settings?: Settings) {
  const loaded = settings ?? await loadSettings();
  await advanceEstimatedSoc(loaded);
  return getChargingStatus(loaded);
}

/** Manually anchor the persisted EV SoC estimate, without changing Home Assistant. */
export async function setTrackedEvSocPercent(percent: number, rangeCalibration?: { rangeKm: number; temperatureC: number }) {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new Error('EV SoC correction must be between 0 and 100 percent');
  }
  if (rangeCalibration && (!Number.isFinite(rangeCalibration.rangeKm) || rangeCalibration.rangeKm <= 0
    || !Number.isFinite(rangeCalibration.temperatureC) || rangeCalibration.temperatureC < -50 || rangeCalibration.temperatureC > 70)) {
    throw new Error('Range calibration requires a valid range and outside temperature');
  }
  const settings = await loadSettings();
  const state = await loadEvChargeState();
  const totalSample = state.charging === true ? await readTotalChargedSample(settings) : null;
  const nowMs = Date.now();
  let observedSensorValue = state.socSensorValuePercent;
  let observedSensorUpdatedAt = state.socSensorUpdatedAt;
  if (settings.evSocSensor) {
    try {
      const sensor = await fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: settings.evSocSensor });
      const sensorPercent = Number(sensor.state);
      const sensorUpdatedAt = String(sensor.attributes?.data_captured_at ?? sensor.last_updated);
      const sensorUpdatedAtMs = Date.parse(sensorUpdatedAt);
      const previousSensorAtMs = Date.parse(observedSensorUpdatedAt ?? '');
      if (Number.isFinite(sensorPercent) && sensorPercent >= 0 && sensorPercent <= 100
        && Number.isFinite(sensorUpdatedAtMs) && sensorUpdatedAtMs <= nowMs + 60_000
        && (!Number.isFinite(previousSensorAtMs) || sensorUpdatedAtMs > previousSensorAtMs)) {
        // Remember the reading already present when the correction was entered. It must not
        // immediately overwrite the user's correction; only a later vehicle update may do so.
        observedSensorValue = sensorPercent;
        observedSensorUpdatedAt = sensorUpdatedAt;
      }
    } catch {
      // The manual value remains useful when the vehicle integration is currently unavailable.
    }
  }
  const updated = await updateEvChargeTracking({
    estimatedSocPercent: percent,
    socUpdatedAt: new Date(nowMs).toISOString(),
    socSensorValuePercent: observedSensorValue,
    socSensorUpdatedAt: observedSensorUpdatedAt,
    ...(rangeCalibration ? {
      rangeReferenceSocPercent: percent,
      rangeReferenceKm: rangeCalibration.rangeKm,
      rangeReferenceTemperatureC: rangeCalibration.temperatureC,
      rangeReferenceAt: new Date(nowMs).toISOString(),
    } : {}),
    ...(state.charging === true ? {
      chargingSessionStartSocPercent: percent,
      chargingSessionStartTotalKWh: totalSample?.kWh ?? null,
    } : {}),
  });
  console.info(`[ev-switch] Tracked EV SoC manually corrected to ${percent.toFixed(1)}%`);
  return {
    estimatedSocPercent: updated.estimatedSocPercent,
    learnedChargeEfficiencyPercent: updated.learnedChargeEfficiencyPercent,
    socUpdatedAt: updated.socUpdatedAt,
    rangeReferenceSocPercent: updated.rangeReferenceSocPercent,
    rangeReferenceKm: updated.rangeReferenceKm,
    rangeReferenceTemperatureC: updated.rangeReferenceTemperatureC,
    rangeReferenceAt: updated.rangeReferenceAt,
  };
}

/** Correct OptiVolt's persisted view of the momentary charger toggle without pulsing it. */
export async function setTrackedEvChargerState(enabled: boolean) {
  if (running || manualCommandInProgress) throw new Error('Wait until EV charging control is idle before correcting the tracked charger state');
  if (pendingVerification || (await loadEvChargeState()).pendingCommand) {
    throw new Error('A charger pulse is still awaiting confirmation; wait for it to finish before correcting the tracked state');
  }
  manualCommandInProgress = true;
  try {
    // The CHARGER control is a manual correction of the tracked toggle state.
    // Turning it off also ends the logical charging session immediately; the
    // Shelly pulse is not sent from this correction control.
    const state = enabled
      ? await updateEvChargeTracking({
        chargerEnabled: true,
        autoStopLatchTargetSocPercent: null,
        autoStopLatchAtMs: null,
      })
      : await saveEvChargeState(false, 'low-load', {
        chargerEnabled: false,
        autoStopLatchTargetSocPercent: null,
        autoStopLatchAtMs: null,
      });
    if (!enabled) setManualEvChargeOverride(false);
    console.info(enabled
      ? '[ev-switch] Tracked charger state manually corrected to on; no Shelly pulse sent'
      : '[ev-switch] Tracked charger state manually corrected to off; charging session ended without sending a Shelly pulse');
    return { chargerEnabled: state.chargerEnabled, charging: state.charging };
  } finally {
    manualCommandInProgress = false;
  }
}

async function readCable(settings: Settings): Promise<string> {
  if (!settings.evPlugSensor) throw new Error('Configure a Plug sensor entity ID first');
  const plug = await fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: settings.evPlugSensor });
  return plug.state;
}

async function readChargeButtonChangedAt(settings: Settings): Promise<number | null> {
  if (!settings.evChargeSwitch) return null;
  const state = await fetchHaEntityState({
    haUrl: settings.haUrl,
    haToken: settings.haToken,
    entityId: settings.evChargeSwitch,
  });
  const changedAt = Date.parse(state.last_changed);
  return Number.isFinite(changedAt) ? changedAt : null;
}

/** Hold a user's explicit charger-button choice until the current plan slot ends. */
function setManualEvChargeOverride(on: boolean, nowMs = Date.now()): void {
  const plan = getLastPlan();
  const stepMs = (plan?.timing.stepMin ?? 15) * 60_000;
  let untilMs = nowMs + stepMs;
  if (plan?.rows.length) {
    for (const row of plan.rows) {
      const endMs = row.timestampMs + stepMs;
      if (row.timestampMs <= nowMs && nowMs < endMs) { untilMs = endMs; break; }
    }
  }
  manualOverride = { on, untilMs };
  pendingTarget = null;
}

async function pulseChargeButton(settings: Settings, desiredOn: boolean, baseline: PowerPair, timeoutMs: number): Promise<boolean> {
  if (!settings.evChargeSwitch) throw new Error('Configure a Charge button entity ID first');
  if (pendingVerification) throw new Error('A previous EV button pulse is still awaiting power confirmation; no second pulse was sent');
  const remainingMs = await getSwitchCooldownRemainingMs();
  if (remainingMs > 0) throw switchCooldownError(remainingMs);
  const pulseAtMs = Date.now();
  let socSample: { percent: number; updatedAt: string } | null = null;
  let socPercentBeforePulse: number | null = null;
  if (desiredOn) {
    try { socSample = await readSocSample(settings, pulseAtMs); } catch { /* Fall back to a recent tracked estimate when HA/VW is unavailable. */ }
    const tracked = await loadEvChargeState();
    const trackedAtMs = Date.parse(tracked.socUpdatedAt ?? '');
    const trackedIsRecent = tracked.estimatedSocPercent != null && Number.isFinite(trackedAtMs)
      && pulseAtMs - trackedAtMs <= EV_TRACKED_SOC_MAX_AGE_MS && trackedAtMs <= pulseAtMs + 60_000;
    socPercentBeforePulse = socSample?.percent ?? (trackedIsRecent ? tracked.estimatedSocPercent : null);
    if (socPercentBeforePulse == null) {
      throw new Error('Cannot start EV charging because the configured SoC sensor did not provide a valid reading. A fresh baseline is required to estimate charging progress and stop at the planned target.');
    }
    if (socPercentBeforePulse >= FULL_SOC_THRESHOLD_PERCENT) {
      throw new Error(`Cannot start EV charging because the current SoC estimate is ${socPercentBeforePulse.toFixed(1)}%; a start pulse at full SoC could toggle an already-enabled charger the wrong way.`);
    }
  }
  let volkswagenStateBefore = '';
  let volkswagenChangedBeforeMs = 0;
  if (settings.evVolkswagenChargingStatusSensor) {
    try {
      const state = await fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: settings.evVolkswagenChargingStatusSensor });
      volkswagenStateBefore = state.state.trim().toLowerCase();
      volkswagenChangedBeforeMs = Date.parse(state.last_changed) || 0;
    } catch { /* Status-delay tracking is optional; Victron power remains authoritative. */ }
  }
  if (pendingVerification) throw new Error('A previous EV button pulse is still awaiting power confirmation; no second pulse was sent');
  const finalCooldownMs = await getSwitchCooldownRemainingMs();
  if (finalCooldownMs > 0) throw switchCooldownError(finalCooldownMs);
  pendingVerification = {
    desiredOn,
    baseline,
    pulseAtMs,
    deadlineMs: pulseAtMs + timeoutMs,
    timedOut: false,
    socPercentBeforePulse: socPercentBeforePulse ?? (await loadEvChargeState()).estimatedSocPercent,
    socSensorUpdatedAt: socSample?.updatedAt ?? null,
    totalChargedKWhBeforePulse: desiredOn ? await readTotalChargedKWh(settings) : null,
    volkswagenStateBefore,
    volkswagenChangedBeforeMs,
  };
  lastCommandAtMs = pulseAtMs;
  await updateEvChargeTracking({ pendingCommand: pendingVerification, lastCommandAtMs: pulseAtMs });
  try {
    // The Shelly is configured as a momentary contact. Both start and stop
    // are the same short ON pulse; its auto-reset state is never read as status.
    await setHaSwitch({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: settings.evChargeSwitch, turnOn: true });
    // The HA switch is a momentary toggle. Remember the commanded charger
    // state separately from measured AC draw: at 100% the car may draw 0 W
    // while the charger still remains enabled and needs a second pulse.
    await updateEvChargeTracking({ chargerEnabled: desiredOn });
    if (!desiredOn && establishInitialOffState(baseline, settings)) {
      // The car may have stopped drawing power itself at the requested SoC.
      // The explicit OFF toggle is still required, but no further AC delta is
      // possible to confirm it; the successful HA pulse is the confirmation.
      pendingVerification = null;
      await updateEvChargeTracking({ pendingCommand: null, chargerEnabled: false });
      console.info(`[ev-switch] Sent stop pulse to ${settings.evChargeSwitch} while AC-OUT load was already at idle; cleared confirmation without waiting for another power drop`);
      return false;
    }
    console.info(`[ev-switch] Sent one momentary pulse to ${settings.evChargeSwitch} for ${desiredOn ? 'start' : 'stop'}; awaiting AC-OUT L1/L2 delta`);
    return true;
  } catch (error) {
    pendingVerification = null;
    await updateEvChargeTracking({ pendingCommand: null });
    throw error;
  }
}

async function confirmPowerTransition(settings: Settings, current: PowerPair, nowMs: number): Promise<boolean> {
  if (!pendingVerification || !hasExpectedDelta(pendingVerification.baseline, current, pendingVerification.desiredOn, settings)) return false;
  const confirmed = pendingVerification;
  pendingVerification = null;
  lastFailedDesired = null;
  const previousState = await loadEvChargeState();
  const tracked = confirmed.desiredOn
    ? {
      estimatedSocPercent: confirmed.socPercentBeforePulse,
      socUpdatedAt: new Date(confirmed.pulseAtMs).toISOString(),
      socSensorValuePercent: confirmed.socSensorUpdatedAt != null
        ? confirmed.socPercentBeforePulse
        : previousState.socSensorValuePercent,
      socSensorUpdatedAt: confirmed.socSensorUpdatedAt ?? previousState.socSensorUpdatedAt,
      chargingSessionStartTotalKWh: confirmed.totalChargedKWhBeforePulse,
      chargingSessionStartSocPercent: confirmed.socPercentBeforePulse,
    }
    : {
      ...(await advanceEstimatedSoc(settings, nowMs)),
      socUpdatedAt: new Date(nowMs).toISOString(),
    };
  const saved = await saveEvChargeState(confirmed.desiredOn, 'power-delta', {
    ...tracked,
    ...(confirmed.desiredOn ? { chargingSessionStartedAtMs: confirmed.pulseAtMs } : {}),
    chargerEnabled: confirmed.desiredOn,
    pendingCommand: null,
  });
  console.info(`[ev-switch] Charging ${confirmed.desiredOn ? 'started' : 'stopped'} confirmed by simultaneous AC-OUT phase power change after ${((nowMs - confirmed.pulseAtMs) / 1000).toFixed(1)}s`);
  await startVolkswagenLatencyWatch(settings, confirmed.desiredOn, confirmed.pulseAtMs, nowMs, confirmed.volkswagenStateBefore, confirmed.volkswagenChangedBeforeMs);
  return saved.charging === confirmed.desiredOn;
}

function startVolkswagenLatencyWatch(settings: Settings, desiredOn: boolean, pulseAtMs: number, powerConfirmedAtMs: number, previousState: string, previousChangedAtMs: number): Promise<void> {
  if (!settings.evVolkswagenChargingStatusSensor) return Promise.resolve();
  return fetchHaEntityState({
    haUrl: settings.haUrl,
    haToken: settings.haToken,
    entityId: settings.evVolkswagenChargingStatusSensor,
  }).then(state => {
    const changedAt = Date.parse(state.last_changed);
    const currentValue = state.state.trim().toLowerCase();
    const targetValue = ['on', 'true', '1', 'charging', 'active', 'aan het laden'].includes(currentValue);
    if (targetValue === desiredOn && Number.isFinite(changedAt) && changedAt > previousChangedAtMs) {
      const latencySeconds = Math.max(0, (changedAt - powerConfirmedAtMs) / 1000);
      void updateEvChargeTracking({ lastVolkswagenLatencySeconds: latencySeconds, lastVolkswagenLatencyAt: new Date().toISOString() });
      console.info(`[ev-switch] Volkswagen charging status had caught up by Victron confirmation (measured delay ${latencySeconds.toFixed(1)}s)`);
      return;
    }
    volkswagenWatch = {
      desiredOn,
      pulseAtMs,
      powerConfirmedAtMs,
      previousState,
      previousChangedAtMs,
      deadlineMs: powerConfirmedAtMs + VW_STATUS_WATCH_MS,
    };
    console.info(`[ev-switch] Tracking Volkswagen charging-status update after Victron power confirmation (${desiredOn ? 'on' : 'off'})`);
  }).catch(error => {
    console.warn('[ev-switch] Could not start Volkswagen status-delay tracking:', error instanceof Error ? error.message : String(error));
  });
}

async function tickVolkswagenLatency(settings: Settings, nowMs: number): Promise<void> {
  if (!volkswagenWatch || !settings.evVolkswagenChargingStatusSensor) return;
  if (nowMs >= volkswagenWatch.deadlineMs) {
    console.info('[ev-switch] Volkswagen status did not catch up within two hours; Victron power remains the charging-status source');
    volkswagenWatch = null;
    return;
  }
  try {
    const state = await fetchHaEntityState({
      haUrl: settings.haUrl,
      haToken: settings.haToken,
      entityId: settings.evVolkswagenChargingStatusSensor,
    });
    const value = state.state.trim().toLowerCase();
    const changedAt = Date.parse(state.last_changed);
    const targetValue = ['on', 'true', '1', 'charging', 'active', 'aan het laden'].includes(value);
    if (targetValue === volkswagenWatch.desiredOn
      && (value !== volkswagenWatch.previousState || changedAt > volkswagenWatch.previousChangedAtMs)
      && Number.isFinite(changedAt)
      && changedAt >= volkswagenWatch.powerConfirmedAtMs) {
      const latencySeconds = Math.max(0, (changedAt - volkswagenWatch.powerConfirmedAtMs) / 1000);
      await updateEvChargeTracking({ lastVolkswagenLatencySeconds: latencySeconds, lastVolkswagenLatencyAt: new Date().toISOString() });
      console.info(`[ev-switch] Volkswagen charging status caught up ${latencySeconds.toFixed(1)}s after Victron AC-OUT confirmation`);
      volkswagenWatch = null;
    }
  } catch (error) {
    console.warn('[ev-switch] Could not read Volkswagen charging status while measuring its delay:', error instanceof Error ? error.message : String(error));
  }
}

export async function requestManualEvCharging(settings: Settings, enabled: boolean) {
  if (manualCommandInProgress) throw new Error('An EV charging command is already being checked');
  manualCommandInProgress = true;
  let overrideWasSet = false;
  try {
    if (pendingVerification || (await loadEvChargeState()).pendingCommand) throw new Error('A previous EV button pulse is still awaiting Victron power confirmation; no second pulse was sent');
    if (!settings.evChargeSwitch) throw new Error('Configure a Charge button entity ID first');
    if (!settings.evAcOutPowerL1Sensor || !settings.evAcOutPowerL2Sensor) throw new Error('Configure both Victron AC-OUT power sensors before controlling EV charging');
    if (!settings.haUrl && !isAddon()) throw new Error('HA URL is not configured');
    if (enabled && settings.evGridOutageBehavior === 'stop') {
      const outageAlreadyDetected = await updateGridOutageState(settings);
      const gridAlarm = await readGridLostAlarm(settings);
      if (outageAlreadyDetected || gridAlarm === 'alarm') throw new Error('EV charging cannot be started while the Victron Grid lost alarm is active');
    }

    const initialCableState = await readCable(settings);
    if (!isCableConnectedAndLocked(initialCableState)) throw new Error('Charging can only be controlled while the cable is connected and locked');
    let current = await readPowerPair(settings);
    await advanceEstimatedSoc(settings);
    const actual = await getChargingStatus(settings, current);
    if (actual.charging === null) throw new Error('Charging state is unknown from Victron power. OptiVolt did not pulse the button to avoid toggling the charger in the wrong direction.');

    if ((actual.charging === enabled && !(enabled === false && actual.chargerEnabled === true))
      || (enabled === true && actual.chargerEnabled === true)) {
      setManualEvChargeOverride(enabled);
      overrideWasSet = true;
      return {
        enabled, charging: actual.charging, confirmed: true, pulseSent: false,
        message: actual.charging === enabled ? `Charging is already ${enabled ? 'on' : 'off'}` : 'The charger is already enabled; no toggle pulse was sent',
      };
    }

    setManualEvChargeOverride(enabled);
    overrideWasSet = true;
    // Average three current readings so other household loads do not make a
    // single-sample spike look like an EV transition.
    const samples = [current];
    for (let i = 0; i < 2; i += 1) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      samples.push(await readPowerPair(settings));
    }
    const baseline: PowerPair = {
      l1: samples.reduce((sum, item) => sum + item.l1, 0) / samples.length,
      l2: samples.reduce((sum, item) => sum + item.l2, 0) / samples.length,
      l1UpdatedMs: samples.at(-1)!.l1UpdatedMs,
      l2UpdatedMs: samples.at(-1)!.l2UpdatedMs,
      sampledAtMs: Date.now(),
    };
    const cableBeforePulse = await readCable(settings);
    if (!isCableConnectedAndLocked(cableBeforePulse)) throw new Error('Charging cable disconnected before the command; no pulse was sent');
    const waitingForPowerConfirmation = await pulseChargeButton(settings, enabled, baseline, MANUAL_CONFIRM_TIMEOUT_MS);
    if (!waitingForPowerConfirmation) {
      return { enabled, charging: false, confirmed: true, pulseSent: true, message: 'Stop pulse sent; Victron AC-OUT was already at idle' };
    }

    const deadline = Date.now() + MANUAL_CONFIRM_TIMEOUT_MS;
    while (Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, POWER_CHECK_INTERVAL_MS));
      const cableState = await readCable(settings);
      if (!isCableConnectedAndLocked(cableState)) {
        await markPendingVerificationTimedOut();
        lastFailedDesired = enabled;
        throw new Error('The cable disconnected before Victron confirmed the charging change');
      }
      current = await readPowerPair(settings);
      if (await confirmPowerTransition(settings, current, Date.now())) {
        return { enabled, charging: enabled, confirmed: true, pulseSent: true, l1_W: current.l1, l2_W: current.l2 };
      }
    }
    await markPendingVerificationTimedOut();
    lastFailedDesired = enabled;
    throw new Error(`The button pulse was sent, but Victron did not confirm charging ${enabled ? 'starting' : 'stopping'} from the simultaneous L1/L2 power change within ${Math.round(MANUAL_CONFIRM_TIMEOUT_MS / 1000)} seconds. No extra pulse was sent.`);
  } catch (error) {
    if (pendingVerification) await markPendingVerificationTimedOut();
    if (overrideWasSet) {
      manualOverride = null;
      pendingTarget = null;
    }
    throw error;
  } finally {
    manualCommandInProgress = false;
  }
}

function currentPlanTarget(nowMs: number): { on: boolean; hardStop: boolean; targetSocPercent: number | null } {
  const plan = getLastPlan();
  if (!plan || plan.result.Status !== 'Optimal' || plan.inputsChangedDuringSolve || !plan.rows.length) return { on: false, hardStop: true, targetSocPercent: null };
  const first = plan.rows[0].timestampMs;
  const end = plan.rows[plan.rows.length - 1].timestampMs + plan.timing.stepMin * 60_000;
  if (nowMs < first || nowMs >= end) return { on: false, hardStop: true, targetSocPercent: null };
  let rowIndex = 0;
  for (let i = plan.rows.length - 1; i >= 0; i -= 1) {
    if (plan.rows[i].timestampMs <= nowMs) { rowIndex = i; break; }
  }
  const row = plan.rows[rowIndex];
  const targetSocPercent = plan.rows.slice(rowIndex).find(candidate => Number.isFinite(candidate.ev_target_soc_percent))?.ev_target_soc_percent ?? null;
  return { on: Number(row.ev_charge) > CHARGE_POWER_THRESHOLD_W, hardStop: false, targetSocPercent };
}

async function tick(): Promise<void> {
  if (running || manualCommandInProgress) return;
  running = true;
  try {
    const settings = await loadSettings();
    if (!settings.evChargeSwitch || !settings.evAcOutPowerL1Sensor || !settings.evAcOutPowerL2Sensor) return;
    if (!settings.haUrl && !isAddon()) return;

    const nowMs = Date.now();
    const gridOutageStop = await updateGridOutageState(settings, nowMs);
    let power: PowerPair;
    try { power = await readPowerPair(settings); }
    catch (error) {
      console.warn('[ev-switch] Cannot observe Victron AC-OUT charging power:', error instanceof Error ? error.message : String(error));
      return;
    }

    const storedBeforeTick = await loadEvChargeState();
    if (!pendingVerification && storedBeforeTick.pendingCommand) pendingVerification = storedBeforeTick.pendingCommand;
    let buttonChangedAtMs = storedBeforeTick.lastChargeButtonChangedAtMs;
    let externalButtonPulseObserved = false;
    try {
      const observedButtonChange = await readChargeButtonChangedAt(settings);
      if (observedButtonChange != null) {
        externalButtonPulseObserved = buttonChangedAtMs != null
          && observedButtonChange > buttonChangedAtMs
          && observedButtonChange >= (lastPowerPair?.sampledAtMs ?? nowMs) - 5_000
          && observedButtonChange <= nowMs + 5_000;
        buttonChangedAtMs = observedButtonChange;
      }
    } catch (error) {
      console.warn('[ev-switch] Could not inspect the momentary charge-button timestamp; power drops will be treated as automatic vehicle stops:', error instanceof Error ? error.message : String(error));
    }
    if (buttonChangedAtMs !== storedBeforeTick.lastChargeButtonChangedAtMs) {
      await updateEvChargeTracking({ lastChargeButtonChangedAtMs: buttonChangedAtMs });
    }
    let actual = await advanceEstimatedSoc(settings, nowMs);
    if (pendingVerification) {
      const pending = pendingVerification;
      if (hasExpectedDelta(pending.baseline, power, pending.desiredOn, settings)) {
        await confirmPowerTransition(settings, power, nowMs);
        actual = await loadEvChargeState();
      } else if (nowMs >= pending.deadlineMs) {
        console.warn(`[ev-switch] No L1/L2 power confirmation for ${pending.desiredOn ? 'start' : 'stop'} pulse before timeout; clearing pending state and suppressing repeat pulses`);
        await markPendingVerificationTimedOut();
        actual = await loadEvChargeState();
      }
    }
    // A just-sent start pulse must not keep the outage safety stop waiting for
    // its full confirmation timeout. The normal three-minute pulse cooldown
    // still applies before OptiVolt can send the compensating stop pulse.
    if (pendingVerification?.desiredOn && gridOutageStop) {
      console.warn('[ev-switch] Cancelling pending EV start verification because grid-outage protection is active');
      await markPendingVerificationTimedOut();
      actual = await loadEvChargeState();
    }

    if (actual.charging === null && establishInitialOffState(power, settings)) actual = await saveEvChargeState(false, 'low-load');

    const observedPlanTarget = settings.evEnabled
      ? currentPlanTarget(nowMs)
      : { on: false, hardStop: true, targetSocPercent: null };
    const observedTargetReached = observedPlanTarget.targetSocPercent != null
      && actual.estimatedSocPercent != null
      && actual.estimatedSocPercent >= observedPlanTarget.targetSocPercent;

    // Track physical/manual transitions too, by the simultaneous two-phase delta.
    if (!pendingVerification && lastPowerPair && pairIsFresh(lastPowerPair) && pairIsFresh(power)) {
      if (actual.charging === false && hasExpectedDelta(lastPowerPair, power, true, settings)) {
        const socSample = await readSocSample(settings).catch(() => null);
        actual = await saveEvChargeState(true, 'power-delta', {
          chargerEnabled: true,
          chargingSessionStartTotalKWh: await readTotalChargedKWh(settings),
          chargingSessionStartSocPercent: socSample?.percent ?? actual.estimatedSocPercent,
          estimatedSocPercent: socSample?.percent ?? actual.estimatedSocPercent,
          socUpdatedAt: new Date(nowMs).toISOString(),
          socSensorValuePercent: socSample?.percent ?? actual.socSensorValuePercent,
          socSensorUpdatedAt: socSample?.updatedAt ?? actual.socSensorUpdatedAt,
        });
        setManualEvChargeOverride(true, nowMs);
        console.info(`[ev-switch] External/manual charging start observed from simultaneous Victron AC-OUT L1/L2 increase; holding until ${new Date(manualOverride!.untilMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
        await startVolkswagenLatencyWatch(settings, true, lastPowerPair.sampledAtMs, nowMs, '', 0);
      } else if (actual.charging === true && hasExpectedDelta(lastPowerPair, power, false, settings)) {
        if (externalButtonPulseObserved) {
          const sensorAtMs = Date.parse(actual.socSensorUpdatedAt ?? '');
          const freshSensorSoc = Number.isFinite(sensorAtMs) && nowMs - sensorAtMs <= EV_SOC_SAMPLE_MAX_AGE_MS
            ? actual.socSensorValuePercent ?? -Infinity
            : -Infinity;
          const knownSoc = Math.max(actual.estimatedSocPercent ?? -Infinity, freshSensorSoc);
          const highSocManualStop = knownSoc > 95;
          actual = await saveEvChargeState(false, 'power-delta', {
            chargerEnabled: false,
            estimatedSocPercent: actual.estimatedSocPercent,
            socUpdatedAt: new Date(nowMs).toISOString(),
            // Near full, suppress the ordinary 15-minute manual override:
            // the car may already be full while its reported SoC is lagging.
            autoStopLatchTargetSocPercent: highSocManualStop ? (observedPlanTarget.targetSocPercent ?? 100) : null,
            autoStopLatchAtMs: highSocManualStop ? nowMs : null,
          });
          setManualEvChargeOverride(false, nowMs);
          console.info(highSocManualStop
            ? `[ev-switch] Manual charging stop confirmed above 95% SoC; suppressing the 15-minute resume and holding until 100% SoC is confirmed or the target changes`
            : `[ev-switch] External/manual charge-button pulse confirmed the charging stop; holding until ${new Date(manualOverride!.untilMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
        } else {
          const latchTarget = observedPlanTarget.targetSocPercent;
          actual = await saveEvChargeState(false, 'power-delta', {
            // The car can stop drawing at full SoC while its delayed HA SoC
            // sensor still reports the previous value. Keep the charger
            // logically enabled so we can always send the explicit OFF pulse.
            chargerEnabled: actual.chargerEnabled ?? true,
            estimatedSocPercent: actual.estimatedSocPercent,
            socUpdatedAt: new Date(nowMs).toISOString(),
            autoStopLatchTargetSocPercent: latchTarget,
            autoStopLatchAtMs: nowMs,
          });
          console.info(`[ev-switch] Victron load dropped without a Shelly button pulse; treating it as the car stopping automatically${latchTarget == null ? '' : ` near planned target ${latchTarget.toFixed(1)}%`}. Sending an explicit OFF pulse and holding the plan until the target is confirmed.`);
        }
        await startVolkswagenLatencyWatch(settings, false, lastPowerPair.sampledAtMs, nowMs, '', 0);
      }
    }
    lastPowerPair = power;
    await tickVolkswagenLatency(settings, nowMs);

    if (pendingVerification) return;
    if (manualOverride && nowMs >= manualOverride.untilMs) manualOverride = null;
    const planTarget = settings.evEnabled ? currentPlanTarget(nowMs) : { on: false, hardStop: true, targetSocPercent: null };
    let autoStopLatched = actual.autoStopLatchAtMs != null;
    if (autoStopLatched && actual.autoStopLatchTargetSocPercent != null
      && ((actual.estimatedSocPercent != null && actual.estimatedSocPercent >= actual.autoStopLatchTargetSocPercent)
        || (planTarget.targetSocPercent != null && Math.abs(planTarget.targetSocPercent - actual.autoStopLatchTargetSocPercent) >= 0.5))) {
      actual = await updateEvChargeTracking({ autoStopLatchTargetSocPercent: null, autoStopLatchAtMs: null });
      autoStopLatched = false;
      console.info('[ev-switch] Automatic vehicle-stop hold cleared because the planned SoC target was reached or changed');
    }
    const targetReached = planTarget.targetSocPercent != null
      && actual.estimatedSocPercent != null
      && actual.estimatedSocPercent >= planTarget.targetSocPercent;
    const sensorAtMs = Date.parse(actual.socSensorUpdatedAt ?? '');
    const freshSensorSoc = Number.isFinite(sensorAtMs) && nowMs - sensorAtMs <= EV_SOC_SAMPLE_MAX_AGE_MS
      ? actual.socSensorValuePercent ?? -Infinity
      : -Infinity;
    const fullSoc = Math.max(actual.estimatedSocPercent ?? -Infinity, freshSensorSoc) >= FULL_SOC_THRESHOLD_PERCENT;
    const minimumBlockMs = Math.max(0, settings.evMinChargeBlock_minutes ?? 0) * 60_000;
    const sessionStartedAtMs = actual.chargingSessionStartedAtMs;
    const minimumBlockStillActive = actual.charging === true
      && minimumBlockMs > 0
      && sessionStartedAtMs != null
      && planTarget.on
      && nowMs < sessionStartedAtMs + minimumBlockMs;
    const desiredOn = gridOutageStop
      ? false
      : targetReached || fullSoc || autoStopLatched
        ? false
        : manualOverride
          ? manualOverride.on
          : minimumBlockStillActive
            ? true
            : planTarget.on;
    const hardStop = gridOutageStop || targetReached || fullSoc || autoStopLatched || !!manualOverride || planTarget.hardStop;
    if (fullSoc && actual.charging !== false) {
      console.info(`[ev-switch] Full SoC (${Math.max(actual.estimatedSocPercent ?? -Infinity, freshSensorSoc).toFixed(1)}%) prevents any further EV start pulse`);
    }
    if (targetReached && actual.charging === true) {
      console.info(`[ev-switch] Estimated EV SoC ${actual.estimatedSocPercent!.toFixed(2)}% reached planned target ${planTarget.targetSocPercent!.toFixed(2)}%; requesting stop`);
    }
    if (actual.charging === null) return;
    const chargerEnabled = actual.chargerEnabled ?? actual.charging;
    const stopPulseNeeded = !desiredOn && chargerEnabled === true;
    if (actual.charging === desiredOn && !stopPulseNeeded) { pendingTarget = null; return; }
    // If the charger was commanded on but the car is drawing no power yet,
    // don't send another toggle pulse: it would turn the charger back off.
    if (desiredOn && chargerEnabled === true) { pendingTarget = null; return; }

    const cableState = await readCable(settings);
    const cableConnected = isCableConnectedAndLocked(cableState);
    const cableJustConnected = cableConnected && lastCableConnected !== true;
    lastCableConnected = cableConnected;
    if (!cableConnected && !(gridOutageStop && !desiredOn)) {
      // Cable guard applies before both start and stop pulses.
      pendingTarget = null;
      return;
    }
    if (lastFailedDesired !== null) {
      if (actual.charging === lastFailedDesired || desiredOn !== lastFailedDesired || (cableJustConnected && desiredOn)) {
        lastFailedDesired = null;
      } else {
        return;
      }
    }
    if (!hardStop && !(cableJustConnected && desiredOn)) {
      if (!pendingTarget || pendingTarget.on !== desiredOn) { pendingTarget = { on: desiredOn, sinceMs: nowMs }; return; }
      if (nowMs - pendingTarget.sinceMs < TARGET_STABLE_MS) return;
    }
    await pulseChargeButton(settings, desiredOn, power, AUTOMATIC_CONFIRM_TIMEOUT_MS);
    pendingTarget = null;
  } catch (error) {
    console.warn('[ev-switch] Could not synchronize EV charging:', error instanceof Error ? error.message : String(error));
  } finally {
    running = false;
  }
}

/** Align the EV charger with the plan through one pulse and measured power confirmation. */
export function startEvSwitchControl(): void {
  if (timer) return;
  void tick();
  timer = setInterval(() => { void tick(); }, POLL_MS);
  timer.unref?.();
}
