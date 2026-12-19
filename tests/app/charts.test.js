// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  aggregateLoadPvBuckets,
  drawBatterySocChart,
  drawEvSocChartTab,
  getPriceStripColor,
  makeEnergyPriceOverlay,
} from '../../app/src/charts.js';

describe('makeEnergyPriceOverlay', () => {
  it('plots both prices on the secondary axis and marks forecast prices', () => {
    const start = Date.parse('2099-01-01T10:00:00.000Z');
    const rows = [
      { timestampMs: start, ic: 12.34567, ec: 10.12345 },
      { timestampMs: start + 15 * 60_000, ic: 20.25, ec: 18.75 },
      { timestampMs: start + 30 * 60_000, ic: 30.5, ec: 28.5 },
    ];
    const overlay = makeEnergyPriceOverlay(rows, start + 15 * 60_000);

    expect(overlay.datasets.map(dataset => dataset.label)).toEqual(['Buy price', 'Sell price']);
    expect(overlay.datasets.map(dataset => dataset.data)).toEqual([
      [12.34567, 20.25, 30.5],
      [10.12345, 18.75, 28.5],
    ]);
    expect(overlay.datasets.every(dataset => dataset.yAxisID === 'y2' && dataset.stepped)).toBe(true);
    expect(overlay.datasets.every(dataset => dataset.borderWidth({ chart: { width: 320 } }) === 0.875)).toBe(true);
    expect(overlay.datasets.every(dataset => dataset.borderWidth({ chart: { width: 800 } }) === 1.75)).toBe(true);
    expect(overlay.datasets[0].segment.borderDash({ p0DataIndex: 0 })).toBeUndefined();
    expect(overlay.datasets[0].segment.borderDash({ p0DataIndex: 1 })).toEqual([4, 3]);
    expect(overlay.plugins).toHaveLength(1);
  });

  it('preserves gaps for missing prices and omits the forecast marker without a boundary', () => {
    const overlay = makeEnergyPriceOverlay([
      { timestampMs: 1, ic: null, ec: 8.5 },
      { timestampMs: 2, ic: 9.5 },
    ]);

    expect(overlay.datasets[0].data).toEqual([null, 9.5]);
    expect(overlay.datasets[1].data).toEqual([8.5, null]);
    expect(overlay.datasets[0].segment).toBeUndefined();
    expect(overlay.plugins).toHaveLength(0);
  });
});

describe('SoC popup chart price overlays', () => {
  const rows = [
    { timestampMs: 1_800_000_000_000, soc_percent: 70, ev_soc_percent: 40, ic: 12.5, ec: 10.25 },
    { timestampMs: 1_800_000_900_000, soc_percent: 72, ev_soc_percent: 41, ic: 20.5, ec: 18.25 },
  ];

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({});
    vi.stubGlobal('Chart', class ChartStub {
      constructor(_context, config) { this.config = config; }
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('adds buy and sell price lines to the battery SoC popup on a separate scale', () => {
    const canvas = document.createElement('canvas');
    document.body.append(canvas);
    drawBatterySocChart(canvas, rows, 15, rows[1].timestampMs);

    const chart = canvas._chart;
    expect(chart.config.data.datasets.map(dataset => dataset.label)).toEqual([
      'Battery SoC (%)', 'Buy price', 'Sell price',
    ]);
    expect(chart.config.options.scales.y2.title.text).toBe('c€/kWh');
    expect(chart.config.options.plugins.legend.display).toBe(true);
    expect(chart.config.plugins).toHaveLength(1);
    canvas.remove();
  });

  it('adds prices to the EV popup only when requested', () => {
    const popupCanvas = document.createElement('canvas');
    document.body.append(popupCanvas);
    drawEvSocChartTab(popupCanvas, rows, {
      currentSocPercent: 40,
      includeEnergyPrices: true,
      pricesKnownUntilMs: rows[1].timestampMs,
    });
    expect(popupCanvas._chart.config.data.datasets.map(dataset => dataset.label)).toEqual([
      'EV SoC (%)', 'Buy price', 'Sell price',
    ]);
    expect(popupCanvas._chart.config.options.scales.y2.title.text).toBe('c€/kWh');
    expect(popupCanvas._chart.config.options.plugins.legend.display).toBe(true);
    popupCanvas.remove();

    const evTabCanvas = document.createElement('canvas');
    document.body.append(evTabCanvas);
    drawEvSocChartTab(evTabCanvas, rows, { currentSocPercent: 40 });
    expect(evTabCanvas._chart.config.data.datasets.map(dataset => dataset.label)).toEqual(['EV SoC (%)']);
    expect(evTabCanvas._chart.config.options.scales.y2).toBeUndefined();
    evTabCanvas.remove();
  });
});

describe('getPriceStripColor', () => {
  it('uses a flat blue when the buy price is negative (paid to consume)', () => {
    expect(getPriceStripColor(-0.1, -3)).toBe('rgb(37, 99, 235)');
    expect(getPriceStripColor(-10, -8)).toBe('rgb(37, 99, 235)');
    expect(getPriceStripColor(-20, -12)).toBe('rgb(37, 99, 235)');
  });

  it('uses a flat violet when only the sell price is negative (injection costs money)', () => {
    expect(getPriceStripColor(8, -0.1)).toBe('rgb(124, 58, 237)');
    expect(getPriceStripColor(5, -10)).toBe('rgb(124, 58, 237)');
    expect(getPriceStripColor(2, -20)).toBe('rgb(124, 58, 237)');
  });

  it('anchors hues at band centers along the positive scale', () => {
    expect(getPriceStripColor(0, 2)).toBe('rgb(187, 247, 208)');
    expect(getPriceStripColor(12.5, 2)).toBe('rgb(34, 197, 94)');
    expect(getPriceStripColor(17.5, 2)).toBe('rgb(234, 179, 8)');
    expect(getPriceStripColor(22.5, 2)).toBe('rgb(249, 115, 22)');
    expect(getPriceStripColor(27.5, 2)).toBe('rgb(220, 38, 38)');
    expect(getPriceStripColor(40, 2)).toBe('rgb(127, 29, 29)');
    expect(getPriceStripColor(90, 2)).toBe('rgb(127, 29, 29)');
  });

  it('keeps neighbouring positive prices near-identical', () => {
    expect(getPriceStripColor(9.9, 2)).toBe('rgb(81, 208, 119)');
    expect(getPriceStripColor(10.1, 2)).toBe('rgb(78, 207, 117)');
    expect(getPriceStripColor(24.9, 2)).toBe('rgb(236, 83, 33)');
    expect(getPriceStripColor(25.1, 2)).toBe('rgb(234, 80, 33)');
  });

  it('falls back to the positive scale when the sell price is missing', () => {
    expect(getPriceStripColor(10)).toBe('rgb(80, 207, 118)');
    expect(getPriceStripColor(10, null)).toBe('rgb(80, 207, 118)');
  });

  it('treats invalid buy prices as neutral', () => {
    expect(getPriceStripColor(null, 2)).toBe('rgb(226, 232, 240)');
    expect(getPriceStripColor(Number.NaN, 2)).toBe('rgb(226, 232, 240)');
  });
});

describe('aggregateLoadPvBuckets', () => {
  it('keeps original hourly load and pv totals when adjusted slots are present', () => {
    const buckets = aggregateLoadPvBuckets([
      {
        timestampMs: Date.parse('2099-01-01T10:00:00.000Z'),
        load: 150,
        originalLoad: 100,
        pv: 20,
      },
      {
        timestampMs: Date.parse('2099-01-01T10:15:00.000Z'),
        load: 100,
        pv: 0,
        originalPv: 30,
      },
      {
        timestampMs: Date.parse('2099-01-01T10:30:00.000Z'),
        load: 100,
        pv: 10,
      },
      {
        timestampMs: Date.parse('2099-01-01T10:45:00.000Z'),
        load: 100,
        pv: 10,
      },
    ], 15);

    expect(buckets).toHaveLength(1);
    expect(buckets[0]).toMatchObject({
      hasOriginalLoad: true,
      hasOriginalPv: true,
    });
    expect(buckets[0].loadKWh).toBeCloseTo(0.1125);
    expect(buckets[0].originalLoadKWh).toBeCloseTo(0.1);
    expect(buckets[0].pvKWh).toBeCloseTo(0.01);
    expect(buckets[0].originalPvKWh).toBeCloseTo(0.0175);
  });
});
