import { setPlanStrategyCalculating, updatePlanStrategyUI } from "./state.js";

const $ = (sel) => document.querySelector(sel);

export function getElements() {
  return {
    // actions
    run: $("#run"),
    updateDataBeforeRun: $("#update-data-before-run"),
    pushToVictron: $("#push-to-victron"),
    liveBlockGuardMode: $("#live-block-guard-mode"),
    liveBlockGuardStatus: $("#live-block-guard-status"),
    victronMode: $("#victron-mode"),
    victronModeIndicator: $("#victron-mode-indicator"),
    victronPlanStatus: $("#victron-plan-status"),
    victronPlanIndicator: $("#victron-plan-indicator"),
    optimizerQuickSettingsSection: $("#optimizer-quick-settings"),
    optimizerQuickSettingsBody: $("#optimizer-quick-settings-body"),
    optimizerQuickSettingsSelection: $("#optimizer-quick-settings-selection"),
    sourcePrices: $("#source-prices"),
    sourceLoad: $("#source-load"),
    sourcePv: $("#source-pv"),
    sourceSoc: $("#source-soc"),
    extendedHorizonDays: $("#extended-horizon-days"),
    priceForecastUrl: $("#price-forecast-url"),
    energyTax: $("#price-energy-tax"),
    buyCost: $("#price-buy-cost"),
    sellCost: $("#price-sell-cost"),
    vatPercent: $("#price-vat-percent"),
    netMetering: $("#net-metering"),
    strategy: $("#strategy-mode"),
    planStrategySelect: $("#plan-strategy-select"),
    planStrategy: $("#plan-strategy-value"),
    greenExportMargin: $("#green-export-margin"),
    solverMultiThreadingEnabled: $("#solver-multithreading-enabled"),
    solverMaxThreads: $("#solver-max-threads"),
    solverTimeLimit: $("#solver-time-limit"),
    solverBenchmarkStrategy: $("#solver-benchmark-strategy"),
    solverMipGap: $("#solver-mip-gap"),
    rebalanceToggleLabel: $("#rebalance-toggle-label"),
    rebalanceEnabled: $("#rebalance-enabled"),
    rebalanceNudge: $("#rebalance-nudge"),
    rebalanceHoldHours: $("#rebalance-hold-hours"),
    blockFeedInOnNegativePrices: $("#block-feedin-negative-prices"),

    // numeric inputs
    step: $("#step"),
    cap: $("#cap"),
    minsoc: $("#minsoc"),
    maxsoc: $("#maxsoc"),
    pchg: $("#pchg"),
    pdis: $("#pdis"),
    gimp: $("#gimp"),
    gexp: $("#gexp"),
    etaC: $("#etaC"),
    etaD: $("#etaD"),
    bwear: $("#bwear"),
    idleDrain: $("#idle-drain"),
    terminal: $("#terminal"),
    terminalCustom: $("#terminal-custom"),

    // plan metadata
    planTsStart: $("#plan-ts-start"),

    // charts + status
    optimizerViewToggles: $("#optimizer-view-toggles"),
    evViewToggles: $("#ev-view-toggles"),
    planTsEnd: $("#plan-ts-end"),
    nowSlotWindow: $("#now-slot-window"),
    nowAction: $("#now-action"),
    nowPower: $("#now-power"),
    nowSoc: $("#plan-soc-now"),
    nowSocTarget: $("#now-soc-target"),
    flows: $("#flows"),
    soc: $("#soc"),
    prices: $("#prices"),
    loadpv: $("#loadpv"),
    table: $("#table"),
    tableDess: $("#table-dess"),
    tableKwh: $("#table-kwh"),
    tableUnit: $("#table-unit"),
    status: $("#status"),

    // summary fields
    sumLoad: $("#sum-load-kwh"),
    sumPv: $("#sum-pv-kwh"),
    sumLoadGrid: $("#sum-load-grid-kwh"),
    sumLoadBatt: $("#sum-load-batt-kwh"),
    sumLoadPv: $("#sum-load-pv-kwh"),
    avgImport: $("#avg-import-cent"),
    importCost: $("#plan-import-cost-euro"),
    exportRevenue: $("#plan-export-revenue-euro"),
    batteryWearCost: $("#plan-battery-wear-euro"),
    netRevenue: $("#plan-revenue-euro"),
    showNetRevenue: $("#show-net-revenue"),
    planDailyEnergySection: $("#plan-daily-energy-section"),
    actualFlows: $("#actual-flows"),
    dayActualsPrev: $("#day-actuals-prev"),
    dayActualsDay: $("#day-actuals-day"),
    dayActualsDate: $("#day-actuals-date"),
    dayActualsNext: $("#day-actuals-next"),
    actualViewToggles: $("#day-actuals-view-toggles"),
    showActualRevenue: $("#show-actual-revenue"),
    dayActualsStatus: $("#day-actuals-status"),
    dayResult: $("#day-result-euro"),
    dayCosts: $("#day-costs-euro"),
    dayRevenue: $("#day-revenue-euro"),
    dayBatteryCosts: $("#day-battery-costs-euro"),
    dayGridImportActual: $("#day-grid-import-actual-kwh"),
    dayGridImportPlanned: $("#day-grid-import-planned-kwh"),
    dayGridExportActual: $("#day-grid-export-actual-kwh"),
    dayGridExportPlanned: $("#day-grid-export-planned-kwh"),
    gridBatteryTp: $("#tipping-point-cent"),
    gridChargeTp: $("#grid-charge-point-cent"),
    batteryExportTp: $("#export-point-cent"),
    rebalanceStatus: $("#rebalance-status"),
    rebalanceStatusRow: $("#rebalance-status-row"),

    // VRM section
    vrmFetchSettings: $("#vrm-fetch-settings"),

    // Home Assistant connection (Settings tab)
    haUrl: $("#pred-ha-url"),
    haToken: $("#pred-ha-token"),
    haSettingsGroup: $("#pred-ha-settings-group"),

    // EV summary (Optimizer tab)
    evSummaryBlock: $("#ev-summary-block"),
    sumEvGrid: $("#sum-ev-grid-kwh"),
    sumEvPv: $("#sum-ev-pv-kwh"),
    sumEvBatt: $("#sum-ev-batt-kwh"),
    sumEvTotal: $("#sum-ev-total-kwh"),

    // EV Charging (Settings tab)
    evEnabled: $("#ev-enabled"),
    evMinChargeCurrent: $("#ev-min-charge-current"),
    evMaxChargeCurrent: $("#ev-max-charge-current"),
    evBatteryCapacity: $("#ev-battery-capacity"),
    evChargeEfficiency: $("#ev-charge-efficiency"),
    evSocValuation: $("#ev-soc-valuation"),
    evMaxSoc: $("#ev-max-soc"),
    evTripSocBuffer: $("#ev-trip-soc-buffer"),
    // EV schedule entries (list + inline editor)
    evScheduleEntriesList: $("#ev-schedule-entries-list"),
    evScheduleEntriesCount: $("#ev-schedule-entries-count"),
    evEntryAdd: $("#ev-entry-add"),
    evEntryEditor: $("#ev-entry-editor"),
    evEntryTimeLabel: $("#ev-entry-time-label"),
    evEntryTime: $("#ev-entry-time"),
    evEntryTimeClear: $("#ev-entry-time-clear"),
    evEntryTimeNow: $("#ev-entry-time-now"),
    evEntryTimeHorizon: $("#ev-entry-time-horizon"),
    evEntryEndRow: $("#ev-entry-end-row"),
    evEntryEndTime: $("#ev-entry-end-time"),
    evEntryEndClear: $("#ev-entry-end-clear"),
    evEntryEndHorizon: $("#ev-entry-end-horizon"),
    evEntrySoc: $("#ev-entry-soc"),
    evEntryTripHint: $("#ev-entry-trip-hint"),
    evEntryPresets: $("#ev-entry-presets"),
    evEntrySocLabel: $("#ev-entry-soc-label"),
    evEntryError: $("#ev-entry-error"),
    evEntrySave: $("#ev-entry-save"),
    evEntryDelete: $("#ev-entry-delete"),
    evEntryCancel: $("#ev-entry-cancel"),
    evSocSensor: $("#ev-soc-sensor"),
    evPlugSensor: $("#ev-plug-sensor"),
    evChargePowerSensor: $("#ev-charge-power-sensor"),
    evChargePowerValue: $("#ev-charge-power-value"),
    evTabChargePowerRow: $("#ev-tab-charge-power-row"),
    evTabChargePower: $("#ev-tab-charge-power"),
    evChargeEnergySensor: $("#ev-charge-energy-sensor"),
    evChargeEnergyValue: $("#ev-charge-energy-value"),
    evTabChargeEnergyRow: $("#ev-tab-charge-energy-row"),
    evTabChargeEnergy: $("#ev-tab-charge-energy"),
    evLastChargeEnergySensor: $("#ev-last-charge-energy-sensor"),
    evLastChargeEnergyValue: $("#ev-last-charge-energy-value"),
    evTabLastChargeEnergyRow: $("#ev-tab-last-charge-energy-row"),
    evTabLastChargeEnergy: $("#ev-tab-last-charge-energy"),
    evRangeSensor: $("#ev-range-sensor"),
    ev12vCurrentSensor: $("#ev-12v-current-sensor"),
    ev12vSocSensor: $("#ev-12v-soc-sensor"),
    ev12vVoltageSensor: $("#ev-12v-voltage-sensor"),
    evSocBmsSensor: $("#ev-soc-bms-sensor"),
    evSocValue: $("#ev-soc-value"),
    evPlugValue: $("#ev-plug-value"),
    evRangeValue: $("#ev-range-value"),
    ev12vCurrentValue: $("#ev-12v-current-value"),
    ev12vSocValue: $("#ev-12v-soc-value"),
    ev12vVoltageValue: $("#ev-12v-voltage-value"),
    evSocBmsValue: $("#ev-soc-bms-value"),

    // EV tab
    evNoCharging: $("#ev-no-charging"),
    evChargingSummary: $("#ev-charging-summary"),
    evTabCurrentSocRow: $("#ev-tab-current-soc-row"),
    evTabSocRow: $("#ev-tab-soc-row"),
    evTabCurrentSoc: $("#ev-tab-current-soc"),
    evTabPlugRow: $("#ev-tab-plug-row"),
    evTabPlugStatus: $("#ev-tab-plug-status"),
    evTabRangeRow: $("#ev-tab-range-row"),
    evTabRange: $("#ev-tab-range"),
    evTab12vCurrentRow: $("#ev-tab-12v-current-row"),
    evTab12vCurrent: $("#ev-tab-12v-current"),
    evTab12vSocRow: $("#ev-tab-12v-soc-row"),
    evTab12vSoc: $("#ev-tab-12v-soc"),
    evTab12vVoltageRow: $("#ev-tab-12v-voltage-row"),
    evTab12vVoltage: $("#ev-tab-12v-voltage"),
    evTabGridKwh: $("#ev-tab-grid-kwh"),
    evTabPvKwh: $("#ev-tab-pv-kwh"),
    evTabBattKwh: $("#ev-tab-batt-kwh"),
    evTabTotalKwh: $("#ev-tab-total-kwh"),
    evTabSplitBar: $("#ev-tab-split-bar"),
    evTabTotalCost: $("#ev-tab-total-cost"),
    evTabEffectiveRate: $("#ev-tab-effective-rate"),
    evTabFreeSolar: $("#ev-tab-free-solar"),
    evTabModeRows: $("#ev-tab-mode-rows"),
    evPowerChart: $("#ev-power-chart"),
    evSocChartTab: $("#ev-soc-chart-tab"),
    evScheduleTable: $("#ev-schedule-table"),
  };
}

export function wireGlobalInputs(
  els,
  {
    onInput, onSave = onInput, onRun, onTableDisplayChange = onRun, onGuardSettingsChange = () => {}, updateTerminalCustomUI,
  }
) {
  const syncStrategyLabel = (calculating = false) => {
    setPlanStrategyCalculating(els, calculating);
    updatePlanStrategyUI(els);
    const strategy = els.strategy?.value;
    document.querySelector("#green-settings")?.classList.toggle("hidden", strategy !== "green");
    document.querySelector("#winter-settings")?.classList.toggle("hidden", strategy !== "winter");
    document.querySelector("#trade-settings")?.classList.toggle("hidden", strategy !== "aggressive");
  };

  // Auto-save only settings-owned controls.
  for (const el of document.querySelectorAll("[data-settings-input]")) {
    if (el.dataset.optimizerQuickMirror) continue; // Mirrors dispatch changes through their source input
    const handler = el.hasAttribute('data-no-autosolve') ? onSave : onInput;
    el.addEventListener("input", handler);
    el.addEventListener("change", handler);
    if (el === els.liveBlockGuardMode || el === els.pushToVictron) {
      el.addEventListener("change", onGuardSettingsChange);
    }
  }

  if (els.planStrategySelect && els.strategy) els.planStrategySelect.value = els.strategy.value;
  els.strategy?.addEventListener("input", () => syncStrategyLabel(false));
  els.strategy?.addEventListener("change", () => syncStrategyLabel(false));
  els.planStrategySelect?.addEventListener("change", () => {
    if (!els.strategy) return;
    els.strategy.value = els.planStrategySelect.value;
    els.strategy.dispatchEvent(new Event("change", { bubbles: true }));
  });
  syncStrategyLabel();

  const syncSolverThreadInput = () => {
    if (els.solverMaxThreads) els.solverMaxThreads.disabled = !els.solverMultiThreadingEnabled?.checked;
  };
  // Keep one visible MIP-gap input while retaining an independent value for
  // each strategy. Capture phase ensures the settings snapshot sees the
  // newly selected strategy and its corresponding gap.
  let activeMipGapStrategy = els.solverBenchmarkStrategy?.value || "green";
  const gapDatasetKey = (strategy) => `mipGap${strategy[0].toUpperCase()}${strategy.slice(1)}`;
  const saveVisibleMipGap = () => {
    if (els.solverMipGap) els.solverMipGap.dataset[gapDatasetKey(activeMipGapStrategy)] = els.solverMipGap.value;
  };
  const syncVisibleMipGap = () => {
    if (!els.solverBenchmarkStrategy || !els.solverMipGap) return;
    saveVisibleMipGap();
    activeMipGapStrategy = els.solverBenchmarkStrategy.value || "green";
    const value = els.solverMipGap.dataset[gapDatasetKey(activeMipGapStrategy)];
    els.solverMipGap.value = value ?? "2.00";
  };
  els.solverBenchmarkStrategy?.addEventListener("input", syncVisibleMipGap, true);
  els.solverBenchmarkStrategy?.addEventListener("change", syncVisibleMipGap, true);
  els.solverMipGap?.addEventListener("input", saveVisibleMipGap, true);
  els.solverMipGap?.addEventListener("change", saveVisibleMipGap, true);
  els.solverMultiThreadingEnabled?.addEventListener("change", syncSolverThreadInput);
  syncSolverThreadInput();

  els.terminal?.addEventListener("change", updateTerminalCustomUI);
  updateTerminalCustomUI();

  // Manual recompute
  els.run?.addEventListener("click", onRun);

  // Table display toggles
  els.tableKwh?.addEventListener("change", onTableDisplayChange);
  els.tableDess?.addEventListener("change", onTableDisplayChange);

  // Keyboard shortcut: Ctrl+Enter (or Cmd+Enter) to Recompute
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      // Visual feedback via focus, then click
      els.run?.focus();
      els.run?.click();
    }
  });
}

export function wireVrmSettingInput(els, { onRefresh }) {
  els.vrmFetchSettings?.addEventListener("click", onRefresh);
}
