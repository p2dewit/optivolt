import { setPlanStrategyCalculating, updatePlanStrategyUI } from "./state.js?v=20261218-header-nl-copy-v2";
import { t } from "./i18n.js?v=20261218-strategy-confirm-v1";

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
    epexPredictorIp: $("#epex-predictor-ip"),
    vatPercent: $("#price-vat-percent"),
    netMetering: $("#net-metering"),
    showPricesInclVat: $("#show-prices-incl-vat"),
    includeEnergyTaxInDayTotals: $("#include-energy-tax-in-day-totals"),
    dailyGridCharges: $("#daily-grid-charges"),
    includeGridCharges: $("#include-grid-charges"),
    strategy: $("#strategy-mode"),
    planStrategyChoices: $("#plan-strategy-choices"),
    planStrategy: $("#plan-strategy-value"),
    strategyConfirmDialog: $("#strategy-confirm-dialog"),
    strategyConfirmTitle: $("#strategy-confirm-title"),
    strategyConfirmIcon: $("#strategy-confirm-icon"),
    strategyConfirmName: $("#strategy-confirm-name"),
    strategyConfirmDescription: $("#strategy-confirm-description"),
    strategyConfirmOk: $("#strategy-confirm-ok"),
    strategyConfirmCancel: $("#strategy-confirm-cancel"),
    socOverviewBatteryValue: $("#soc-overview-battery-value"),
    socOverviewBatteryOpen: $("#soc-overview-battery-open"),
    socOverviewBatteryMeter: $("#soc-overview-battery-meter"),
    socOverviewBatteryFill: $("#soc-overview-battery-fill"),
    socOverviewEvValue: $("#soc-overview-ev-value"),
    socOverviewEvOpen: $("#soc-overview-ev-open"),
    socOverviewEvMeter: $("#soc-overview-ev-meter"),
    socOverviewEvFill: $("#soc-overview-ev-fill"),
    socChartDialog: $("#soc-chart-dialog"),
    socChartDialogTitle: $("#soc-chart-dialog-title"),
    socChartDialogCanvas: $("#soc-chart-dialog-canvas"),
    socChartDialogClose: $("#soc-chart-dialog-close"),
    greenExportMargin: $("#green-export-margin"),
    solverMultiThreadingEnabled: $("#solver-multithreading-enabled"),
    solverMaxThreads: $("#solver-max-threads"),
    solverTimeLimit: $("#solver-time-limit"),
    solverBenchmarkStrategy: $("#solver-benchmark-strategy"),
    solverMipGap: $("#solver-mip-gap"),
    monthlyBatteryCalibrationEnabled: $("#monthly-battery-calibration-enabled"),
    monthlyBatteryCalibrationStatus: $("#monthly-battery-calibration-status"),
    monthlyCalibrationPlanRow: $("#monthly-calibration-plan-row"),
    monthlyCalibrationPlanStatus: $("#monthly-calibration-plan-status"),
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
    gridImportCorrection: $("#grid-import-correction"),
    gridExportCorrection: $("#grid-export-correction"),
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
    evMinChargeBlock: $("#ev-min-charge-block"),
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
    evRecurringTargetsList: $("#ev-recurring-targets-list"),
    evRecurringAdd: $("#ev-recurring-add"),
    evRecurringEditor: $("#ev-recurring-editor"),
    evRecurringTime: $("#ev-recurring-time"),
    evRecurringSoc: $("#ev-recurring-soc"),
    evRecurringPreheat: $("#ev-recurring-preheat"),
    evRecurringDays: $("#ev-recurring-days"),
    evRecurringError: $("#ev-recurring-error"),
    evRecurringSave: $("#ev-recurring-save"),
    evRecurringDelete: $("#ev-recurring-delete"),
    evRecurringCancel: $("#ev-recurring-cancel"),
    evSocSensor: $("#ev-soc-sensor"),
    evManualSocPercent: $("#ev-manual-soc-percent"),
    evRangeReferenceKm: $("#ev-range-reference-km"),
    evManualSocApply: $("#ev-manual-soc-apply"),
    evManualSocStatus: $("#ev-manual-soc-status"),
    evPlugSensor: $("#ev-plug-sensor"),
    evCarLockedEntity: $("#ev-car-locked-entity"),
    evChargeSwitch: $("#ev-charge-switch"),
    evAcOutPowerL1Sensor: $("#ev-ac-out-power-l1-sensor"),
    evAcOutPowerL1Value: $("#ev-ac-out-power-l1-value"),
    evAcOutPowerL2Sensor: $("#ev-ac-out-power-l2-sensor"),
    evAcOutPowerL2Value: $("#ev-ac-out-power-l2-value"),
    evGridLostAlarmSensor: $("#ev-grid-lost-alarm-sensor"),
    evGridOutageBehavior: $("#ev-grid-outage-behavior"),
    evVolkswagenChargingStatusSensor: $("#ev-volkswagen-charging-status-sensor"),
    evVolkswagenChargingStatusValue: $("#ev-volkswagen-charging-status-value"),
    evChargingPowerDeltaThreshold: $("#ev-charging-power-delta-threshold"),
    evChargingPowerMinPhaseIncrease: $("#ev-charging-power-min-phase-increase"),
    evObservedChargingCurrent: $("#ev-observed-charging-current"),
    evClimateEntity: $("#ev-climate-entity"),
    evClimateValue: $("#ev-climate-value"),
    evPreheatLeadMinutes: $("#ev-preheat-lead-minutes"),
    evOutsideTemperatureSensor: $("#ev-outside-temperature-sensor"),
    evRangeTemperatureSensor1: $("#ev-range-temperature-sensor-1"),
    evRangeTemperatureSensor2: $("#ev-range-temperature-sensor-2"),
    evWindowHeatingEntity: $("#ev-window-heating-entity"),
    evRangeSensor: $("#ev-range-sensor"),
    evChargingPowerSensor: $("#ev-charging-power-sensor"),
    evGxPowerSensor: $("#ev-gx-power-sensor"),
    evTotalChargedSensor: $("#ev-total-charged-sensor"),
    evLastChargeSensor: $("#ev-last-charge-sensor"),
    evRangeGaugeMax: $("#ev-range-gauge-max"),
    evPicture: $("#ev-picture"),
    evSocValue: $("#ev-soc-value"),
    evPlugValue: $("#ev-plug-value"),
    evCarLockedValue: $("#ev-car-locked-value"),
    evChargeSwitchValue: $("#ev-charge-switch-value"),
    evRangeValue: $("#ev-range-value"),
    evChargingPowerValue: $("#ev-charging-power-value"),
    evTotalChargedValue: $("#ev-total-charged-value"),
    evLastChargeValue: $("#ev-last-charge-value"),
    evOutsideTemperatureValue: $("#ev-outside-temperature-value"),
    evRangeTemperatureValue1: $("#ev-range-temperature-value-1"),
    evRangeTemperatureValue2: $("#ev-range-temperature-value-2"),
    evWindowHeatingValue: $("#ev-window-heating-value"),

    // EV tab
    evNoCharging: $("#ev-no-charging"),
    evChargingSummary: $("#ev-charging-summary"),
    evChartGridCost: $("#ev-chart-grid-cost"),
    evChartGridRate: $("#ev-chart-grid-rate"),
    evTabCurrentSocRow: $("#ev-tab-current-soc-row"),
    evTabPictureRow: $("#ev-tab-picture-row"),
    evTabPicture: $("#ev-tab-picture"),
    evTabSocRow: $("#ev-tab-soc-row"),
    evTabCurrentSoc: $("#ev-tab-current-soc"),
    evTabSocFill: $("#ev-tab-soc-fill"),
    evTabSensorsCol: $("#ev-tab-sensors-col"),
    evTabPlugRow: $("#ev-tab-plug-row"),
    evTabPlugStatus: $("#ev-tab-plug-status"),
    evTabOutsideTemperatureRow: $("#ev-tab-outside-temperature-row"),
    evTabOutsideTemperature: $("#ev-tab-outside-temperature"),
    evTabRangeRow: $("#ev-tab-range-row"),
    evTabRange: $("#ev-tab-range"),
    evTabRangeFill: $("#ev-tab-range-fill"),
    evTabChargingPowerRow: $("#ev-tab-charging-power-row"),
    evTabMeterPairRow: $("#ev-tab-meter-pair-row"),
    evTabChargingPower: $("#ev-tab-charging-power"),
    evTabTotalChargedRow: $("#ev-tab-total-charged-row"),
    evTabTotalCharged: $("#ev-tab-total-charged"),
    evTabVehicleDataFreshness: $("#ev-tab-vehicle-data-freshness"),
    evTabLastChargeRow: $("#ev-tab-last-charge-row"),
    evTabLastCharge: $("#ev-tab-last-charge"),
    evTabLastChargeCheck: $("#ev-tab-last-charge-check"),
    evTabChargingRow: $("#ev-tab-charging-row"),
    evTabSwitchesCol: $("#ev-tab-switches-col"),
    evTabCharging: $("#ev-tab-charging"),
    evTabChargingValue: $("#ev-tab-charging-value"),
    evTabChargeEvent: $("#ev-tab-charge-event"),
    evTabChargingOverride: $("#ev-tab-charging-override"),
    evTabChargerRow: $("#ev-tab-charger-row"),
    evTabCharger: $("#ev-tab-charger"),
    evTabChargerValue: $("#ev-tab-charger-value"),
    evTabPreheatRow: $("#ev-tab-preheat-row"),
    evTabPreheat: $("#ev-tab-preheat"),
    evTabPreheatValue: $("#ev-tab-preheat-value"),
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
    onInput, onSave = onInput, onRun, onTableDisplayChange = onRun, onGuardSettingsChange = () => {}, onPriceDisplayChange = () => {}, updateTerminalCustomUI,
  }
) {
  const strategyDescriptions = {
    aggressive: "Trade seeks the best financial result across the configured forecast horizon. It compares all-in import and export prices, battery wear, losses, and configured costs. The model may charge from the grid or discharge the battery when this improves the forecast result. It can also export battery energy when the expected revenue justifies the wear and replacement cost. Solar and battery flows are scheduled subject to SoC, power, and device limits.",
    green: "Green follows horizon-wide cost optimization with solar used for household demand first. It charges or uses stored energy when doing so lowers forecast costs. Battery export is allowed only when revenue clears the cheapest later replacement cost. Surplus solar may be exported only when that beats storing it for later. Both export decisions include battery losses, battery wear, and the configured profit margin. Otherwise, solar surplus is curtailed.",
    winter: "Winter mode minimizes total grid-import cost across the configured horizon. It uses forecast load and prices to choose the lowest-cost charge slots that can cover later demand. Battery power limits, SoC limits, charging efficiency, and battery wear are included. Battery export and PV export are disabled. Surplus PV is curtailed if it cannot be stored.",
    self_sufficiency: "Self-Sufficiency minimizes forecast grid imports across the configured horizon regardless of price. It gives solar and stored battery energy priority for household and EV demand and respects minimum and maximum SoC and device power limits. It does not discharge the battery to export. Any surplus PV can still be exported if it cannot be used or stored.",
  };
  let pendingStrategy = null;
  let strategyTrigger = null;

  const closeStrategyDialog = () => {
    const dialog = els.strategyConfirmDialog;
    if (dialog?.open && typeof dialog.close === "function") dialog.close();
    else dialog?.removeAttribute("open");
    const trigger = strategyTrigger;
    pendingStrategy = null;
    strategyTrigger = null;
    trigger?.focus?.({ preventScroll: true });
  };

  const applyStrategy = (strategy) => {
    if (!strategy || !els.strategy || strategy === els.strategy.value) return;
    els.strategy.value = strategy;
    els.strategy.dispatchEvent(new Event("change", { bubbles: true }));
  };

  const syncStrategyLabel = (calculating = false) => {
    setPlanStrategyCalculating(els, calculating);
    updatePlanStrategyUI(els);
    const strategy = els.strategy?.value;
    updatePlanStrategyChoices(els, strategy);
    document.querySelector("#green-settings")?.classList.toggle("hidden", strategy !== "green");
    document.querySelector("#winter-settings")?.classList.toggle("hidden", strategy !== "winter");
    document.querySelector("#trade-settings")?.classList.toggle("hidden", strategy !== "aggressive");
    document.querySelector("#self-sufficiency-settings")?.classList.toggle("hidden", strategy !== "self_sufficiency");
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
  els.showPricesInclVat?.addEventListener("change", onPriceDisplayChange);

  els.strategy?.addEventListener("input", () => syncStrategyLabel(false));
  els.strategy?.addEventListener("change", () => syncStrategyLabel(false));
  els.planStrategyChoices?.addEventListener("click", (event) => {
    const choice = event.target.closest("[data-plan-strategy-choice]");
    if (!choice || !els.planStrategyChoices.contains(choice) || !els.strategy) return;
    if (choice.dataset.planStrategyChoice === els.strategy.value) return;
    const strategy = choice.dataset.planStrategyChoice;
    const name = choice.querySelector(".plan-strategy-name")?.textContent?.trim() || strategy;
    const icon = choice.querySelector(".plan-strategy-mark");
    if (!els.strategyConfirmDialog || !els.strategyConfirmIcon || !els.strategyConfirmDescription || !els.strategyConfirmName) {
      applyStrategy(strategy);
      return;
    }

    pendingStrategy = strategy;
    strategyTrigger = choice;
    els.strategyConfirmTitle && (els.strategyConfirmTitle.textContent = t("Confirm strategy change"));
    els.strategyConfirmIcon.replaceChildren(icon?.cloneNode(true) ?? document.createTextNode(""));
    els.strategyConfirmName.textContent = t(name);
    els.strategyConfirmDescription.textContent = t(strategyDescriptions[strategy] ?? "");
    if (typeof els.strategyConfirmDialog.showModal === "function") els.strategyConfirmDialog.showModal();
    else els.strategyConfirmDialog.setAttribute("open", "");
    els.strategyConfirmCancel?.focus?.({ preventScroll: true });
  });

  els.strategyConfirmOk?.addEventListener("click", () => {
    const strategy = pendingStrategy;
    closeStrategyDialog();
    applyStrategy(strategy);
  });
  els.strategyConfirmCancel?.addEventListener("click", closeStrategyDialog);
  els.strategyConfirmDialog?.addEventListener("cancel", () => {
    pendingStrategy = null;
    strategyTrigger = null;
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

export function updatePlanStrategyChoices(els, strategy) {
  if (!els.planStrategyChoices) return;
  const allowedStrategies = new Set(["aggressive", "green", "winter", "self_sufficiency"]);
  const selected = allowedStrategies.has(strategy) ? strategy : "aggressive";
  for (const choice of els.planStrategyChoices.querySelectorAll("[data-plan-strategy-choice]")) {
    choice.setAttribute("aria-pressed", String(choice.dataset.planStrategyChoice === selected));
  }
}

export function wireVrmSettingInput(els, { onRefresh }) {
  els.vrmFetchSettings?.addEventListener("click", onRefresh);
}
