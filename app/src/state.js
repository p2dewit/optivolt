import { SOLUTION_COLORS } from "./charts.js?v=20261218-header-nl-copy-v2";
import { getStoredFlowsResolution, getStoredViewRange } from "./plan-view.js";
import { parseQuickSettingSelection, writeQuickSettingSelection } from "./optimizer-quick-settings.js";
import { getUiLocale } from "./i18n.js?v=20261218-header-nl-copy-v2";

// ---------- UI <-> settings snapshot ----------
export function snapshotUI(els) {
  return {
    // scalars (SYSTEM)
    stepSize_m: num(els.step?.value),
    batteryCapacity_Wh: num(els.cap?.value),
    minSoc_percent: num(els.minsoc?.value),
    maxSoc_percent: num(els.maxsoc?.value),
    maxChargePower_W: num(els.pchg?.value),
    maxDischargePower_W: num(els.pdis?.value),
    maxGridImport_W: num(els.gimp?.value),
    maxGridExport_W: num(els.gexp?.value),
    gridImportCorrectionFactor: num(els.gridImportCorrection?.value),
    gridExportCorrectionFactor: num(els.gridExportCorrection?.value),
    chargeEfficiency_percent: num(els.etaC?.value),
    dischargeEfficiency_percent: num(els.etaD?.value),
    batteryCost_cent_per_kWh: num(els.bwear?.value),
    idleDrain_W: num(els.idleDrain?.value),
    blockFeedInOnNegativePrices: !!els.blockFeedInOnNegativePrices?.checked,

    // ALGORITHM
    terminalSocValuation: els.terminal?.value || "zero",
    terminalSocCustomPrice_cents_per_kWh: num(els.terminalCustom?.value),
    optimizerQuickSettings: parseQuickSettingSelection(els.optimizerQuickSettingsSelection?.value),
    monthlyBatteryCalibrationEnabled: !!els.monthlyBatteryCalibrationEnabled?.checked,

    // DATA
    dataSources: {
      prices: els.sourcePrices?.value || "vrm",
      load: els.sourceLoad?.value || "vrm",
      pv: els.sourcePv?.value || "vrm",
      soc: els.sourceSoc?.value || "mqtt",
    },

    extendedHorizonDays: num(els.extendedHorizonDays?.value),
    priceForecastUrl: els.priceForecastUrl?.value ?? '',
    energyTax_eur_per_kWh: num(els.energyTax?.value),
    buyCost_eur_per_kWh: num(els.buyCost?.value),
    sellCost_eur_per_kWh: num(els.sellCost?.value),
    vat_percent: num(els.vatPercent?.value),
    epexPredictorIp: els.epexPredictorIp?.value?.trim() ?? '',
    netMetering: !!els.netMetering?.checked,
    showPricesInclVat: !!els.showPricesInclVat?.checked,
    includeEnergyTaxInDayTotals: !!els.includeEnergyTaxInDayTotals?.checked,
    dailyGridCharges_eur_per_day: num(els.dailyGridCharges?.value),
    includeGridCharges: !!els.includeGridCharges?.checked,
    strategy: els.strategy?.value || "aggressive",
    liveBlockGuardMode: els.liveBlockGuardMode?.value || "off",
    pushToVictronEnabled: !!els.pushToVictron?.checked,
    updateDataBeforeRun: !!els.updateDataBeforeRun?.checked,
    greenExportMargin_percent: num(els.greenExportMargin?.value),
    solverMultiThreadingEnabled: !!els.solverMultiThreadingEnabled?.checked,
    solverMaxThreads: num(els.solverMaxThreads?.value),
    solverTimeLimit_s: num(els.solverTimeLimit?.value),
    solverBenchmarkStrategy: els.solverBenchmarkStrategy?.value || "green",
    solverMipGapPercentByStrategy: {
      aggressive: num(els.solverMipGap?.dataset.mipGapAggressive ?? (els.solverBenchmarkStrategy?.value === "aggressive" ? els.solverMipGap?.value : undefined) ?? 2),
      green: num(els.solverMipGap?.dataset.mipGapGreen ?? (els.solverBenchmarkStrategy?.value === "green" ? els.solverMipGap?.value : undefined) ?? 2),
      winter: num(els.solverMipGap?.dataset.mipGapWinter ?? (els.solverBenchmarkStrategy?.value === "winter" ? els.solverMipGap?.value : undefined) ?? 2),
      self_sufficiency: num(els.solverMipGap?.dataset.mipGapSelfSufficiency ?? (els.solverBenchmarkStrategy?.value === "self_sufficiency" ? els.solverMipGap?.value : undefined) ?? 2),
    },

    // ALGORITHM
    rebalanceEnabled: !!els.rebalanceEnabled?.checked,
    rebalanceHoldHours: num(els.rebalanceHoldHours?.value),

    // HOME ASSISTANT
    haUrl: els.haUrl?.value ?? '',
    haToken: els.haToken?.value ?? '',

    // EV CHARGING
    evEnabled: !!els.evEnabled?.checked,
    evMinChargeCurrent_A: num(els.evMinChargeCurrent?.value),
    evMaxChargeCurrent_A: num(els.evMaxChargeCurrent?.value),
    evMinChargeBlock_minutes: num(els.evMinChargeBlock?.value),
    evBatteryCapacity_kWh: num(els.evBatteryCapacity?.value),
    evChargeEfficiency_percent: num(els.evChargeEfficiency?.value),
    evMaxSoc_percent: num(els.evMaxSoc?.value),
    evSocValue_cents_per_kWh: num(els.evSocValuation?.value),
    evTripSocBuffer_percent: num(els.evTripSocBuffer?.value),
    evSocSensor: els.evSocSensor?.value ?? '',
    evPlugSensor: els.evPlugSensor?.value ?? '',
    evCarLockedEntity: els.evCarLockedEntity?.value ?? '',
    evChargeSwitch: els.evChargeSwitch?.value ?? '',
    evAcOutPowerL1Sensor: els.evAcOutPowerL1Sensor?.value ?? '',
    evAcOutPowerL2Sensor: els.evAcOutPowerL2Sensor?.value ?? '',
    evGridLostAlarmSensor: els.evGridLostAlarmSensor?.value ?? '',
    evGridOutageBehavior: els.evGridOutageBehavior?.value || 'stop',
    evVolkswagenChargingStatusSensor: els.evVolkswagenChargingStatusSensor?.value ?? '',
    evChargingPowerDeltaThreshold_W: num(els.evChargingPowerDeltaThreshold?.value),
    evChargingPowerMinPhaseIncrease_percent: num(els.evChargingPowerMinPhaseIncrease?.value),
    evObservedChargingCurrent_A: num(els.evObservedChargingCurrent?.value),
    evClimateEntity: els.evClimateEntity?.value?.trim() ?? '',
    evPreheatLeadMinutes: num(els.evPreheatLeadMinutes?.value),
    evOutsideTemperatureSensor: els.evOutsideTemperatureSensor?.value ?? '',
    evRangeTemperatureSensor1: els.evRangeTemperatureSensor1?.value ?? '',
    evRangeTemperatureSensor2: els.evRangeTemperatureSensor2?.value ?? '',
    evWindowHeatingEntity: els.evWindowHeatingEntity?.value ?? '',
    evRangeSensor: els.evRangeSensor?.value ?? '',
    evChargingPowerSensor: els.evChargingPowerSensor?.value ?? '',
    evGxPowerSensor: els.evGxPowerSensor?.value ?? '',
    evTotalChargedSensor: els.evTotalChargedSensor?.value ?? '',
    evLastChargeSensor: els.evLastChargeSensor?.value ?? '',
    evRangeGaugeMax_km: num(els.evRangeGaugeMax?.value),
    evPicture: els.evPicture?.value ?? '',

    // UI-only
    tableShowKwh: !!els.tableKwh?.checked,
    tableShowDess: !!els.tableDess?.checked,
    chartViewRange: getStoredViewRange(),
    chartFlowsResolution: getStoredFlowsResolution() ?? "auto",
    chartShowNetRevenue: els.showNetRevenue?.getAttribute("aria-pressed") === "true",
  };
}

export function hydrateUI(els, obj = {}) {
  // SYSTEM
  setIfDef(els.step, obj.stepSize_m);
  setIfDef(els.cap, obj.batteryCapacity_Wh);
  setIfDef(els.minsoc, obj.minSoc_percent);
  setIfDef(els.maxsoc, obj.maxSoc_percent);
  setIfDef(els.pchg, obj.maxChargePower_W);
  setIfDef(els.pdis, obj.maxDischargePower_W);
  setIfDef(els.gimp, obj.maxGridImport_W);
  setIfDef(els.gexp, obj.maxGridExport_W);
  setIfDef(els.gridImportCorrection, obj.gridImportCorrectionFactor);
  setIfDef(els.gridExportCorrection, obj.gridExportCorrectionFactor);
  setIfDef(els.etaC, obj.chargeEfficiency_percent);
  setIfDef(els.etaD, obj.dischargeEfficiency_percent);
  setIfDef(els.bwear, obj.batteryCost_cent_per_kWh);
  setIfDef(els.idleDrain, obj.idleDrain_W);
  if (els.blockFeedInOnNegativePrices && obj.blockFeedInOnNegativePrices != null) {
    els.blockFeedInOnNegativePrices.checked = !!obj.blockFeedInOnNegativePrices;
  }

  // DATA (display-only metadata)
  updatePlanMeta(els, obj.initialSoc_percent, obj.tsStart);

  // ALGORITHM
  if (els.terminal && obj.terminalSocValuation != null) {
    els.terminal.value = String(obj.terminalSocValuation);
  }
  setIfDef(els.terminalCustom, obj.terminalSocCustomPrice_cents_per_kWh);
  if (obj.optimizerQuickSettings !== undefined) {
    writeQuickSettingSelection(els.optimizerQuickSettingsSelection, obj.optimizerQuickSettings);
  }
  if (els.monthlyBatteryCalibrationEnabled && obj.monthlyBatteryCalibrationEnabled != null) {
    els.monthlyBatteryCalibrationEnabled.checked = !!obj.monthlyBatteryCalibrationEnabled;
  }

  // DATA
  if (els.sourcePrices && obj.dataSources?.prices) els.sourcePrices.value = obj.dataSources.prices;
  if (els.sourceLoad && obj.dataSources?.load) els.sourceLoad.value = obj.dataSources.load;
  if (els.sourcePv && obj.dataSources?.pv) els.sourcePv.value = obj.dataSources.pv;
  if (els.sourceSoc && obj.dataSources?.soc) els.sourceSoc.value = obj.dataSources.soc;

  // Algorithm
  if (els.rebalanceEnabled && obj.rebalanceEnabled != null) {
    els.rebalanceEnabled.checked = !!obj.rebalanceEnabled;
  }
  setIfDef(els.rebalanceHoldHours, obj.rebalanceHoldHours);

  // Data / extended horizon
  setIfDef(els.extendedHorizonDays, obj.extendedHorizonDays);
  setIfDef(els.priceForecastUrl, obj.priceForecastUrl);
  setFixedIfDef(els.energyTax, obj.energyTax_eur_per_kWh, 5);
  setFixedIfDef(els.buyCost, obj.buyCost_eur_per_kWh, 5);
  setFixedIfDef(els.sellCost, obj.sellCost_eur_per_kWh, 5);
  setFixedIfDef(els.vatPercent, obj.vat_percent, 2);
  setIfDef(els.epexPredictorIp, obj.epexPredictorIp);
  if (els.netMetering && obj.netMetering != null) els.netMetering.checked = !!obj.netMetering;
  if (els.showPricesInclVat) els.showPricesInclVat.checked = obj.showPricesInclVat !== false;
  if (els.includeEnergyTaxInDayTotals) els.includeEnergyTaxInDayTotals.checked = obj.includeEnergyTaxInDayTotals === true;
  setFixedIfDef(els.dailyGridCharges, obj.dailyGridCharges_eur_per_day, 4);
  if (els.includeGridCharges) els.includeGridCharges.checked = obj.includeGridCharges !== false;
  if (els.strategy && obj.strategy != null) els.strategy.value = String(obj.strategy);
  if (els.liveBlockGuardMode && obj.liveBlockGuardMode != null) els.liveBlockGuardMode.value = String(obj.liveBlockGuardMode);
  if (els.pushToVictron && obj.pushToVictronEnabled != null) els.pushToVictron.checked = !!obj.pushToVictronEnabled;
  if (els.updateDataBeforeRun && obj.updateDataBeforeRun != null) els.updateDataBeforeRun.checked = !!obj.updateDataBeforeRun;
  setIfDef(els.greenExportMargin, obj.greenExportMargin_percent);
  if (els.solverMultiThreadingEnabled && obj.solverMultiThreadingEnabled != null) {
    els.solverMultiThreadingEnabled.checked = !!obj.solverMultiThreadingEnabled;
  }
  setIfDef(els.solverMaxThreads, obj.solverMaxThreads);
  setIfDef(els.solverTimeLimit, obj.solverTimeLimit_s);
  if (els.solverBenchmarkStrategy && obj.solverBenchmarkStrategy != null) {
    els.solverBenchmarkStrategy.value = String(obj.solverBenchmarkStrategy);
  }
  if (els.solverMipGap) {
    const gaps = obj.solverMipGapPercentByStrategy || {};
    els.solverMipGap.dataset.mipGapAggressive = String(gaps.aggressive ?? 2);
    els.solverMipGap.dataset.mipGapGreen = String(gaps.green ?? 2);
    els.solverMipGap.dataset.mipGapWinter = String(gaps.winter ?? 2);
    els.solverMipGap.dataset.mipGapSelfSufficiency = String(gaps.self_sufficiency ?? 2);
    const strategy = els.solverBenchmarkStrategy?.value || "green";
    const key = `mipGap${strategy[0].toUpperCase()}${strategy.slice(1)}`;
    const value = Number(els.solverMipGap.dataset[key] || 2);
    els.solverMipGap.value = Number.isFinite(value) ? value.toFixed(2) : "2.00";
  }
  if (els.solverMaxThreads && Number.isInteger(obj.solverCpuLimit) && obj.solverCpuLimit > 0) {
    els.solverMaxThreads.max = String(obj.solverCpuLimit);
  }
  if (els.solverMaxThreads) els.solverMaxThreads.disabled = !els.solverMultiThreadingEnabled?.checked;

  // HOME ASSISTANT
  setIfDef(els.haUrl, obj.haUrl);
  setIfDef(els.haToken, obj.haToken);
  if (els.haSettingsGroup) {
    els.haSettingsGroup.hidden = !!obj.isAddon;
  }

  // EV CHARGING
  if (els.evEnabled && obj.evEnabled != null) {
    els.evEnabled.checked = !!obj.evEnabled;
  }
  setIfDef(els.evMinChargeCurrent, obj.evMinChargeCurrent_A);
  setIfDef(els.evMaxChargeCurrent, obj.evMaxChargeCurrent_A);
  setIfDef(els.evMinChargeBlock, obj.evMinChargeBlock_minutes ?? 0);
  setIfDef(els.evBatteryCapacity, obj.evBatteryCapacity_kWh);
  setIfDef(els.evChargeEfficiency, obj.evChargeEfficiency_percent);
  setIfDef(els.evMaxSoc, obj.evMaxSoc_percent);
  setIfDef(els.evSocValuation, obj.evSocValue_cents_per_kWh);
  setIfDef(els.evTripSocBuffer, obj.evTripSocBuffer_percent);
  setIfDef(els.evSocSensor, obj.evSocSensor);
  setIfDef(els.evPlugSensor, obj.evPlugSensor);
  setIfDef(els.evCarLockedEntity, obj.evCarLockedEntity);
  setIfDef(els.evChargeSwitch, obj.evChargeSwitch);
  setIfDef(els.evAcOutPowerL1Sensor, obj.evAcOutPowerL1Sensor);
  setIfDef(els.evAcOutPowerL2Sensor, obj.evAcOutPowerL2Sensor);
  setIfDef(els.evGridLostAlarmSensor, obj.evGridLostAlarmSensor);
  setIfDef(els.evGridOutageBehavior, obj.evGridOutageBehavior ?? 'stop');
  setIfDef(els.evVolkswagenChargingStatusSensor, obj.evVolkswagenChargingStatusSensor);
  setIfDef(els.evChargingPowerDeltaThreshold, obj.evChargingPowerDeltaThreshold_W);
  setIfDef(els.evChargingPowerMinPhaseIncrease, obj.evChargingPowerMinPhaseIncrease_percent);
  setIfDef(els.evObservedChargingCurrent, obj.evObservedChargingCurrent_A);
  setIfDef(els.evClimateEntity, obj.evClimateEntity);
  setIfDef(els.evPreheatLeadMinutes, obj.evPreheatLeadMinutes);
  setIfDef(els.evOutsideTemperatureSensor, obj.evOutsideTemperatureSensor);
  setIfDef(els.evRangeTemperatureSensor1, obj.evRangeTemperatureSensor1);
  setIfDef(els.evRangeTemperatureSensor2, obj.evRangeTemperatureSensor2);
  setIfDef(els.evWindowHeatingEntity, obj.evWindowHeatingEntity);
  setIfDef(els.evRangeSensor, obj.evRangeSensor);
  setIfDef(els.evChargingPowerSensor, obj.evChargingPowerSensor);
  setIfDef(els.evGxPowerSensor, obj.evGxPowerSensor);
  setIfDef(els.evTotalChargedSensor, obj.evTotalChargedSensor);
  setIfDef(els.evLastChargeSensor, obj.evLastChargeSensor);
  setIfDef(els.evRangeGaugeMax, obj.evRangeGaugeMax_km);
  setIfDef(els.evPicture, obj.evPicture);

  // UI-only
  if (els.tableDess && obj.tableShowDess != null) els.tableDess.checked = !!obj.tableShowDess;
  if (els.tableKwh && obj.tableShowKwh != null) {
    els.tableKwh.checked = !!obj.tableShowKwh;
  }

  updateTerminalCustomUI(els);
  updateRebalanceNudgeUI(els, obj.rebalanceNudge);
}

// Plan metadata helper
const WEEKDAY_FMT = () => new Intl.DateTimeFormat(getUiLocale(), { weekday: "short" });

export function fmtPlanStamp(ts, { withWeekday = false } = {}) {
  if (!ts) return "—";
  const date = new Date(ts);
  if (isNaN(date.getTime())) return String(ts);
  const d = String(date.getDate()).padStart(2, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const H = String(date.getHours()).padStart(2, "0");
  const M = String(date.getMinutes()).padStart(2, "0");
  const stamp = `${d}/${m} ${H}:${M}`;
  return withWeekday ? `${WEEKDAY_FMT().format(date)} ${stamp}` : stamp;
}

/**
 * Plan start and end. The end is the *last planned slot's* start (e.g. 23:45),
 * not the exclusive boundary after it (00:00), which reads ambiguously — it is
 * not obvious whether the following day is included.
 *
 * Only the end carries a weekday: it can be days out, where "20/08" alone says
 * little, while the start is always the current slot.
 */
export function updatePlanMeta(els, tsStart, tsEnd) {
  if (els.planTsStart) els.planTsStart.textContent = fmtPlanStamp(tsStart);
  if (els.planTsEnd) els.planTsEnd.textContent = fmtPlanStamp(tsEnd, { withWeekday: true });
}

// Summary helper
export function updatePlanStrategyUI(els, strategy = els.strategy?.value) {
  if (!els.planStrategy) return;
  const isGreen = strategy === "green";
  const isWinter = strategy === "winter";
  const isSelfSufficiency = strategy === "self_sufficiency";
  const isCalculating = els.planStrategy.dataset.calculating === "true";
  const label = isSelfSufficiency ? "Self-Sufficiency" : isWinter ? "Winter mode" : isGreen ? "Green" : "Trade";
  els.planStrategy.textContent = isCalculating ? `${label} calculating…` : "";
  els.planStrategy.hidden = !isCalculating;
  els.planStrategy.classList.toggle("financial-positive", isGreen);
  els.planStrategy.classList.toggle("financial-negative", !isGreen && !isWinter && !isSelfSufficiency);
  els.planStrategy.setAttribute("aria-busy", String(isCalculating));
}

export function setPlanStrategyCalculating(els, calculating) {
  if (!els.planStrategy) return;
  els.planStrategy.dataset.calculating = String(Boolean(calculating));
  updatePlanStrategyUI(els);
}

export function updatePlanCostsUI(els, rows, strategy) {
  updatePlanStrategyUI(els, strategy);
  if (!Array.isArray(rows) || rows.length === 0) {
    setFinancialValue(els.importCost, null);
    setFinancialValue(els.exportRevenue, null);
    setFinancialValue(els.batteryWearCost, null);
    setFinancialValue(els.netRevenue, null);
    return;
  }

  let importCost = 0;
  let exportRevenue = 0;
  let batteryWearCost = 0;
  for (const row of rows) {
    importCost += toFinite(row.importCost_cents) ?? 0;
    exportRevenue += toFinite(row.exportCost_cents) ?? 0;
    batteryWearCost += toFinite(row.batteryWearCost_cents) ?? 0;
  }

  setFinancialValue(els.netRevenue, exportRevenue - importCost - batteryWearCost);
  setNeutralFinancialValue(els.importCost, importCost);
  setFinancialValue(els.exportRevenue, exportRevenue);
  setNeutralFinancialValue(els.batteryWearCost, batteryWearCost);
}

export function updateSummaryUI(els, summary) {
  if (!summary) {
    setText(els.sumLoad, "—");
    setText(els.sumPv, "—");
    setText(els.sumLoadGrid, "—");
    setText(els.sumLoadBatt, "—");
    setText(els.sumLoadPv, "—");
    setText(els.avgImport, "—");
    setFinancialValue(els.importCost, null);
    setFinancialValue(els.exportRevenue, null);
    setFinancialValue(els.batteryWearCost, null);
    setFinancialValue(els.netRevenue, null);
    setText(els.gridBatteryTp, "—");
    setText(els.gridChargeTp, "—");
    setText(els.batteryExportTp, "—");
    updateRebalanceStatus(els, null);
    updateEvSummary(els, null);

    // reset mini bars
    const loadSplitBar = document.getElementById("load-split-bar");
    if (loadSplitBar) loadSplitBar.innerHTML = "";
    return;
  }

  const {
    loadTotal_kWh,
    pvTotal_kWh,
    loadFromGrid_kWh,
    loadFromBattery_kWh,
    loadFromPv_kWh,
    avgImportPrice_cents_per_kWh,
    gridBatteryTippingPoint_cents_per_kWh,
    gridChargeTippingPoint_cents_per_kWh,
    batteryExportTippingPoint_cents_per_kWh,
    pvExportTippingPoint_cents_per_kWh,
  } = summary;

  setText(els.sumLoad, formatKWh(loadTotal_kWh));
  setText(els.sumPv, formatKWh(pvTotal_kWh));
  setText(els.sumLoadGrid, formatKWh(loadFromGrid_kWh));
  setText(els.sumLoadBatt, formatKWh(loadFromBattery_kWh));
  setText(els.sumLoadPv, formatKWh(loadFromPv_kWh));
  setText(els.avgImport, formatCentsPerKWh(avgImportPrice_cents_per_kWh));
  setText(els.gridBatteryTp, formatTippingPoint(gridBatteryTippingPoint_cents_per_kWh, "↓"));
  setText(els.gridChargeTp, formatTippingPoint(gridChargeTippingPoint_cents_per_kWh, "↓"));
  // Show battery export tp if present, otherwise fall back to PV export tp
  const exportTp = batteryExportTippingPoint_cents_per_kWh ?? pvExportTippingPoint_cents_per_kWh;
  setText(els.batteryExportTp, formatTippingPoint(exportTp, "↑"));


  // --- Load Split Bar ---
  const loadTotal =
    (Number(loadFromGrid_kWh) || 0) +
    (Number(loadFromBattery_kWh) || 0) +
    (Number(loadFromPv_kWh) || 0);

  updateStackedBarContainer(
    document.getElementById("load-split-bar"),
    loadTotal,
    [
      { value: loadFromGrid_kWh, color: SOLUTION_COLORS.g2l, title: `Grid: ${formatKWh(loadFromGrid_kWh)}` },
      { value: loadFromBattery_kWh, color: SOLUTION_COLORS.b2l, title: `Battery: ${formatKWh(loadFromBattery_kWh)}` },
      { value: loadFromPv_kWh, color: SOLUTION_COLORS.pv2l, title: `PV: ${formatKWh(loadFromPv_kWh)}` },
    ]
  );

  updateRebalanceStatus(els, summary.rebalanceStatus);
  updateEvSummary(els, summary);

  // --- Energy Flow Bar ---
  const g2b = Number(summary.gridToBattery_kWh) || 0;
  const g2l = Number(loadFromGrid_kWh) || 0;
  const b2l = Number(loadFromBattery_kWh) || 0;
  const b2g = Number(summary.batteryToGrid_kWh) || 0;

  const flowTotal = g2b + g2l + b2l + b2g;

  updateStackedBarContainer(
    document.getElementById("flow-split-bar"),
    flowTotal,
    [
      { value: g2b, color: SOLUTION_COLORS.g2b, title: `Grid to Battery: ${formatKWh(g2b)}` },
      { value: g2l, color: SOLUTION_COLORS.g2l, title: `Grid to Load: ${formatKWh(g2l)}` },
      { value: b2l, color: SOLUTION_COLORS.b2l, title: `Battery to Load: ${formatKWh(b2l)}` },
      { value: b2g, color: SOLUTION_COLORS.b2g, title: `Battery to Grid: ${formatKWh(b2g)}` },
    ]
  );
}

function updateEvSummary(els, summary) {
  if (!els.evSummaryBlock) return;

  const total = Number(summary?.evChargeTotal_kWh) || 0;
  if (total <= 0) {
    els.evSummaryBlock.classList.add("hidden");
    setText(els.sumEvGrid, "—");
    setText(els.sumEvPv, "—");
    setText(els.sumEvBatt, "—");
    setText(els.sumEvTotal, "—");
    return;
  }

  els.evSummaryBlock.classList.remove("hidden");
  const fromGrid = Number(summary.evChargeFromGrid_kWh) || 0;
  const fromPv   = Number(summary.evChargeFromPv_kWh) || 0;
  const fromBatt = Number(summary.evChargeFromBattery_kWh) || 0;

  setText(els.sumEvGrid, formatKWh(fromGrid));
  setText(els.sumEvPv, formatKWh(fromPv));
  setText(els.sumEvBatt, formatKWh(fromBatt));
  setText(els.sumEvTotal, formatKWh(total));

  updateStackedBarContainer(
    document.getElementById("ev-split-bar"),
    total,
    [
      { value: fromGrid, color: SOLUTION_COLORS.g2ev,  title: `Grid: ${formatKWh(fromGrid)}` },
      { value: fromBatt, color: SOLUTION_COLORS.b2ev,  title: `Battery: ${formatKWh(fromBatt)}` },
      { value: fromPv,   color: SOLUTION_COLORS.pv2ev, title: `PV: ${formatKWh(fromPv)}` },
    ]
  );
}

function updateRebalanceStatus(els, status) {
  if (!els.rebalanceStatus || !els.rebalanceStatusRow) return;
  if (!status || status === 'disabled') {
    els.rebalanceStatusRow.classList.add('hidden');
    return;
  }
  els.rebalanceStatusRow.classList.remove('hidden');
  if (status === 'active') {
    els.rebalanceStatus.textContent = 'Active';
    els.rebalanceStatus.className = 'text-sm font-medium text-emerald-600 dark:text-emerald-400';
  } else {
    els.rebalanceStatus.textContent = 'Scheduled';
    els.rebalanceStatus.className = 'text-sm font-medium text-sky-600 dark:text-sky-400';
  }
}

export function updateRebalanceNudgeUI(els, nudge) {
  const lastFullText = formatLastFullSoc(nudge?.lastFullSocAt);
  const title = `Schedule battery rebalancing. Last 100% SoC: ${lastFullText}.`;
  if (els.rebalanceToggleLabel) els.rebalanceToggleLabel.title = title;

  if (!els.rebalanceNudge) return;

  const recommended = !!nudge?.rebalanceRecommended;
  const alreadyEnabled = !!els.rebalanceEnabled?.checked;
  const automaticCalibration = !!els.monthlyBatteryCalibrationEnabled?.checked;
  const shouldShow = recommended && !alreadyEnabled && !automaticCalibration;
  els.rebalanceNudge.classList.toggle("hidden", !shouldShow);

  if (shouldShow) {
    const days = nudge.daysSinceLastFullSoc;
    const threshold = nudge.thresholdDays;
    els.rebalanceNudge.textContent = days == null
      ? `Battery has not reached 100% in over ${threshold} days. Consider scheduling battery rebalancing.`
      : `Battery last reached 100% ${days} days ago. Consider scheduling battery rebalancing.`;
  }
}

export function updateMonthlyBatteryCalibrationUI(els, calibration) {
  const status = els.monthlyBatteryCalibrationStatus;
  const planRow = els.monthlyCalibrationPlanRow;
  const planStatus = els.monthlyCalibrationPlanStatus;
  const enabled = !!els.monthlyBatteryCalibrationEnabled?.checked && calibration?.enabled !== false;
  if (status) status.hidden = !enabled;
  if (planRow) planRow.classList.toggle('hidden', !enabled);
  if (!enabled) return;

  const formatDateTime = (timestamp) => {
    if (timestamp == null) return null;
    if (!Number.isFinite(Number(timestamp))) return null;
    return new Intl.DateTimeFormat(getUiLocale(), {
      weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    }).format(new Date(Number(timestamp)));
  };
  const scheduledAt = formatDateTime(calibration?.scheduledAtMs);
  const searchAt = formatDateTime(calibration?.searchAtMs);
  const searchDate = calibration?.searchAtMs == null || !Number.isFinite(Number(calibration.searchAtMs))
    ? null
    : new Intl.DateTimeFormat(getUiLocale(), { weekday: 'short', day: 'numeric', month: 'short' })
      .format(new Date(Number(calibration.searchAtMs)));
  const deadline = formatDateTime(calibration?.deadlineMs);
  let message;
  let planMessage;

  switch (calibration?.state) {
    case 'scheduled':
      message = scheduledAt
        ? `Automatic calibration scheduled for ${scheduledAt}${deadline ? ` (complete by ${deadline})` : ''}.`
        : `Searching for the lowest-cost full-charge window${deadline ? `; complete by ${deadline}` : ''}.`;
      planMessage = scheduledAt
        ? `Scheduled for ${scheduledAt}${deadline ? ` (complete by ${deadline})` : ''}.`
        : `Searching for the lowest-cost charge${deadline ? `; complete by ${deadline}` : ''}.`;
      break;
    case 'active':
      message = 'Automatic calibration is active: the battery has reached 100% and is in its configured hold period.';
      planMessage = 'Active: battery is at 100% and in its configured hold period.';
      break;
    case 'searching':
      message = `Searching the plan for the lowest-cost 100% charge${deadline ? `; complete by ${deadline}` : ''}.`;
      planMessage = `Searching for the lowest-cost charge${deadline ? `; complete by ${deadline}` : ''}.`;
      break;
    default:
      message = searchAt && Number(calibration?.searchAtMs) > Date.now()
        ? `Automatic calibration is enabled. The next search starts ${searchAt}${deadline ? `; target completion ${deadline}` : ''}.`
        : calibration?.searchAtMs != null
          ? 'Automatic calibration is due and will start after the current manual battery hold.'
          : 'Automatic calibration is enabled and will schedule the first full charge from the current forecast.';
      planMessage = searchAt && Number(calibration?.searchAtMs) > Date.now()
        ? `Search starts ${searchDate}${deadline ? `; target completion ${deadline}` : ''}.`
        : calibration?.searchAtMs != null
          ? 'Due; waiting for the current manual battery hold to finish.'
          : 'Enabled; first full charge will be scheduled from the current forecast.';
  }
  if (status) status.textContent = message;
  if (planStatus) planStatus.textContent = planMessage;
}

export function updateTerminalCustomUI(els) {
  const isCustom = els.terminal?.value === "custom";
  if (els.terminalCustom) els.terminalCustom.disabled = !isCustom;
}


// ---------- Helpers ----------

// Helper to update specific bar elements (legacy support for Load Split if we want, or unified)
export function updateStackedBarContainer(container, total, segments) {
  if (!container) return;
  container.innerHTML = ""; // Clear for simplicity (or diff if performance needed, but this is infrequent)

  if (total <= 0) return;

  segments.forEach(seg => {
    const pct = (seg.value / total) * 100;
    if (pct <= 0) return; // skip empty

    const el = document.createElement("div");
    el.style.height = "100%";
    el.style.width = `${pct}%`;
    el.style.backgroundColor = seg.color;
    if (seg.title) el.title = seg.title;
    container.appendChild(el);
  });
}


// small utils
function setIfDef(el, v) {
  if (!el) return;
  if (v === 0) {
    if ("value" in el) el.value = "0";
    else el.textContent = "0";
    return;
  }
  if (v == null || (typeof v === "string" && v.length === 0)) return;
  const s = String(v);
  if ("value" in el) el.value = s;
  else el.textContent = s;
}

function setFixedIfDef(el, value, digits) {
  if (el && value != null) el.value = Number(value).toFixed(digits);
}

function num(val) {
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function setText(el, txt) {
  if (!el) return;
  if (el.textContent === txt) return;

  // Clear any in-flight fade
  if (el._fadeTimer) clearTimeout(el._fadeTimer);

  el.style.transition = 'opacity 0.15s ease';
  el.classList.add('value-updating');
  el._fadeTimer = setTimeout(() => {
    if (el.isConnected) {
      el.textContent = txt;
      el.classList.remove('value-updating');
    }
    el._fadeTimer = null;
  }, 150);
}

function formatLastFullSoc(value) {
  if (!value) return "not recorded yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "not recorded yet";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatKWh(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) < 0.005) return "0.00 kWh";
  return `${n.toFixed(2)} kWh`;
}

function toFinite(v) {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function formatCentsPerKWh(v) {
  const n = toFinite(v);
  return n === null ? "—" : `${n.toFixed(2)} c€/kWh`;
}

function formatCostEuro(v) {
  const n = toFinite(v);
  return n === null ? "—" : new Intl.NumberFormat(getUiLocale(), { style: "currency", currency: "EUR" }).format(n / 100);
}

function setFinancialValue(element, cents) {
  if (!element) return;
  const value = toFinite(cents);
  element.textContent = value === null ? "—" : formatCostEuro(value);
  element.classList.toggle("financial-positive", value > 0);
  element.classList.toggle("financial-negative", value < 0);
}

function setNeutralFinancialValue(element, cents) {
  if (!element) return;
  const value = toFinite(cents);
  element.textContent = value === null ? "—" : formatCostEuro(value);
  element.classList.remove("financial-positive", "financial-negative");
}

function formatTippingPoint(v, symbol) {
  const n = toFinite(v);
  return n === null ? "—" : `${symbol} ${n.toFixed(2)} c€`;
}
