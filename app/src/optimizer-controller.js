import { mountGuardBlockTooltip } from "./live-block-guard-tooltip.js?v=20261218-header-nl-copy-v2";
import { getUiLocale, t } from "./i18n.js?v=20261218-header-nl-copy-v2";
import {
  drawFlowsBarStackSigned,
  drawSocChart,
  drawBatterySocChart,
  drawEvSocChartTab,
  drawPricesStepLines,
  drawLoadPvGrouped,
} from "./charts.js?v=20261219-soc-price-lines-mobile-v1";
import { renderTable } from "./table.js?v=20261218-header-nl-copy-v2";
import { debounce } from "./utils.js";
import { saveConfig } from "./config-store.js";
import { fetchLastPlan, requestRemoteSolve } from "./api/api.js";
import { updateEvPanel, collectEvSettings, initEvPanelToggles, refreshEvSocChart } from "./ev-tab.js?v=20261218-header-nl-copy-v2";
import {
  snapshotUI,
  updatePlanMeta,
  updateRebalanceNudgeUI,
  updateMonthlyBatteryCalibrationUI,
  updateSummaryUI,
  updatePlanCostsUI,
  setPlanStrategyCalculating,
} from "./state.js?v=20261218-header-nl-copy-v2";
import { dailyGridEnergyTotals, localDateKey, resolvePlanView, storeViewRange, storeFlowsResolution } from "./plan-view.js";
import {
  beginPlanRequest,
  getPlan,
  isCurrentPlanRequest,
  setPlan,
  subscribePlan,
} from "./plan-store.js";
import { mountViewToggles, subscribeViewToggles } from "./view-toggles.js";
import { getEvDisplayedSocPercent } from "./ev-settings.js?v=20261218-header-nl-copy-v2";
import { renderNowPanel, startNowPanelTicker } from "./now-panel.js";
import { displayPriceRows, displayPriceSummary, priceDisplayMultiplier } from "./price-display.js?v=20261215-prices-vat-v1";
import { fetchLiveBlockGuardStatus, refreshLiveBlockGuard as requestLiveBlockGuardRefresh, updateLiveBlockGuardMonitorPlan } from "./api/api.js";

const CHART_PLACEHOLDER_IDLE = "Run the optimizer to see results";
const NET_REVENUE_LINE_KEY = "optivolt:showNetRevenueLine";
const SEG_ACTIVE = "rounded-full px-2.5 py-1 text-xs font-medium bg-white text-ink shadow-sm dark:bg-slate-700 dark:text-slate-100 transition-all";
const SEG_INACTIVE = "rounded-full px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-all";
const PLACEHOLDER_SELECTOR = "#panel-optimizer .chart-empty span, #panel-ev .chart-empty span";

function setNetRevenueToggleState(button, active) {
  if (!button) return;
  button.className = active ? SEG_ACTIVE : SEG_INACTIVE;
  button.setAttribute("aria-pressed", String(active));
}

/** Text of the not-yet-drawn chart overlays on the plan-driven tabs. */
function setChartPlaceholders(text) {
  for (const span of document.querySelectorAll(PLACEHOLDER_SELECTOR)) {
    span.textContent = text;
  }
}

export function createOptimizerController({
  els,
  services = {},
  getEvEntries = () => [],
  onPlanRows = () => {},
  onForecastsRefreshed = () => {},
  refreshEvEntries = async () => {},
}) {
  const deps = {
    debounce,
    drawFlowsBarStackSigned,
    drawLoadPvGrouped,
    drawPricesStepLines,
    drawSocChart,
    drawBatterySocChart,
    drawEvSocChartTab,
    fetchLastPlan,
    renderTable,
    requestRemoteSolve,
    saveConfig,
    snapshotUI,
    updateEvPanel,
    updatePlanMeta,
    updateRebalanceNudgeUI,
    updateMonthlyBatteryCalibrationUI,
    updateSummaryUI,
    ...services,
  };

  const guardTooltip = mountGuardBlockTooltip(els.liveBlockGuardStatus);
  const viewToggles = mountViewToggles(els.optimizerViewToggles);
  let latestBatterySoc = null;
  let openSocChartKind = null;

  function updateSocMeter(value, valueElement, meterElement, fillElement) {
    if (!valueElement || !meterElement || !fillElement) return;
    const numeric = Number(value);
    const valid = value !== null && value !== undefined && Number.isFinite(numeric) && numeric >= 0 && numeric <= 100;
    valueElement.textContent = valid ? `${Math.round(numeric)}%` : "—";
    fillElement.style.width = valid ? `${numeric}%` : "0%";
    if (valid) {
      meterElement.setAttribute("aria-valuenow", String(Math.round(numeric)));
      meterElement.setAttribute("aria-valuetext", `${Math.round(numeric)}%`);
    } else {
      meterElement.removeAttribute("aria-valuenow");
      meterElement.removeAttribute("aria-valuetext");
    }
  }

  function renderSocOverview(batterySoc = latestBatterySoc ?? getPlan().initialSoc_percent) {
    updateSocMeter(batterySoc, els.socOverviewBatteryValue, els.socOverviewBatteryMeter, els.socOverviewBatteryFill);
    updateSocMeter(getEvDisplayedSocPercent(els), els.socOverviewEvValue, els.socOverviewEvMeter, els.socOverviewEvFill);
  }

  function renderSocDialogChart(kind = openSocChartKind) {
    if (!els.socChartDialogCanvas || !kind) return;
    const planView = currentPlanView();
    if (!planView.rows.length) return;
    if (kind === "battery") {
      deps.drawBatterySocChart(
        els.socChartDialogCanvas,
        planView.rows,
        getVizConfig().stepSize_m,
        getPlan().pricesKnownUntilMs,
      );
      return;
    }
    deps.drawEvSocChartTab(els.socChartDialogCanvas, planView.rows, {
      ...getEvSettings(),
      currentSocPercent: getEvDisplayedSocPercent(els),
      includeEnergyPrices: true,
      pricesKnownUntilMs: getPlan().pricesKnownUntilMs,
    });
  }

  function openSocDialog(kind) {
    if (!els.socChartDialog || !els.socChartDialogTitle) return;
    openSocChartKind = kind;
    updateSocDialogTitle(kind);
    if (typeof els.socChartDialog.showModal === "function") {
      if (!els.socChartDialog.open) els.socChartDialog.showModal();
    } else {
      els.socChartDialog.setAttribute("open", "");
    }
    renderSocDialogChart(kind);
  }

  function updateSocDialogTitle(kind = openSocChartKind) {
    if (!els.socChartDialogTitle || !kind) return;
    const dutch = document.documentElement.lang.toLowerCase().startsWith("nl");
    els.socChartDialogTitle.textContent = kind === "battery"
      ? (dutch ? "Batterij SoC" : "Battery SoC")
      : "EV SoC";
  }

  function closeSocDialog() {
    if (typeof els.socChartDialog?.close === "function" && els.socChartDialog.open) {
      els.socChartDialog.close();
    } else {
      els.socChartDialog?.removeAttribute("open");
    }
    openSocChartKind = null;
  }

  els.socOverviewBatteryOpen?.addEventListener("click", () => openSocDialog("battery"));
  els.socOverviewEvOpen?.addEventListener("click", () => openSocDialog("ev"));
  els.socChartDialogClose?.addEventListener("click", closeSocDialog);
  els.socChartDialog?.addEventListener("click", event => {
    if (event.target === els.socChartDialog) closeSocDialog();
  });
  els.socChartDialog?.addEventListener("close", () => { openSocChartKind = null; });
  window.addEventListener("optivolt:languagechange", () => {
    if (openSocChartKind) updateSocDialogTitle(openSocChartKind);
  });

  async function refreshSocOverview() {
    if (typeof deps.fetchStoredData !== "function") return;
    try {
      const data = await deps.fetchStoredData();
      const rawCurrent = data?.soc?.value;
      const current = Number(rawCurrent);
      if (rawCurrent !== null && rawCurrent !== undefined && Number.isFinite(current) && current >= 0 && current <= 100) latestBatterySoc = current;
      renderSocOverview();
    } catch {
      // Keep the last known reading visible when the data endpoint is briefly unavailable.
    }
  }

  if (els.showNetRevenue) {
    let enabled = false;
    try { enabled = localStorage.getItem(NET_REVENUE_LINE_KEY) === "true"; } catch { /* Storage can be unavailable in private mode. */ }
    setNetRevenueToggleState(els.showNetRevenue, enabled);
    els.showNetRevenue.addEventListener("click", () => {
      enabled = els.showNetRevenue.getAttribute("aria-pressed") !== "true";
      setNetRevenueToggleState(els.showNetRevenue, enabled);
      try { localStorage.setItem(NET_REVENUE_LINE_KEY, String(enabled)); } catch { /* Keep the current tab toggle state. */ }
      queuePersistSnapshot();
      renderVisuals();
    });
  }
  initEvPanelToggles(els);
  subscribeViewToggles(() => {
    queuePersistSnapshot();
    renderVisuals();
  });

  function hydrateChartPreferences(config) {
    if (config.chartViewRange != null) storeViewRange(config.chartViewRange);
    if (config.chartFlowsResolution != null) storeFlowsResolution(config.chartFlowsResolution);
    if (typeof config.chartShowNetRevenue === "boolean" && els.showNetRevenue) {
      setNetRevenueToggleState(els.showNetRevenue, config.chartShowNetRevenue);
    }
    renderVisuals();
  }

  // Everything the plan drives is painted from the store, so a plan set from
  // anywhere (fresh solve, boot's cached fetch) renders the same way.
  subscribePlan((plan) => {
    renderPlan(plan);
    void refreshLiveBlockGuardStatus();
  });

  // Price/forecast updates may be calculated by Home Assistant while this tab
  // is open. Poll the cached plan and repaint only when it is newer and matches
  // the current server inputs; renderPlan updates the four plan cost amounts.
  let lastSeenPlanAt = getPlan().computedAtMs ?? 0;
  let lastReportedPushAtMs = null;
  setInterval(async () => {
    try {
      const latest = await deps.fetchLastPlan();
      updateLatestPushStatus(latest);
      if (
        latest?.inputsCurrent === true &&
        Array.isArray(latest.rows) &&
        latest.rows.length > 0 &&
        Number(latest.computedAtMs) > lastSeenPlanAt
      ) {
        lastSeenPlanAt = Number(latest.computedAtMs);
        setPlan(latest);
      }
    } catch {
      // No current cached plan yet; the next poll will retry.
    }
  }, 30_000);

  async function refreshLiveBlockGuardStatus(refreshBackend = false) {
    if (!els.liveBlockGuardStatus) return;
    try {
      const current = getPlan();
      const allRows = current.rows;
      const rowStepMin = allRows.length > 1
        ? (allRows[1].timestampMs - allRows[0].timestampMs) / 60_000
        : getVizConfig().stepSize_m;
      const currentRowIndex = allRows.length > 0 && Number.isFinite(rowStepMin) && rowStepMin > 0
        ? Math.max(0, Math.floor((Date.now() - allRows[0].timestampMs) / (rowStepMin * 60_000)))
        : 0;
      const rows = allRows.slice(currentRowIndex, currentRowIndex + 4);
      const monitorPlan = els.liveBlockGuardMode?.value === "monitor"
        && current.solverStatus === "Optimal" && current.inputsCurrent !== false
        && rows.length > 0 && Number.isFinite(rowStepMin) && rowStepMin > 0
        ? {
          solverStatus: current.solverStatus,
          computedAtMs: current.computedAtMs,
          timing: { startMs: rows[0].timestampMs, stepMin: rowStepMin },
          rows,
        }
        : null;
      await updateLiveBlockGuardMonitorPlan(monitorPlan);
      if (refreshBackend) await requestLiveBlockGuardRefresh();
      const status = await fetchLiveBlockGuardStatus();
      guardTooltip.update(status);
      const isPercent = (value) => typeof value === "number" && Number.isFinite(value);
      const roundedPercent = (value) => String(Math.round(value)) + "%";
      const monitorMode = status.mode === "monitor";
      const rawStatus = typeof status.status === "string" ? status.status : "Status unavailable";
      const monitorStatus = rawStatus.replace(/^Monitor:\s*/, "").replace(/^Monitoring SoC;\s*/, "");
      const displayStatus = monitorMode
        ? `${t("Monitor only")}: ${t(/^waiting for the (charging|discharging) target$/.test(monitorStatus)
          ? "monitoring Victron DESS targets" : monitorStatus)}`
        : t(rawStatus);
      const soc = isPercent(status.soc_percent) ? ` · ${t("Current SoC")} ` + roundedPercent(status.soc_percent) : "";
      const victronValue = isPercent(status.activeTarget_percent) ? status.activeTarget_percent : status.writtenTarget_percent;
      const victronTarget = isPercent(victronValue) ? ` · ${t("Victron SoC target")} ` + roundedPercent(victronValue) : "";
      const planTarget = isPercent(status.plannedTarget_percent) ? ` · ${t("OptiVolt plan target")} ` + roundedPercent(status.plannedTarget_percent) : "";
      const proposal = monitorMode && isPercent(status.proposedTarget_percent)
        ? ` · ${t("OptiVolt would")} ` + t(status.direction === "discharge" ? "lower" : "raise")
          + " target to " + roundedPercent(status.proposedTarget_percent) : "";
      const reason = status.reason ? t(status.reason) : "";
      els.liveBlockGuardStatus.textContent = `${displayStatus}${soc}${victronTarget}${planTarget}${proposal}${reason ? ` — ${reason}` : ""}`;
    } catch {
      guardTooltip.update(null);
      els.liveBlockGuardStatus.textContent = "Guard status temporarily unavailable";
    }
  }
  void refreshLiveBlockGuardStatus();
  setInterval(() => { void refreshLiveBlockGuardStatus(); }, 30_000);

  // The "Now" block follows the wall clock, not the plan's first row, so it
  // keeps pointing at the right slot without a page reload.
  startNowPanelTicker(() => renderNowPanel(els, {
    rows: getPlan().rows,
    stepSize_m: getVizConfig().stepSize_m,
    initialSoc_percent: getPlan().initialSoc_percent,
  }));

  const debounceRun = deps.debounce(onRun, 250);
  const persistConfigDebounced = deps.debounce((cfg) => {
    void persistConfig(cfg);
  }, 600);

  // Render everything that derives from the plan: meta, summary, charts,
  // table, Now panel, EV panel.
  function renderPlan(plan) {
    const { rows } = plan;
    const planBatterySoc = Number(plan.initialSoc_percent);
    if (Number.isFinite(planBatterySoc) && planBatterySoc >= 0 && planBatterySoc <= 100) latestBatterySoc = planBatterySoc;
    renderSocOverview();
    const priceMultiplier = priceDisplayMultiplier(els.showPricesInclVat?.checked, els.vatPercent?.value);

    // Plan end is the last planned slot's start, not the boundary after it.
    deps.updatePlanMeta(els, plan.tsStart, rows[rows.length - 1]?.timestampMs ?? null);
    deps.updateSummaryUI(els, displayPriceSummary(plan.summary, priceMultiplier));
    deps.updateRebalanceNudgeUI(els, plan.rebalanceNudge);
    deps.updateMonthlyBatteryCalibrationUI(els, plan.monthlyCalibration);

    const cfgForViz = getVizConfig();

    renderVisuals();
    renderNowPanel(els, {
      rows: displayPriceRows(rows, priceMultiplier),
      stepSize_m: cfgForViz.stepSize_m,
      initialSoc_percent: plan.initialSoc_percent,
    });
    deps.updateEvPanel(
      els,
      rows,
      plan.summary,
      cfgForViz.stepSize_m,
      getEvSettings(),
    );
    onPlanRows(rows);
  }

  // Show the server's cached plan (if it still covers now) instead of solving
  // on page load. Returns the fetched payload so the caller can judge whether
  // a fresh solve is still warranted, or null — cheaply, without touching the
  // UI — when there is nothing usable to show.
  async function loadLastPlan() {
    const seq = beginPlanRequest();
    let result;
    try {
      result = await deps.fetchLastPlan();
    } catch {
      return null;
    }
    if (!isCurrentPlanRequest(seq)) return null;
    if (!Array.isArray(result?.rows) || result.rows.length === 0) return null;

    setPlan(result);
    if (els.status) {
      els.status.textContent = `Loaded existing plan${formatPlanTime(result.computedAtMs)}`;
      els.status.className = "text-sm font-medium text-ink dark:text-slate-100";
    }
    updateLatestPushStatus(result);
    return result;
  }

  async function onRun() {
    if (typeof persistConfigDebounced.cancel === "function") {
      persistConfigDebounced.cancel();
    }

    const seq = beginPlanRequest();
    setPlanStrategyCalculating(els, els.strategy?.value === "green" || els.strategy?.value === "winter" || els.strategy?.value === "self_sufficiency");

    if (els.status) {
      els.status.textContent = "Calculating…";
      els.status.className = "text-sm font-medium text-ink dark:text-slate-100";
    }
    // Until the first plan lands the charts are bare placeholders reading
    // "Run the optimizer…", which contradicts the status line while a solve is
    // actually in flight. renderChart hides them for good once it draws.
    setChartPlaceholders("Calculating…");

    const runBtn = els.run;
    if (runBtn) {
      runBtn.classList.add('loading');
      runBtn.disabled = true;
    }

    try {
      const settingsSaved = await persistConfig();
      if (!settingsSaved) {
        // Do not run a solve using stale server settings after the user's current
        // settings failed validation or could not be saved. persistConfig has
        // already put the specific settings error in the status line.
        setChartPlaceholders(CHART_PLACEHOLDER_IDLE);
        return;
      }

      const updateData = !!els.updateDataBeforeRun?.checked;
      const writeToVictron = !!els.pushToVictron?.checked;
      const result = await deps.requestRemoteSolve({ updateData, writeToVictron });
      if (!isCurrentPlanRequest(seq)) return;

      // The solve prunes EV schedule entries that have played out (an arrival the car has
      // made, a departed trip). The entries this page holds are the ones it fetched on load,
      // so without a re-read the charts keep drawing annotations for events the server has
      // already dropped. Refresh before painting, so the plan and its annotations agree.
      // A failed refresh must not turn a solved plan into an error: keep the entries we have.
      try {
        await refreshEvEntries();
      } catch (evError) {
        console.error("Failed to refresh EV schedule entries", evError);
      }
      if (!isCurrentPlanRequest(seq)) return;

      const solverStatus =
        typeof result?.solverStatus === "string" ? result.solverStatus : "OK";

      // The plan is solved by now — and, when writeToVictron is set, already written over MQTT.
      // A throw while drawing it is a display failure, not a planning failure, so it must not
      // fall through to the outer catch and wipe a summary that computed fine.
      try {
        updateRunStatus(
          solverStatus,
          writeToVictron,
          result?.computedAtMs,
          result?.lastVictronPushAtMs,
          result?.victronPushSkippedReason,
        );
        setPlan(result);
        window.dispatchEvent(new Event("optivolt:plan-recomputed"));
      } catch (renderError) {
        console.error("Failed to render plan", renderError);
        if (els.status) {
          els.status.textContent = `Plan calculated, but display failed${formatPlanTime(result?.computedAtMs)}: ${renderError.message}`;
          els.status.className = "text-sm font-medium text-amber-600 dark:text-amber-400";
        }
      }
    } catch (err) {
      console.error(err);
      if (!isCurrentPlanRequest(seq)) return;
      if (els.status) {
        els.status.textContent = `Error: ${err.message}`;
        els.status.className = "text-sm font-medium text-red-600 dark:text-red-400";
      }
      setChartPlaceholders(CHART_PLACEHOLDER_IDLE);
      deps.updateSummaryUI(els, null);
    } finally {
      // A superseded run leaves the button alone: the run that replaced it is
      // still in flight and owns the spinner.
      if (isCurrentPlanRequest(seq)) {
        setPlanStrategyCalculating(els, false);
        if (runBtn) {
          runBtn.classList.remove('loading');
          runBtn.disabled = false;
        }
      }
    }
  }

  function onTableDisplayChange() {
    queuePersistSnapshot();
    renderScheduleTable();
  }

  // What the current plan looks like through the view toggles: visible rows,
  // bar resolution, and the rebalance window remapped onto whatever gets drawn.
  function currentPlanView() {
    const plan = getPlan();
    return resolvePlanView({
      rows: plan.rows,
      stepSize_m: getVizConfig().stepSize_m,
      standardEndMs: plan.standardWindowEndMs,
      rebalanceWindow: plan.rebalanceWindow,
    });
  }

  function renderScheduleTable(planView = currentPlanView()) {
    if (!planView.rows.length) return false;
    const priceMultiplier = priceDisplayMultiplier(els.showPricesInclVat?.checked, els.vatPercent?.value);
    deps.renderTable({
      rows: displayPriceRows(planView.rows, priceMultiplier),
      cfg: getVizConfig(),
      targets: { table: els.table, tableUnit: els.tableUnit },
      showKwh: !!els.tableKwh?.checked,
      showDess: !!els.tableDess?.checked,
      rebalanceWindow: planView.rebalanceWindow,
      evSettings: getEvSettings(),
    });
    return true;
  }

  // Re-render charts + table from the stored plan (no solve).
  function renderVisuals() {
    renderSocOverview();
    const planView = currentPlanView();
    const priceMultiplier = priceDisplayMultiplier(els.showPricesInclVat?.checked, els.vatPercent?.value);
    const displayRows = displayPriceRows(planView.rows, priceMultiplier);
    const displayChartRows = displayPriceRows(planView.chartRows, priceMultiplier);
    updatePlanCostsUI(els, displayRows, els.strategy?.value);
    const cfg = getVizConfig();
    const dailyGridTotals = dailyGridEnergyTotals(planView.rows, cfg.stepSize_m)
      .filter(day => day.date !== localDateKey(Date.now()));
    if (els.planDailyEnergySection) els.planDailyEnergySection.hidden = dailyGridTotals.length === 0;
    if (!planView.rows.length) return false;
    const { rows, chartStepSize_m, chartRebalanceWindow } = planView;
    const evSettings = getEvSettings();

    viewToggles.update(planView);

    deps.drawFlowsBarStackSigned(
      els.flows, displayChartRows, chartStepSize_m, chartRebalanceWindow, evSettings, els.showNetRevenue?.getAttribute("aria-pressed") === "true",
      null, { dailyGridTotals },
    );
    const currentEvSoc = getEvDisplayedSocPercent(els);
    deps.drawSocChart(els.soc, rows, cfg.stepSize_m, evSettings,
      currentEvSoc);
    deps.drawPricesStepLines(els.prices, displayRows, cfg.stepSize_m, getPlan().pricesKnownUntilMs);
    deps.drawLoadPvGrouped(els.loadpv, rows, cfg.stepSize_m);
    renderScheduleTable(planView);
    if (openSocChartKind && els.socChartDialog?.open) renderSocDialogChart(openSocChartKind);
    return true;
  }

  async function persistConfig(cfg = deps.snapshotUI(els)) {
    try {
      const result = await deps.saveConfig(cfg);
      // Changing the horizon makes the server regenerate the load/PV forecasts.
      // The Predictions tab caches those series, so it has to re-read them or
      // it keeps charting the old window until a manual run or a reload.
      if (result?.forecastsRefreshed) await onForecastsRefreshed();
      if (els.status) {
        if (result?.victronModeConfirmed === 1) {
          els.status.textContent =
            "Push disabled · Victron DESS mode 1 (VRM) confirmed";
        } else if (result?.victronModeConfirmed === 4) {
          els.status.textContent =
            "Victron DESS mode 4 confirmed · Preparing plan push…";
        }
      }
      return true;
    } catch (error) {
      console.error("Failed to persist settings", error);
      if (els.status) els.status.textContent = `Settings error: ${error.message}`;
      return false;
    }
  }

  function queuePersistSnapshot() {
    persistConfigDebounced(deps.snapshotUI(els));
  }

  async function onGuardSettingsChange(event) {
    const pushEnabled =
      event?.currentTarget === els.pushToVictron &&
      els.pushToVictron.checked === true;

    if (els.liveBlockGuardStatus) {
      els.liveBlockGuardStatus.textContent = "Updating guard status…";
    }

    if (typeof persistConfigDebounced.cancel === "function") {
      persistConfigDebounced.cancel();
    }

    const saved = await persistConfig();
    if (!saved) return;

    await refreshLiveBlockGuardStatus(true);

    // Only enabling Push triggers an automatic recompute.
    // OFF keeps the existing mode-1 handover behavior.
    if (pushEnabled && els.pushToVictron.checked) {
      await onRun();
    }
  }

  function updateRunStatus(solverStatus, writeToVictron, computedAtMs, lastVictronPushAtMs, victronPushSkippedReason) {
    if (!els.status) return;

    if (victronPushSkippedReason && String(solverStatus).toLowerCase() === "optimal") {
      els.status.textContent = `Plan calculated locally${formatPlanTime(computedAtMs)} · not sent to Victron (${victronPushSkippedReason})`;
      els.status.className = "text-sm font-medium text-emerald-600 dark:text-emerald-400";
      return;
    }

    if (writeToVictron && Number.isFinite(lastVictronPushAtMs)
      && (lastReportedPushAtMs === null || lastVictronPushAtMs > lastReportedPushAtMs)) {
      updateLatestPushStatus({ lastVictronPushAtMs });
      return;
    }

    const nonOptimal =
      typeof solverStatus === "string" &&
      solverStatus.toLowerCase() !== "optimal";

    let label;
    let colorClass = "text-emerald-600 dark:text-emerald-400";

    if (nonOptimal) {
      label = `Plan status: ${solverStatus}${formatPlanTime(computedAtMs)}`;
      colorClass = "text-amber-600 dark:text-amber-400";
    } else {
      // A local recompute still needs a terminal status. Keep the latest
      // confirmed push visible without leaving the status stuck on Calculating.
      const lastPushAtMs = lastReportedPushAtMs ?? lastVictronPushAtMs;
      const lastPushLabel = Number.isFinite(lastPushAtMs)
        ? ` · last Victron push${formatPlanTime(lastPushAtMs)}`
        : "";
      label = writeToVictron
        ? `Plan calculated; Victron push not confirmed${formatPlanTime(computedAtMs)}${lastPushLabel}`
        : `Plan calculated locally${formatPlanTime(computedAtMs)} · not sent to Victron${lastPushLabel}`;
    }
    els.status.textContent = label;
    els.status.className = `text-sm font-medium ${colorClass}`;
  }

  function updateLatestPushStatus(plan) {
    const pushedAtMs = Number(plan?.lastVictronPushAtMs);
    if (!els.status || !Number.isFinite(pushedAtMs) || pushedAtMs <= 0) return;
    if (lastReportedPushAtMs !== null && pushedAtMs <= lastReportedPushAtMs) return;

    lastReportedPushAtMs = pushedAtMs;
    els.status.textContent = `Plan updated and sent to Victron${formatPlanTime(pushedAtMs)}`;
    els.status.className = "text-sm font-medium text-emerald-600 dark:text-emerald-400";
  }

  function formatPlanTime(timestampMs) {
    if (!Number.isFinite(timestampMs)) return "";
    const time = new Intl.DateTimeFormat(getUiLocale(), {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(timestampMs));
    return ` (${time})`;
  }

  function getVizConfig() {
    return {
      stepSize_m: Number(els.step?.value),
      batteryCapacity_Wh: Number(els.cap?.value),
    };
  }

  function getEvSettings() {
    if (!els.evEnabled?.checked) return null;
    return collectEvSettings(getEvEntries());
  }

  return {
    debounceRun,
    loadLastPlan,
    onRun,
    onTableDisplayChange,
    hydrateChartPreferences,
    onGuardSettingsChange,
    persistConfig,
    persistConfigDebounced,
    queuePersistSnapshot,
    renderScheduleTable,
    renderVisuals,
    renderPriceDisplay() {
      const plan = getPlan();
      if (!plan.rows.length) return false;
      renderPlan(plan);
      return true;
    },
    refreshEvSocVisuals() {
      const plan = getPlan();
      if (!plan.rows.length) return;
      const cfg = getVizConfig();
      const planView = currentPlanView();
      deps.drawSocChart(els.soc, planView.rows, cfg.stepSize_m, getEvSettings(), getEvDisplayedSocPercent(els));
      refreshEvSocChart(els);
      renderSocOverview();
      if (openSocChartKind === "ev" && els.socChartDialog?.open) renderSocDialogChart("ev");
    },
    refreshSocOverview,
  };
}
