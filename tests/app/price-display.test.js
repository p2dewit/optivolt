import { describe, expect, it } from 'vitest';
import {
  displayPriceRows,
  displayPriceSummary,
  displayPriceTotals,
  priceDisplayMultiplier,
} from '../../app/src/price-display.js';

describe('display-only VAT preference', () => {
  it('keeps prices including VAT by default and removes only the configured VAT when disabled', () => {
    expect(priceDisplayMultiplier(undefined, 21)).toBe(1);
    expect(priceDisplayMultiplier(true, 21)).toBe(1);
    expect(priceDisplayMultiplier(false, 21)).toBeCloseTo(1 / 1.21);
  });

  it('adjusts visible prices and grid charges without mutating solver rows or battery wear', () => {
    const source = [{
      ic: 121,
      ec: 60.5,
      importCost_cents: 242,
      exportCost_cents: 121,
      batteryWearCost_cents: 10,
      cumulativeNetCents: -131,
    }];
    const displayed = displayPriceRows(source, 1 / 1.21);
    expect(displayed[0].ic).toBeCloseTo(100);
    expect(displayed[0].ec).toBeCloseTo(50);
    expect(displayed[0].importCost_cents).toBeCloseTo(200);
    expect(displayed[0].exportCost_cents).toBeCloseTo(100);
    expect(displayed[0].batteryWearCost_cents).toBe(10);
    expect(displayed[0].cumulativeNetCents).toBeCloseTo(-110);
    expect(source[0].importCost_cents).toBe(242);
  });

  it('recomputes displayed daily result while leaving wear costs unchanged', () => {
    const totals = displayPriceTotals({
      costs_cents: 242,
      revenue_cents: 121,
      batteryCosts_cents: 10,
      result_cents: -131,
    }, 1 / 1.21);
    expect(totals.costs_cents).toBeCloseTo(200);
    expect(totals.revenue_cents).toBeCloseTo(100);
    expect(totals.batteryCosts_cents).toBe(10);
    expect(totals.result_cents).toBeCloseTo(-110);
  });

  it('converts displayed average, tipping-point, and EV cost prices', () => {
    const summary = {
      avgImportPrice_cents_per_kWh: 121,
      gridBatteryTippingPoint_cents_per_kWh: 60.5,
      evChargeGridCost_cents: 242,
      evChargeEffectiveRate_cents_per_kWh: 121,
      evChargeTotal_kWh: 2,
    };
    const displayed = displayPriceSummary(summary, 1 / 1.21);
    expect(displayed.avgImportPrice_cents_per_kWh).toBeCloseTo(100);
    expect(displayed.gridBatteryTippingPoint_cents_per_kWh).toBeCloseTo(50);
    expect(displayed.evChargeGridCost_cents).toBeCloseTo(200);
    expect(displayed.evChargeEffectiveRate_cents_per_kWh).toBeCloseTo(100);
    expect(displayed.evChargeTotal_kWh).toBe(2);
  });
});
