/**
 * Per-slot minimum export prices for Green mode. Battery export must beat the
 * cost of replacing that energy later. PV export must beat the value of storing
 * the PV for later use. Both thresholds include battery losses, wear, and the
 * configured profit margin.
 */
export interface GreenExportPriceFloors {
  battery_cents_per_kWh: number[];
  pv_cents_per_kWh: number[];
}

export function buildGreenExportPriceFloors(input: {
  importPrice_cents_per_kWh: number[];
  chargeEfficiency_percent: number;
  dischargeEfficiency_percent: number;
  batteryCost_cent_per_kWh: number;
  profitMargin_percent: number;
}): GreenExportPriceFloors {
  const roundTripEfficiency = (input.chargeEfficiency_percent / 100)
    * (input.dischargeEfficiency_percent / 100);
  const marginFactor = 1 + Math.max(0, input.profitMargin_percent) / 100;
  const batteryFloors = Array(input.importPrice_cents_per_kWh.length).fill(Number.POSITIVE_INFINITY);
  const pvFloors = Array(input.importPrice_cents_per_kWh.length).fill(0);
  let cheapestLaterImport = Number.POSITIVE_INFINITY;

  for (let slot = input.importPrice_cents_per_kWh.length - 1; slot >= 0; slot--) {
    if (Number.isFinite(cheapestLaterImport)) {
      const batteryReplacementCost = cheapestLaterImport / roundTripEfficiency
        + input.batteryCost_cent_per_kWh * (0.5 + 0.5 / roundTripEfficiency);
      const storedPvValue = cheapestLaterImport * roundTripEfficiency
        - input.batteryCost_cent_per_kWh * 0.5 * (1 + roundTripEfficiency);
      batteryFloors[slot] = Math.max(0, batteryReplacementCost * marginFactor);
      pvFloors[slot] = Math.max(0, storedPvValue * marginFactor);
    }
    const price = input.importPrice_cents_per_kWh[slot];
    if (Number.isFinite(price)) cheapestLaterImport = Math.min(cheapestLaterImport, price);
  }

  return { battery_cents_per_kWh: batteryFloors, pv_cents_per_kWh: pvFloors };
}
