/**
 * Fetch published Dutch day-ahead prices when the normal HA/API price push
 * does not cover the current day-ahead planning window. ENTSO-E is preferred
 * when EpexPredictor's token is available; Energy-Charts is the public
 * fallback. These are published market prices, not EpexPredictor forecasts.
 */

import { getEntsoeApiKey } from '../env.ts';
import type { Data, TimeSeries } from '../types.ts';
import { fetchWithTimeout } from '../../lib/fetch-utils.ts';
import { toAllInExportPrices, toAllInImportPrices } from './all-in-prices.ts';
import { loadData, saveData } from './data-store.ts';
import { loadSettings } from './settings-store.ts';

const TIME_ZONE = 'Europe/Amsterdam';
const SLOT_MS = 15 * 60_000;
const REQUEST_TIMEOUT_MS = 20_000;
const NL_EIC = '10YNL----------L';

interface MarketPoint {
  timestampMs: number;
  eurPerMWh: number;
}

interface EnergyChartsResponse {
  unix_seconds?: unknown;
  price?: unknown;
  unit?: unknown;
  license_info?: unknown;
}

const amsterdamPartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function zonedParts(timestampMs: number): Record<string, number> {
  return Object.fromEntries(amsterdamPartsFormatter.formatToParts(timestampMs)
    .filter(part => part.type !== 'literal')
    .map(part => [part.type, Number(part.value)]));
}

function localDateKey(timestampMs: number): string {
  const p = zonedParts(timestampMs);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

function addLocalDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

/** Convert an Amsterdam wall-clock midnight into its unambiguous UTC instant. */
function localMidnightMs(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number);
  const wallAsUtc = Date.UTC(year, month - 1, day);
  let guess = wallAsUtc;
  for (let i = 0; i < 4; i += 1) {
    const p = zonedParts(guess);
    const represented = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    guess = wallAsUtc - (represented - guess);
  }
  return guess;
}

function getPriceWindow(nowMs: number, data: Data): { startMs: number; endMs: number } {
  const nowParts = zonedParts(nowMs);
  const today = localDateKey(nowMs);
  // Match OptiVolt's day-ahead rule: before 13:00, plan through tonight;
  // after 13:00, tomorrow's published auction prices should be available.
  const endDate = addLocalDays(today, nowParts.hour < 13 ? 1 : 2);
  const normalStartMs = localMidnightMs(addLocalDays(today, -1));
  const existingEnds = [seriesEndMs(data.importPriceBase), seriesEndMs(data.exportPriceBase)]
    .filter(Number.isFinite);
  const earliestEndMs = existingEnds.length ? Math.min(...existingEnds) : normalStartMs;
  const recoveryStartMs = earliestEndMs < normalStartMs
    ? localMidnightMs(localDateKey(earliestEndMs - SLOT_MS))
    : normalStartMs;
  const oldestAllowedMs = localMidnightMs(addLocalDays(today, -14));
  return {
    startMs: Math.max(oldestAllowedMs, Math.min(normalStartMs, recoveryStartMs)),
    endMs: localMidnightMs(endDate),
  };
}

function seriesEndMs(series?: TimeSeries): number {
  if (!series) return Number.NEGATIVE_INFINITY;
  const start = Date.parse(series.start);
  return Number.isFinite(start)
    ? start + series.values.length * (series.step ?? 15) * 60_000
    : Number.NEGATIVE_INFINITY;
}

function hasFiniteCoverage(series: TimeSeries | undefined, startMs: number, endMs: number): boolean {
  if (!series || !Array.isArray(series.values)) return false;
  const seriesStartMs = Date.parse(series.start);
  const stepMs = (series.step ?? 15) * 60_000;
  if (!Number.isFinite(seriesStartMs) || stepMs !== SLOT_MS || seriesStartMs > startMs || seriesEndMs(series) < endMs) return false;
  const firstIndex = Math.max(0, Math.floor((startMs - seriesStartMs) / stepMs));
  const lastIndex = Math.ceil((endMs - seriesStartMs) / stepMs);
  for (let i = firstIndex; i < lastIndex; i += 1) {
    if (!Number.isFinite(series.values[i])) return false;
  }
  return true;
}

function readXmlTag(xml: string, tag: string): string | undefined {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`<(?:(?:[\\w.-]+):)?${escaped}\\b[^>]*>([\\s\\S]*?)<\\/(?:(?:[\\w.-]+):)?${escaped}\\s*>`).exec(xml);
  return match?.[1]?.trim();
}

function parseEntsoePrices(xml: string): MarketPoint[] {
  const points: MarketPoint[] = [];
  const timeSeries = xml.match(/<(?:[\w.-]+:)?TimeSeries\b[^>]*>[\s\S]*?<\/(?:[\w.-]+:)?TimeSeries\s*>/g) ?? [];
  for (const series of timeSeries) {
    const periods = series.match(/<(?:[\w.-]+:)?Period\b[^>]*>[\s\S]*?<\/(?:[\w.-]+:)?Period\s*>/g) ?? [];
    for (const period of periods) {
      const start = Date.parse(readXmlTag(period, 'start') ?? '');
      const resolution = readXmlTag(period, 'resolution');
      const minutes = /^PT(\d+)M$/.exec(resolution ?? '');
      if (!Number.isFinite(start) || !minutes) continue;
      const stepMinutes = Number(minutes[1]);
      if (stepMinutes !== 15 && stepMinutes !== 60) continue;
      const pointXml = period.match(/<(?:[\w.-]+:)?Point\b[^>]*>[\s\S]*?<\/(?:[\w.-]+:)?Point\s*>/g) ?? [];
      for (const item of pointXml) {
        const position = Number(readXmlTag(item, 'position'));
        const price = Number(readXmlTag(item, 'price.amount'));
        if (!Number.isInteger(position) || position < 1 || !Number.isFinite(price)) continue;
        const pointStart = start + (position - 1) * stepMinutes * 60_000;
        for (let offset = 0; offset < stepMinutes; offset += 15) {
          points.push({ timestampMs: pointStart + offset * 60_000, eurPerMWh: price });
        }
      }
    }
  }
  return points.sort((a, b) => a.timestampMs - b.timestampMs);
}

async function fetchEntsoePrices(startMs: number, endMs: number, apiKey: string): Promise<MarketPoint[]> {
  const entsoeTimestamp = (timestampMs: number) => {
    const date = new Date(timestampMs);
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}`;
  };
  const params = new URLSearchParams({
    securityToken: apiKey,
    documentType: 'A44',
    in_Domain: NL_EIC,
    out_Domain: NL_EIC,
    periodStart: entsoeTimestamp(startMs),
    periodEnd: entsoeTimestamp(endMs),
  });
  const response = await fetchWithTimeout(`https://web-api.tp.entsoe.eu/api?${params}`, {}, {
    timeoutMs: REQUEST_TIMEOUT_MS,
    label: 'ENTSO-E published-price request',
  });
  const xml = await response.text();
  if (!response.ok) throw new Error(`ENTSO-E returned status ${response.status}`);
  const points = parseEntsoePrices(xml);
  if (points.length === 0) throw new Error('ENTSO-E returned no published NL day-ahead prices');
  return points;
}

async function fetchEnergyChartsPrices(startMs: number, endMs: number): Promise<{ points: MarketPoint[]; licenseInfo: string }> {
  const params = new URLSearchParams({
    bzn: 'NL',
    start: new Date(startMs).toISOString(),
    end: new Date(endMs).toISOString(),
  });
  const response = await fetchWithTimeout(`https://api.energy-charts.info/price?${params}`, {
    headers: { accept: 'application/json' },
  }, { timeoutMs: REQUEST_TIMEOUT_MS, label: 'Energy-Charts published-price request' });
  if (!response.ok) throw new Error(`Energy-Charts returned status ${response.status}`);
  const payload = await response.json() as EnergyChartsResponse;
  const priceValues = payload.price;
  if (!Array.isArray(payload.unix_seconds) || !Array.isArray(priceValues)
    || payload.unix_seconds.length !== priceValues.length
    || typeof payload.unit !== 'string' || payload.unit.replaceAll(' ', '') !== 'EUR/MWh'
    || typeof payload.license_info !== 'string' || payload.license_info.trim() === '') {
    throw new Error('Energy-Charts returned an unsupported price response');
  }
  const rawPoints = payload.unix_seconds.map((rawTime, index) => {
    const timestamp = Number(rawTime);
    const price = Number(priceValues[index]);
    if (!Number.isFinite(timestamp) || !Number.isFinite(price)) return null;
    return { timestampMs: timestamp * 1000, eurPerMWh: price };
  }).filter((point): point is MarketPoint => point !== null).sort((a, b) => a.timestampMs - b.timestampMs);
  if (rawPoints.length === 0) throw new Error('Energy-Charts returned no published NL day-ahead prices');

  const intervals = rawPoints.slice(1).map((point, index) => point.timestampMs - rawPoints[index].timestampMs)
    .filter(delta => delta > 0);
  const sourceStepMs = Math.min(...intervals);
  if (sourceStepMs !== SLOT_MS && sourceStepMs !== 60 * 60_000) {
    throw new Error('Energy-Charts returned an unsupported market interval');
  }
  const points: MarketPoint[] = [];
  for (let i = 0; i < rawPoints.length; i += 1) {
    const point = rawPoints[i];
    if (i > 0 && point.timestampMs - rawPoints[i - 1].timestampMs !== sourceStepMs) {
      throw new Error('Energy-Charts returned an incomplete or discontinuous price series');
    }
    const repeat = sourceStepMs / SLOT_MS;
    for (let slot = 0; slot < repeat; slot += 1) {
      points.push({ timestampMs: point.timestampMs + slot * SLOT_MS, eurPerMWh: point.eurPerMWh });
    }
  }
  return { points, licenseInfo: payload.license_info };
}

function pointsToQuarterSeries(points: MarketPoint[]): TimeSeries {
  const filtered = points.filter(point => Number.isFinite(point.timestampMs) && Number.isFinite(point.eurPerMWh));
  if (filtered.length === 0) throw new Error('No usable published EPEX prices');
  const values = new Map<number, number>();
  for (const point of filtered) {
    const timestampMs = Math.floor(point.timestampMs / SLOT_MS) * SLOT_MS;
    // EUR/MWh -> c€/kWh; OptiVolt applies the configured taxes and fees after this.
    values.set(timestampMs, point.eurPerMWh / 10);
  }
  const timestamps = [...values.keys()].sort((a, b) => a - b);
  const startMs = timestamps[0];
  const endMs = timestamps.at(-1)!;
  const quarterValues: number[] = [];
  for (let timestamp = startMs; timestamp <= endMs; timestamp += SLOT_MS) {
    const value = values.get(timestamp);
    if (value === undefined) throw new Error('Published EPEX series contains a missing quarter-hour');
    quarterValues.push(value);
  }
  return { start: new Date(startMs).toISOString(), step: 15, values: quarterValues };
}

function mergeExistingWithPublished(existing: TimeSeries | undefined, published: TimeSeries): TimeSeries {
  if (!existing || (existing.step ?? 15) !== 15) return published;
  const oldStart = Date.parse(existing.start);
  const newStart = Date.parse(published.start);
  if (!Number.isFinite(oldStart) || !Number.isFinite(newStart)) return published;
  const startMs = Math.min(oldStart, newStart);
  const endMs = Math.max(seriesEndMs(existing), seriesEndMs(published));
  const count = Math.ceil((endMs - startMs) / SLOT_MS);
  const values = Array<number>(count).fill(Number.NaN);
  const place = (series: TimeSeries, overwrite: boolean) => {
    const seriesStart = Date.parse(series.start);
    for (let i = 0; i < series.values.length; i += 1) {
      const timestamp = seriesStart + i * SLOT_MS;
      const index = Math.round((timestamp - startMs) / SLOT_MS);
      const value = series.values[i];
      if (index >= 0 && index < values.length && Number.isFinite(value)
        && (overwrite || !Number.isFinite(values[index]))) values[index] = value;
    }
  };
  place(published, false);
  // Preserve the Frank/HA push wherever it already supplied a valid value.
  place(existing, true);
  if (values.some(value => !Number.isFinite(value))) {
    throw new Error('Published-price merge would leave missing quarter-hours; existing history was not changed');
  }
  return { start: new Date(startMs).toISOString(), step: 15, values };
}

let lastAttemptAtMs = 0;
const RETRY_COOLDOWN_MS = 15 * 60_000;

/** Fill price coverage gaps using published market prices; never writes to Victron. */
export async function refreshPublishedPriceFallback(nowMs = Date.now()): Promise<void> {
  const settings = await loadSettings();
  if (settings.dataSources.prices !== 'api') return;
  const data = await loadData();
  const { startMs, endMs } = getPriceWindow(nowMs, data);
  if (hasFiniteCoverage(data.importPriceBase, startMs, endMs)
    && hasFiniteCoverage(data.exportPriceBase, startMs, endMs)) return;
  if (nowMs - lastAttemptAtMs < RETRY_COOLDOWN_MS) return;
  lastAttemptAtMs = nowMs;

  const entsoeKey = getEntsoeApiKey();
  let published: TimeSeries | undefined;
  let importPriceBase: TimeSeries | undefined;
  let exportPriceBase: TimeSeries | undefined;
  let source: 'ENTSO-E' | 'Energy-Charts' | undefined;
  let sourceLicense: string | undefined;
  const tryMerge = (series: TimeSeries) => ({
    mergedImport: mergeExistingWithPublished(data.importPriceBase, series),
    mergedExport: mergeExistingWithPublished(data.exportPriceBase, series),
  });
  if (entsoeKey) {
    try {
      published = pointsToQuarterSeries(await fetchEntsoePrices(startMs, endMs, entsoeKey));
      ({ mergedImport: importPriceBase, mergedExport: exportPriceBase } = tryMerge(published));
      source = 'ENTSO-E';
    } catch (entsoeError) {
      console.warn('[price-fallback] ENTSO-E data was unavailable or incomplete; trying Energy-Charts:', entsoeError instanceof Error ? entsoeError.message : String(entsoeError));
      published = undefined;
    }
  }
  if (!published) {
    const energyChartsFeed = await fetchEnergyChartsPrices(startMs, endMs);
    published = pointsToQuarterSeries(energyChartsFeed.points);
    ({ mergedImport: importPriceBase, mergedExport: exportPriceBase } = tryMerge(published));
    source = 'Energy-Charts';
    sourceLicense = energyChartsFeed.licenseInfo;
  }
  if (!importPriceBase || !exportPriceBase || !source) return;
  if (JSON.stringify(importPriceBase) === JSON.stringify(data.importPriceBase)
    && JSON.stringify(exportPriceBase) === JSON.stringify(data.exportPriceBase)) return;

  const nextData: Data = {
    ...data,
    importPriceBase,
    exportPriceBase,
    importPrice: toAllInImportPrices(importPriceBase, settings),
    exportPrice: toAllInExportPrices(exportPriceBase, settings),
  };
  await saveData(nextData);
  console.log('[price-fallback] merged published NL day-ahead prices', {
    source,
    start: published.start,
    slots: published.values.length,
    license: source === 'Energy-Charts' ? sourceLicense : 'ENTSO-E Transparency Platform',
  });
}
