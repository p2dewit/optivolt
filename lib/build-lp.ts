import type { SolverConfig, TerminalSocValuation } from './types.ts';
import { lpVar } from './lp-vars.ts';

export function buildLP({
  // time series data of length T
  load_W, // expected house load in W
  pv_W, // expected PV production in W
  importPrice, // import price in c€/kWh
  exportPrice, // export price in c€/kWh

  // strategy controls; export floors are all-in c€/kWh
  strategy = 'aggressive',
  greenBatteryExportPriceFloors_cents_per_kWh = [],
  greenPvExportPriceFloors_cents_per_kWh = [],

  // static parameters
  stepSize_m = 15,
  batteryCapacity_Wh = 204800,
  minSoc_percent = 20,
  maxSoc_percent = 100,
  maxChargePower_W = 3600,
  chargePowerSocCurve_dcW = [],
  maxDischargePower_W = 4000,
  maxGridImport_W = 2500,
  maxGridExport_W = 5000,
  chargeEfficiency_percent = 95,
  dischargeEfficiency_percent = 95,
  batteryCost_cent_per_kWh = 2,
  idleDrain_W = 40,

  // terminal SOC valuation:
  // - "zero": no valuation
  // - "min" | "avg" | "max": derived from importPrice array
  // - "custom": use terminalSocCustomPrice_cents_per_kWh
  terminalSocValuation = "zero",
  terminalSocCustomPrice_cents_per_kWh = 0,

  // EV SoC valuation: value of energy left in the EV battery in c€/kWh (0 = disabled)
  evSocValue_cents_per_kWh = 0,

  // variable parameters
  initialSoc_percent = 20,

  // rebalancing (MILP)
  rebalance,
  ev,
}: SolverConfig): string {
  const T = load_W.length;
  if (pv_W.length !== T || importPrice.length !== T || exportPrice.length !== T) {
    throw new Error("Arrays must have same length");
  }

  // Tiebreak hierarchy (at near-zero prices, zero batteryCost):
  //   pv→load (0) < pv→ev (2e-6) < pv→battery (3e-6) < pv→grid (4e-6)
  //   grid→ev tiebreak (1e-6) < pv→ev (2e-6): PV is strictly preferred for EV at real prices.
  //   At zero prices grid→ev (1e-6) < pv→ev (2e-6), but PV still prefers load because
  //   routing PV to EV only saves 1e-6 net (grid_to_ev tiebreak - pv_to_ev tiebreak = -1e-6).
  const TIEBREAK = {
    avoidExport: 4e-6,           // prefer pv used locally over pv→grid
    pvToLoad: 3e-6,              // prefer pv→load over pv→battery; must exceed pv→ev (2e-6) so pv→battery > pv→ev when batteryCost=0
    preferPvForEv: 1e-6,         // extra cost on grid→ev and pv→ev; ensures pv→battery+grid→ev (4e-6) > pv→ev (2e-6)
    pvLoadOverEv: 1e-6,          // extra cost on pv→ev beyond preferPvForEv; prefer pv→load over pv→ev
    evOnPerSlot: 1e-6,           // escalating per-slot penalty on ev_on_t: breaks symmetry between equivalent charging schedules
    rebalanceStartPerSlot: 1e-6, // escalating per-window penalty on start_balance_k: breaks symmetry between equivalent rebalance windows
  }
  const softMinSocPenalty_cents_per_Wh = 0.05;
  const pvCurtail = lpVar.pvCurtail.name;
  const greenBatteryExportPriceFloor = (slot: number) => greenBatteryExportPriceFloors_cents_per_kWh[slot] ?? Number.POSITIVE_INFINITY;
  const greenPvExportPriceFloor = (slot: number) => greenPvExportPriceFloors_cents_per_kWh[slot] ?? Number.POSITIVE_INFINITY;

  // Unit helpers
  const stepHours = stepSize_m / 60; // hours per slot
  const priceCoeff = stepHours / 1000; // converts c€/kWh * W  →  c€ over the slot: € * (W * h / 1000 kWh/W) = €
  const chargeWhPerW = stepHours * (chargeEfficiency_percent / 100); // Wh gained in battery per W charged
  const dischargeWhPerW = stepHours / (dischargeEfficiency_percent / 100); // Wh lost from battery per W discharged
  const batteryCost_cents = 0.5 * batteryCost_cent_per_kWh * priceCoeff; // c€ cost per W throughput (charge+discharge)
  const selfSufficiency = strategy === 'self_sufficiency';
  const idleDrain_Wh = idleDrain_W * stepHours; // Wh lost from battery per slot due to inverter idle consumption
  const chargeCurvePoints = chargePowerSocCurve_dcW
    .filter(point => Number.isFinite(point.soc_percent) && Number.isFinite(point.power_W))
    .sort((a, b) => a.soc_percent - b.soc_percent);
  const chargeCurveLines = chargeCurvePoints.slice(1).flatMap((point, index) => {
    const previous = chargeCurvePoints[index];
    const deltaSoc = point.soc_percent - previous.soc_percent;
    if (deltaSoc <= 0) return [];
    const slope_W_per_percent = (point.power_W - previous.power_W) / deltaSoc;
    return [{
      slope_W_per_percent,
      intercept_W: previous.power_W - slope_W_per_percent * previous.soc_percent,
    }];
  });

  const terminalPrice_cents_per_Wh = selectTerminalPriceCentsPerKWh(terminalSocValuation, importPrice, terminalSocCustomPrice_cents_per_kWh) / 1000 * (dischargeEfficiency_percent / 100); // c€/Wh
  // EV energy is consumed as driving fuel (never discharged back to the house), so no discharge-efficiency factor.
  const evTerminalPrice_cents_per_Wh = evSocValue_cents_per_kWh / 1000; // c€/Wh

  // Convert soc percentages to Wh
  const minSoc_Wh = (minSoc_percent / 100) * batteryCapacity_Wh;
  const maxSoc_Wh = (maxSoc_percent / 100) * batteryCapacity_Wh;
  const initialSoc_Wh = (initialSoc_percent / 100) * batteryCapacity_Wh;
  // Rebalancing MILP: number of slots remaining in the hold window.
  // Truncate to integer to guard against fractional values from future callers.
  // Clamp to [0, T] — D > T is unsatisfiable; D <= 0 means no rebalancing this solve.
  const D = Math.min(T, Math.max(0, Math.trunc(rebalance?.remainingSlots ?? 0)));
  // Clamp target SoC to maxSoc_percent so the model is never forced above its own upper bound.
  const safeTargetSoc_percent = Math.min(rebalance?.targetSoc_percent ?? maxSoc_percent, maxSoc_percent);
  const rebalanceTargetSoc_Wh = D > 0
    ? (safeTargetSoc_percent / 100) * batteryCapacity_Wh
    : 0;
  // Latest allowed start position for the window. Defaults to T - D (any start
  // that still fits); rebalance.maxStartSlot caps it so a multi-day horizon
  // cannot defer the hold days out. Clamped to >= 0 so at least k=0 exists.
  const KMAX = Math.min(
    T - D,
    rebalance?.maxStartSlot != null ? Math.max(0, Math.trunc(rebalance.maxStartSlot)) : Infinity,
  );
  const startBalance = lpVar.startBalance.name;

  // EV variable name helpers
  const gridToEv    = lpVar.gridToEv.name;
  const pvToEv      = lpVar.pvToEv.name;
  const batteryToEv = lpVar.batteryToEv.name;
  const evOn        = lpVar.evOn.name;
  const evTopoff    = lpVar.evTopoff.name;
  const evSocVar    = lpVar.evSoc.name;

  // EV derived constants (only used when ev is defined)
  const evActive        = ev != null;
  const evCapacityWh    = ev?.evBatteryCapacity_Wh ?? 0;
  const evInitialWh     = (ev?.evInitialSoc_percent ?? 0) / 100 * evCapacityWh;
  const evMinPow_W      = ev?.evMinChargePower_W ?? 0;
  const evMaxPow_W      = ev?.evMaxChargePower_W ?? 0;
  const evChargeWhPerW  = stepHours * ((ev?.evChargeEfficiency_percent ?? 100) / 100);
  const evMinChargeWhPerSlot = evMinPow_W * evChargeWhPerW;
  const evMinBlockSlots = evActive
    ? Math.max(0, Math.ceil((ev?.evMinChargeBlock_minutes ?? 0) / stepSize_m))
    : 0;

  // Availability map: clamp windows to [0, T], drop empties, then derive per-slot availability,
  // the SoC-reset points (window starts that re-anchor the SoC chain), and the last slot the EV
  // can charge in. Outside every window the EV is forced off.
  const evWindows = (ev?.availabilityWindows ?? [])
    .map((w) => ({
      startSlot: Math.min(T, Math.max(0, w.startSlot)),
      endSlot: Math.min(T, Math.max(0, w.endSlot)),
      resetSoc_Wh: w.resetSoc_Wh,
      drop_Wh: w.drop_Wh,
    }))
    .filter((w) => w.endSlot > w.startSlot)
    .sort((a, b) => a.startSlot - b.startSlot);
  const evAvailable: boolean[] = Array(T).fill(false);
  for (const w of evWindows) for (let t = w.startSlot; t < w.endSlot; t++) evAvailable[t] = true;
  const evResetAt = new Map<number, number>();
  for (const w of evWindows) if (w.resetSoc_Wh != null) evResetAt.set(w.startSlot, w.resetSoc_Wh);
  // Trip drops: window starts that continue the previous SoC chain minus a fixed usage.
  // Slot 0 always anchors to the initial SoC, so a drop there would be meaningless.
  const evDropAt = new Map<number, number>();
  for (const w of evWindows) {
    if (w.resetSoc_Wh == null && w.drop_Wh != null && w.startSlot > 0) evDropAt.set(w.startSlot, w.drop_Wh);
  }

  // Add Green binaries only in slots where both sides of the corresponding
  // decision can actually be active. Most slots cannot export at the Green
  // price floor, and many cannot charge from either PV or the grid. Omitting
  // those fixed-zero binaries is an exact reduction of the same model.
  const greenBatteryExportUpperBound = (slot: number) => {
    if (strategy !== 'green' || exportPrice[slot] < greenBatteryExportPriceFloor(slot)) return 0;
    return Math.min(maxDischargePower_W, maxGridExport_W);
  };
  // SoC deadlines, clamped to in-horizon slots and to battery capacity.
  const evTargets = (ev?.targets ?? [])
    .filter((tg) => tg.slot >= 0 && tg.slot < T)
    .map((tg) => ({ slot: tg.slot, soc_Wh: Math.min(tg.soc_Wh, evCapacityWh) }));
  // A full-capacity target may need a final partial slot. The car tapers/stops
  // automatically at 100%, so relax the configured minimum current only when
  // that slot starts within one minimum-power increment of a full target.
  const evTopoffEligible = new Set<number>();
  if (evActive && evMinChargeWhPerSlot > 0) {
    for (const target of evTargets) {
      if (target.soc_Wh < evCapacityWh - 1e-6) continue;
      const chainStart = Math.max(0, ...[...evResetAt.keys()].filter((slot) => slot <= target.slot));
      for (let t = chainStart; t <= target.slot; t++) {
        if (evAvailable[t]) evTopoffEligible.add(t);
      }
    }
  }

  // Per-slot ceiling on ev_soc. The configured cap only limits opportunistic charging: it never
  // overrides an anchor (a car that arrives above the cap) or an explicit target (a trip that
  // needs more than the cap). Permit one minimum-power slot above a target, because the final
  // charging slot cannot always be reduced to the exact remaining SoC (especially when min=max).
  //
  // The ceiling is held constant from one reset to the next rather than varying per slot. Within
  // a chain the only way ev_soc comes down is a trip drop, whose size the schedule fixes and the
  // solver cannot choose, so once an anchor or a target has pinned ev_soc above the cap nothing
  // can bring it back under a lower bound at a later slot: a ceiling that dipped back to the cap
  // there would just be infeasible. Chains run from slot 0, or a reset, to the next reset.
  const evMaxSocWh = evCapacityWh * ((ev?.evMaxSoc_percent ?? 100) / 100);
  const evSocUpper: number[] = Array(T).fill(evCapacityWh);
  if (evActive) {
    const chainStarts = [0, ...[...evResetAt.keys()].filter((s) => s > 0).sort((a, b) => a - b)];
    for (let i = 0; i < chainStarts.length; i++) {
      const start = chainStarts[i];
      const end = chainStarts[i + 1] ?? T; // exclusive
      const anchorWh = start === 0 ? evInitialWh : (evResetAt.get(start) ?? 0);
      let ceilingWh = Math.max(evMaxSocWh, anchorWh);
      for (const tg of evTargets) {
        if (tg.slot >= start && tg.slot < end) {
          ceilingWh = Math.max(ceilingWh, tg.soc_Wh + evMinChargeWhPerSlot);
        }
      }
      ceilingWh = Math.min(ceilingWh, evCapacityWh);
      for (let t = start; t < end; t++) evSocUpper[t] = ceilingWh;
    }
  }

  // Variable name helpers
  const gridToLoad = lpVar.gridToLoad.name;
  const gridToBattery = lpVar.gridToBattery.name;
  const pvToLoad = lpVar.pvToLoad.name;
  const pvToBattery = lpVar.pvToBattery.name;
  const pvToGrid = lpVar.pvToGrid.name;
  const batteryToLoad = lpVar.batteryToLoad.name;
  const batteryToGrid = lpVar.batteryToGrid.name;
  const soc = lpVar.soc.name;
  const socShortfall = lpVar.socShortfall.name;

  const lines: string[] = [];

  // ===============
  // Objective
  // ===============
  lines.push("Minimize");
  const objTerms = [" obj:"];
  for (let t = 0; t < T; t++) {
    // Self-Sufficiency minimizes imported energy (kWh), independent of price.
    const importCoeff_cents = (selfSufficiency ? 1 : importPrice[t]) * priceCoeff; // c€
    const exportCoeff_cents = exportPrice[t] * priceCoeff; // c€
    const effectiveBatteryCost_cents = selfSufficiency ? 0 : batteryCost_cents;

    // Aggregate coefficients for each variable
    const gridToLoadCoeff = importCoeff_cents;
    const gridToBatteryCoeff = importCoeff_cents + effectiveBatteryCost_cents; // import cost + battery cost
    const pvToGridCoeff = selfSufficiency ? 0 : -exportCoeff_cents + TIEBREAK.avoidExport;
    const pvCurtailCoeff = strategy === 'winter'
      ? (batteryCost_cent_per_kWh + 1) * priceCoeff + TIEBREAK.avoidExport
      : selfSufficiency ? TIEBREAK.avoidExport : 0;
    const batteryToGridCoeff = selfSufficiency ? 0 : -exportCoeff_cents + batteryCost_cents; // export revenue + battery cost
    const batteryToLoadCoeff = effectiveBatteryCost_cents; // battery cost
    const pvToBatteryCoeff = effectiveBatteryCost_cents + TIEBREAK.pvToLoad; // battery cost
    const socShortfallCoeff = softMinSocPenalty_cents_per_Wh; // penalty for being below minSoc

    // Add each variable to the objective once with its final coefficient
    if (gridToLoadCoeff !== 0) objTerms.push(` + ${toNum(gridToLoadCoeff)} ${gridToLoad(t)}`);
    if (gridToBatteryCoeff !== 0) objTerms.push(` + ${toNum(gridToBatteryCoeff)} ${gridToBattery(t)}`);
    if (pvToGridCoeff !== 0) objTerms.push(` + ${toNum(pvToGridCoeff)} ${pvToGrid(t)}`);
    if (batteryToGridCoeff !== 0) objTerms.push(` + ${toNum(batteryToGridCoeff)} ${batteryToGrid(t)}`);
    if (batteryToLoadCoeff !== 0) objTerms.push(` + ${toNum(batteryToLoadCoeff)} ${batteryToLoad(t)}`);
    if (pvToBatteryCoeff !== 0) objTerms.push(` + ${toNum(pvToBatteryCoeff)} ${pvToBattery(t)}`);
    if ((strategy === 'winter' || strategy === 'green' || selfSufficiency) && pvCurtailCoeff !== 0) objTerms.push(` + ${toNum(pvCurtailCoeff)} ${pvCurtail(t)}`);
    if (evActive) {
      const gridToEvCoeff = importCoeff_cents + TIEBREAK.preferPvForEv;
      objTerms.push(` + ${toNum(gridToEvCoeff)} ${gridToEv(t)}`);
      objTerms.push(` + ${toNum(TIEBREAK.preferPvForEv + TIEBREAK.pvLoadOverEv)} ${pvToEv(t)}`);
      if (effectiveBatteryCost_cents !== 0) objTerms.push(` + ${toNum(effectiveBatteryCost_cents)} ${batteryToEv(t)}`);
      // Symmetry-breaking: escalating penalty prefers earlier charging when slots are cost-equivalent.
      objTerms.push(` + ${toNum(TIEBREAK.evOnPerSlot * (t + 1))} ${evOn(t)}`);
    }
    objTerms.push(` + ${toNum(socShortfallCoeff)} ${socShortfall(t)}`);
  }

  // Terminal SOC valuation
  if (!selfSufficiency && terminalPrice_cents_per_Wh > 0) {
    objTerms.push(` - ${toNum(terminalPrice_cents_per_Wh)} ${soc(T - 1)}`);
  }
  // EV SoC valuation: the car drives away with whatever energy it holds at each departure, so
  // value the SoC at the last slot of each CHAIN of windows, not only the final one. A window
  // with resetSoc_Wh starts a new, independent chain (its energy is unrelated to the previous
  // windows), so every window whose successor resets — or that has no successor — is a chain
  // end. A reset-less successor (a trip return) continues the chain: energy charged before the
  // trip persists (minus the constant drop) into the later window's SoC, so valuing both window
  // ends would double-count it — only the chain's last window is valued.
  if (!selfSufficiency && evActive && evTerminalPrice_cents_per_Wh > 0) {
    for (let i = 0; i < evWindows.length; i++) {
      const next = evWindows[i + 1];
      const chainContinues = next != null && next.resetSoc_Wh == null;
      if (!chainContinues) {
        objTerms.push(` - ${toNum(evTerminalPrice_cents_per_Wh)} ${evSocVar(evWindows[i].endSlot - 1)}`);
      }
    }
  }
  // Rebalancing symmetry-breaking: escalating penalty prefers earlier windows when cost-equivalent.
  if (D > 0) {
    for (let k = 0; k <= KMAX; k++) {
      objTerms.push(` + ${toNum(TIEBREAK.rebalanceStartPerSlot * (k + 1))} ${startBalance(k)}`);
    }
  }
  lines.push(objTerms.join(""));
  lines.push("");

  // ===============
  // Constraints
  // ===============
  lines.push("Subject To");

  // Load must be met
  for (let t = 0; t < T; t++) {
    lines.push(` c_load_${t}: ${gridToLoad(t)} + ${pvToLoad(t)} + ${batteryToLoad(t)} = ${load_W[t]}`
    );
  }

  // PV split
  for (let t = 0; t < T; t++) {
    const pvEvTerm = evActive ? ` + ${pvToEv(t)}` : '';
    const curtailTerm = strategy === 'winter' || strategy === 'green' || selfSufficiency ? ` + ${pvCurtail(t)}` : '';
    lines.push(` c_pv_split_${t}: ${pvToLoad(t)} + ${pvToBattery(t)} + ${pvToGrid(t)}${pvEvTerm}${curtailTerm} = ${pv_W[t]}`);
  }

  // SOC evolution (includes idle drain: inverter consumes idleDrain_Wh per slot)
  // soc_0 = initialSoc_Wh - idleDrain_Wh + (ηc * Δh) * (grid_to_battery_0 + pv_to_battery_0) - (Δh / ηd) * (battery_to_load_0 + battery_to_grid_0 + battery_to_ev_0)
  const evBatTerm = (t: number) => evActive ? ` + ${toNum(dischargeWhPerW)} ${batteryToEv(t)}` : '';
  lines.push(` c_soc_0: ${soc(0)} - ${toNum(chargeWhPerW)} ${gridToBattery(0)} - ${toNum(chargeWhPerW)} ${pvToBattery(0)} + ${toNum(dischargeWhPerW)} ${batteryToLoad(0)} + ${toNum(dischargeWhPerW)} ${batteryToGrid(0)}${evBatTerm(0)} = ${toNum(initialSoc_Wh - idleDrain_Wh)}`);
  for (let t = 1; t < T; t++) {
    lines.push(` c_soc_${t}: ${soc(t)} - ${soc(t - 1)} - ${toNum(chargeWhPerW)} ${gridToBattery(t)} - ${toNum(chargeWhPerW)} ${pvToBattery(t)} + ${toNum(dischargeWhPerW)} ${batteryToLoad(t)} + ${toNum(dischargeWhPerW)} ${batteryToGrid(t)}${evBatTerm(t)} = ${toNum(-idleDrain_Wh)}`);
  }

  // Limits per slot
  for (let t = 0; t < T; t++) {
    // Charge/discharge limits
    const batteryCharge = `${gridToBattery(t)} + ${pvToBattery(t)}`;
    lines.push(` c_charge_cap_${t}: ${batteryCharge} <= ${maxChargePower_W}`);
    // The BMS ceiling is defined on the battery's DC side; solver charge power
    // is on the AC side, so convert using the same efficiency as SOC evolution.
    // Use predicted SoC at the start of the slot, so a charge/discharge mix in
    // one slot cannot make the model evade the taper ceiling.
    const dcToAc = 1 / Math.max(0.01, chargeEfficiency_percent / 100);
    const socWhFactor = 100 / batteryCapacity_Wh;
    for (let curveIndex = 0; curveIndex < chargeCurveLines.length; curveIndex++) {
      const { slope_W_per_percent, intercept_W } = chargeCurveLines[curveIndex];
      const socCoefficient = -slope_W_per_percent * socWhFactor * dcToAc;
      const predictedStartSocTerm = t === 0
        ? ''
        : ` ${socCoefficient >= 0 ? '+' : '-'} ${toNum(Math.abs(socCoefficient))} ${soc(t - 1)}`;
      const rhs = (intercept_W + (t === 0 ? slope_W_per_percent * initialSoc_percent : 0)) * dcToAc;
      lines.push(` c_charge_soc_cap_${t}_${curveIndex}: ${batteryCharge}${predictedStartSocTerm} <= ${toNum(rhs)}`);
    }
    const batEvTerm = evActive ? ` + ${batteryToEv(t)}` : '';
    lines.push(` c_discharge_cap_${t}: ${batteryToLoad(t)} + ${batteryToGrid(t)}${batEvTerm} <= ${maxDischargePower_W}`);
    // Grid import/export limits
    const gridEvTerm = evActive ? ` + ${gridToEv(t)}` : '';
    lines.push(` c_grid_import_cap_${t}: ${gridToLoad(t)} + ${gridToBattery(t)}${gridEvTerm} <= ${maxGridImport_W}`);
    lines.push(` c_grid_export_cap_${t}: ${pvToGrid(t)} + ${batteryToGrid(t)} <= ${maxGridExport_W}`);

    // Soft min SOC constraint
    lines.push(` c_min_soc_${t}: ${socShortfall(t)} + ${soc(t)} >= ${minSoc_Wh}`);
  }
  // MILP rebalancing: force a contiguous window of D slots to hold the battery at target SoC
  if (D > 0) {
    // Exactly-one-start constraint: exactly one window starting position is chosen
    const startVars: string[] = [];
    for (let k = 0; k <= KMAX; k++) {
      startVars.push(startBalance(k));
    }
    lines.push(` c_balance_start: ${startVars.join(' + ')} = 1`);

    // Per-slot SoC forcing: soc_t >= rebalanceTargetSoc_Wh when slot t is in the chosen window
    for (let t = 0; t < T; t++) {
      const kLow = Math.max(0, t - D + 1);
      const kHigh = Math.min(t, KMAX);
      if (kLow > kHigh) continue; // no valid start position covers this slot
      const terms: string[] = [];
      for (let k = kLow; k <= kHigh; k++) {
        terms.push(` - ${toNum(rebalanceTargetSoc_Wh)} ${startBalance(k)}`);
      }
      lines.push(` c_rebalance_${t}: ${soc(t)}${terms.join('')} >= 0`);
    }
  }

  // EV charging constraints (MILP)
  if (evActive) {
    for (let t = 0; t < T; t++) {
      const topoffTerm = evTopoffEligible.has(t) ? ` + ${toNum(evMinPow_W)} ${evTopoff(t)}` : '';
      lines.push(` c_ev_min_${t}: ${gridToEv(t)} + ${pvToEv(t)} + ${batteryToEv(t)} - ${toNum(evMinPow_W)} ${evOn(t)}${topoffTerm} >= 0`);
      lines.push(` c_ev_max_${t}: ${gridToEv(t)} + ${pvToEv(t)} + ${batteryToEv(t)} - ${toNum(evMaxPow_W)} ${evOn(t)} <= 0`);
    }

    for (const t of evTopoffEligible) {
      lines.push(` c_ev_topoff_on_${t}: ${evTopoff(t)} - ${evOn(t)} <= 0`);
      const topoffThresholdWh = evCapacityWh - evMinChargeWhPerSlot;
      const startSocWh = t === 0 ? evInitialWh : evResetAt.get(t);
      if (startSocWh != null) {
        if (startSocWh < topoffThresholdWh) lines.push(` c_ev_topoff_headroom_${t}: ${evTopoff(t)} = 0`);
      } else {
        const tripDropWh = evDropAt.get(t) ?? 0;
        const bigM = evCapacityWh + tripDropWh;
        lines.push(` c_ev_topoff_headroom_${t}: ${evSocVar(t - 1)} - ${toNum(bigM)} ${evTopoff(t)} >= ${toNum(topoffThresholdWh + tripDropWh - bigM)}`);
      }
    }

    // Outside every availability window the EV cannot charge: forcing ev_on_t = 0 zeroes all
    // EV flows via c_ev_min/c_ev_max, so ev_soc stays flat (before arrival, after departure,
    // and in any gap between windows).
    for (let t = 0; t < T; t++) {
      if (!evAvailable[t]) lines.push(` c_ev_off_${t}: ${evOn(t)} = 0`);
    }

    // A re-solve must inherit the physical charging state. Otherwise the solver
    // can choose off in slot 0 and the live controller may stop a session that
    // has not yet met its configured minimum duration.
    if (ev?.alreadyChargingAtStart && (ev?.initialChargeRemainingSlots ?? 0) > 0 && evAvailable[0]) {
      lines.push(` c_ev_already_charging_0: ${evOn(0)} = 1`);
    }

    // SoC evolution. Slot 0 anchors to the initial SoC; a window start with a reset re-anchors
    // the chain (a known arrival SoC). A window start with a drop continues the chain minus a
    // fixed trip usage: the pre-departure SoC (a solver variable) carries through the trip, so
    // charging before departure raises the post-trip SoC one-for-one. Combined with the
    // ev_soc >= 0 bound this also forces the car to hold at least the trip usage at departure
    // (the builder clamps the drop to what is reachable, keeping the model feasible). All other
    // slots chain from the previous one.
    for (let t = 0; t < T; t++) {
      const reset = t === 0 ? evInitialWh : evResetAt.get(t);
      const flows = `- ${toNum(evChargeWhPerW)} ${gridToEv(t)} - ${toNum(evChargeWhPerW)} ${pvToEv(t)} - ${toNum(evChargeWhPerW)} ${batteryToEv(t)}`;
      if (reset != null) {
        lines.push(` c_ev_soc_${t}: ${evSocVar(t)} ${flows} = ${toNum(reset)}`);
      } else {
        const drop = evDropAt.get(t) ?? 0;
        lines.push(` c_ev_soc_${t}: ${evSocVar(t)} - ${evSocVar(t - 1)} ${flows} = ${toNum(-drop)}`);
      }
    }

    // SoC deadlines layered onto the plan.
    for (const tg of evTargets) {
      lines.push(` c_ev_target_${tg.slot}: ${evSocVar(tg.slot)} >= ${toNum(tg.soc_Wh)}`);
    }

    // Keep each EV charging session on for the configured minimum number of consecutive slots.
    // Availability ending (departure or horizon) naturally truncates the requirement. A shorter
    // final block is also allowed when it reaches an explicit SoC target during that block.
    if (evMinBlockSlots > 1) {
      const targetBySlot = new Map(evTargets.map((target) => [target.slot, target.soc_Wh]));
      for (const w of evWindows) {
        for (let t = w.startSlot; t < w.endSlot; t++) {
          // Slot 0 can be the continuation of an already-running session. Use
          // its remaining duration instead of restarting the full timer every
          // time the plan is recomputed.
          const blockSlots = t === 0 && ev?.alreadyChargingAtStart
            ? Math.max(1, ev?.initialChargeRemainingSlots ?? 0)
            : evMinBlockSlots;
          const slotsInWindow = Math.min(blockSlots, w.endSlot - t);
          if (slotsInWindow <= 1) continue; // window ends before the minimum block can be completed
          const possible: Array<{ q: number; name: string }> = [];
          const lastShortTarget = Math.min(w.endSlot - 1, t + evMinBlockSlots - 2);
          for (let q = t; q <= lastShortTarget; q++) {
            const targetWh = targetBySlot.get(q);
            if (targetWh == null) continue;
            const name = `ev_short_${t}_${q}`;
            possible.push({ q, name });
            // A selected waiver must belong to a real start, meet its target by q, and deliver
            // charging energy in this session. This lets a final target-reaching block be shorter.
            const previousOn = t > 0 ? ` + ${evOn(t - 1)}` : '';
            lines.push(` c_ev_short_start_${t}_${q}: ${name} - ${evOn(t)}${previousOn} <= 0`);
            lines.push(` c_ev_short_target_${t}_${q}: ${evSocVar(q)} - ${toNum(evCapacityWh)} ${name} >= ${toNum(targetWh - evCapacityWh)}`);
            const chargeTerms: string[] = [];
            for (let slot = t; slot <= q; slot++) {
              chargeTerms.push(` ${toNum(evChargeWhPerW)} ${gridToEv(slot)}`);
              chargeTerms.push(` ${toNum(evChargeWhPerW)} ${pvToEv(slot)}`);
              chargeTerms.push(` ${toNum(evChargeWhPerW)} ${batteryToEv(slot)}`);
            }
            lines.push(` c_ev_short_energy_${t}_${q}:${chargeTerms.join(' +')} - ${name} >= 0`);
          }
          if (possible.length > 1) {
            const previousOn = t > 0 ? ` + ${evOn(t - 1)}` : '';
            lines.push(` c_ev_short_one_${t}: ${possible.map((x) => x.name).join(' + ')} - ${evOn(t)}${previousOn} <= 0`);
          }

          // start(t) = ev_on(t) - ev_on(t-1). Keep it on through the required
          // slots unless an eligible target has been reached in an earlier slot.
          for (let j = 1; j < slotsInWindow; j++) {
            const waived = possible.filter((x) => x.q < t + j).map((x) => ` - ${x.name}`).join('');
            const previousOn = t > 0 ? ` + ${evOn(t - 1)}` : '';
            lines.push(` c_ev_min_block_${t}_${j}: ${evOn(t + j)} - ${evOn(t)}${previousOn}${waived} >= 0`);
          }
        }
      }
    }

    // Cardinality lower bounds: tighten the LP relaxation by telling the solver the minimum
    // number of on-slots needed to meet each target. Without this, each ev_on_t floats
    // freely in [0,1] during LP relaxation, giving weak bounds and excessive MIP branching.
    // Each bound lives within the target's SoC chain segment: the deficit is measured against
    // the most recent reset at/before the deadline, and only available slots in that segment
    // count — charging before a reset is erased by it and cannot help meet the target. Trip
    // drops inside the segment consume charged energy, so they add to the deficit.
    const evChargeWhPerSlot = evChargeWhPerW * evMaxPow_W;
    if (evChargeWhPerSlot > 0) {
      for (const tg of evTargets) {
        let anchorSlot = 0;
        let anchorWh = evInitialWh;
        for (const [s, wh] of evResetAt) {
          if (s > anchorSlot && s <= tg.slot) { anchorSlot = s; anchorWh = wh; }
        }
        let dropsWh = 0;
        for (const [s, wh] of evDropAt) {
          if (s > anchorSlot && s <= tg.slot) dropsWh += wh;
        }
        const deficitWh = tg.soc_Wh - anchorWh + dropsWh;
        if (deficitWh <= 0) continue;
        const kMin = Math.ceil(deficitWh / evChargeWhPerSlot);
        const termParts: string[] = [];
        for (let t = anchorSlot; t <= tg.slot; t++) if (evAvailable[t]) termParts.push(` ${evOn(t)}`);
        if (kMin >= 1 && kMin <= termParts.length) {
          lines.push(` c_ev_min_on_${tg.slot}:${termParts.join(' +')} >= ${kMin}`);
        }
      }
    }
  }

  lines.push("");

  // ===============
  // Bounds
  // ===============
  lines.push("Bounds");
  for (let t = 0; t < T; t++) {
    // Grid → load/battery (cannot exceed import limit; load cap for the load branch)
    lines.push(` 0 <= ${gridToLoad(t)} <= ${toNum(Math.min(maxGridImport_W, load_W[t]))}`);
    const maxGridBatteryPower = Math.min(maxGridImport_W, maxChargePower_W);
    // Winter and Green let the cost objective select charging slots across
    // the full configured horizon instead of filtering slots by a percentile.
    const gridBatteryLimit = maxGridBatteryPower;
    lines.push(` 0 <= ${gridToBattery(t)} <= ${toNum(gridBatteryLimit)}`);

    // PV splits; Winter and Green can curtail surplus that is not stored or exported.
    const availablePv_W = Math.max(0, pv_W[t]);
    const pvUsedForLoad = strategy === 'green' || selfSufficiency ? Math.min(availablePv_W, Math.max(0, load_W[t])) : 0;
    lines.push(` ${toNum(pvUsedForLoad)} <= ${pvToLoad(t)} <= ${toNum(Math.min(Math.max(0, load_W[t]), availablePv_W))}`);
    lines.push(` 0 <= ${pvToBattery(t)} <= ${toNum(Math.min(availablePv_W, maxChargePower_W))}`);
    const pvExportLimit = strategy === 'winter'
      ? 0
      : strategy === 'green'
        ? (exportPrice[t] >= greenPvExportPriceFloor(t) ? Math.min(availablePv_W, maxGridExport_W) : 0)
        : Math.min(availablePv_W, maxGridExport_W);
    lines.push(` 0 <= ${pvToGrid(t)} <= ${toNum(pvExportLimit)}`);
    if (strategy === 'winter' || strategy === 'green' || selfSufficiency) {
      lines.push(` 0 <= ${pvCurtail(t)} <= ${toNum(Math.max(0, pv_W[t]))}`);
    }

    // Battery → load/grid (cannot exceed discharge or respective sinks)
    lines.push(` 0 <= ${batteryToLoad(t)} <= ${toNum(Math.min(maxDischargePower_W, load_W[t]))}`);
    const maxBatteryExportPower = Math.min(maxDischargePower_W, maxGridExport_W);
    const batteryExportLimit = strategy === 'winter' || selfSufficiency
      ? 0
      : strategy === 'green'
        ? greenBatteryExportUpperBound(t)
        : maxBatteryExportPower;
    lines.push(` 0 <= ${batteryToGrid(t)} <= ${toNum(batteryExportLimit)}`);

    // SOC bounds
    // minSoc handled via soft constraint
    lines.push(` ${soc(t)} <= ${toNum(maxSoc_Wh)}`);
    lines.push(` ${socShortfall(t)} >= 0`);
    if (evActive) {
      lines.push(` 0 <= ${gridToEv(t)} <= ${toNum(evMaxPow_W)}`);
      lines.push(` 0 <= ${pvToEv(t)} <= ${toNum(Math.min(pv_W[t], evMaxPow_W))}`);
      lines.push(` 0 <= ${batteryToEv(t)} <= ${toNum(Math.min(maxDischargePower_W, evMaxPow_W))}`);
      lines.push(` 0 <= ${evSocVar(t)} <= ${toNum(evSocUpper[t])}`);
      if (evTopoffEligible.has(t)) lines.push(` 0 <= ${evTopoff(t)} <= 1`);
    }
  }
  lines.push("");

  if (D > 0 || evActive) {
    lines.push("Binaries");
    if (D > 0) {
      for (let k = 0; k <= KMAX; k++) {
        lines.push(` start_balance_${k}`);
      }
    }
    if (evActive) {
      for (let t = 0; t < T; t++) {
        lines.push(` ${evOn(t)}`);
      }
      for (const t of evTopoffEligible) lines.push(` ${evTopoff(t)}`);
      if (evMinBlockSlots > 1) {
        for (const w of evWindows) {
          for (let t = w.startSlot; t < w.endSlot; t++) {
            if (Math.min(evMinBlockSlots, w.endSlot - t) <= 1) continue;
            for (let q = t; q <= Math.min(w.endSlot - 1, t + evMinBlockSlots - 2); q++) {
              if (evTargets.some((target) => target.slot === q)) lines.push(` ev_short_${t}_${q}`);
            }
          }
        }
      }
    }
    lines.push("");
  }

  lines.push("End");

  return lines.join("\n");
}

function selectTerminalPriceCentsPerKWh(mode: TerminalSocValuation, prices: number[], customPrice_cents_per_kWh = 0): number {
  if (mode === "min") return Math.min(...prices);
  if (mode === "avg") return prices.reduce((a, b) => a + b, 0) / prices.length;
  if (mode === "max") return Math.max(...prices);
  if (mode === "custom") return customPrice_cents_per_kWh;
  return 0; // "zero"
}

// Pretty numeric printing; avoids scientific notation and ensures pure numbers.
function toNum(x: number): string {
  // keep reasonable precision for LP parser; strip trailing zeros
  const s = (Math.round((+x + Number.EPSILON) * 1e12) / 1e12).toString();
  return s.includes("e") ? (+x).toFixed(12) : s;
}
