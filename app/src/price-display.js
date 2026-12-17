/** Display-only VAT transforms. Solver inputs and stored measurements stay intact. */
export function priceDisplayMultiplier(showPricesInclVat, vatPercent) {
  if (showPricesInclVat !== false) return 1;
  const vatFactor = 1 + Number(vatPercent) / 100;
  return Number.isFinite(vatFactor) && vatFactor > 0 ? 1 / vatFactor : 1;
}

const PRICE_FIELDS = ["ic", "ec", "importCost_cents", "exportCost_cents"];

export function displayPriceRows(rows, multiplier = 1) {
  if (!Array.isArray(rows) || multiplier === 1) return rows ?? [];
  let cumulativeNetCents = 0;
  return rows.map(row => {
    const displayed = { ...row };
    for (const key of PRICE_FIELDS) {
      if (row?.[key] != null && Number.isFinite(Number(row[key]))) displayed[key] = Number(row[key]) * multiplier;
    }
    if (row?.cumulativeNetCents != null && Number.isFinite(Number(row.cumulativeNetCents))) {
      cumulativeNetCents += (Number(displayed.exportCost_cents) || 0)
        - (Number(displayed.importCost_cents) || 0)
        - (Number(displayed.batteryWearCost_cents) || 0);
      displayed.cumulativeNetCents = cumulativeNetCents;
    }
    return displayed;
  });
}

export function displayPriceSummary(summary, multiplier = 1) {
  if (!summary || multiplier === 1) return summary;
  const displayed = { ...summary };
  for (const key of [
    "avgImportPrice_cents_per_kWh",
    "gridBatteryTippingPoint_cents_per_kWh",
    "gridChargeTippingPoint_cents_per_kWh",
    "batteryExportTippingPoint_cents_per_kWh",
    "pvExportTippingPoint_cents_per_kWh",
    "evChargeGridCost_cents",
    "evChargeEffectiveRate_cents_per_kWh",
  ]) {
    if (summary[key] != null && Number.isFinite(Number(summary[key]))) displayed[key] = Number(summary[key]) * multiplier;
  }
  return displayed;
}

export function displayPriceTotals(totals, multiplier = 1) {
  if (!totals || multiplier === 1) return totals;
  const costs = totals.costs_cents != null && Number.isFinite(Number(totals.costs_cents)) ? Number(totals.costs_cents) * multiplier : null;
  const revenue = totals.revenue_cents != null && Number.isFinite(Number(totals.revenue_cents)) ? Number(totals.revenue_cents) * multiplier : null;
  const wearKey = "batteryCosts_cents" in totals ? "batteryCosts_cents" : "batteryCosts";
  const batteryCosts = totals[wearKey] != null && Number.isFinite(Number(totals[wearKey])) ? Number(totals[wearKey]) : null;
  return {
    ...totals,
    costs_cents: costs,
    revenue_cents: revenue,
    [wearKey]: batteryCosts,
    result_cents: costs === null || revenue === null || batteryCosts === null ? null : revenue - costs - batteryCosts,
  };
}
