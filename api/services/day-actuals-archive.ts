import fs from 'node:fs/promises';
import path from 'node:path';
import { readJson, resolveDataDir, writeJson } from './json-store.ts';
import { getDayActuals } from './day-actuals-service.ts';
import { loadSettings } from './settings-store.ts';

type DayActuals = Awaited<ReturnType<typeof getDayActuals>>;

const archiveDir = () => path.join(resolveDataDir(), 'day-actuals');
const archivePath = (dateKey: string) => path.join(archiveDir(), `${dateKey}.json`);
let queue: Promise<unknown> = Promise.resolve();

function pricedMinutes(
  row: DayActuals['rows'][number],
  flowKey: 'imp' | 'exp',
  pricedKey: 'pricedImportMinutes' | 'pricedExportMinutes',
  missingKey: 'missingImportPriceMinutes' | 'missingExportPriceMinutes',
): number {
  const explicit = Number(row[pricedKey]);
  if (Number.isFinite(explicit)) return explicit;
  if (!(Number(row[flowKey]) > 0)) return 0;
  return Math.max(0, (Number(row.gridObservedMinutes) || 0) - (Number(row[missingKey]) || 0));
}

async function readDay(dateKey: string): Promise<(DayActuals & { priceDisplayVersion?: number }) | null> {
  try {
    return await readJson<DayActuals & { priceDisplayVersion?: number }>(archivePath(dateKey));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

function mergeDay(previous: (DayActuals & { priceDisplayVersion?: number }) | undefined, incoming: DayActuals & { priceDisplayVersion?: number }, settings?: Awaited<ReturnType<typeof loadSettings>>): DayActuals & { priceDisplayVersion: number } {
  if (!previous) return { ...incoming, priceDisplayVersion: 2 };
  const oldRows = new Map(previous.rows.map(row => [row.timestampMs, row]));
  const rows = incoming.rows.map(row => {
    const old = oldRows.get(row.timestampMs);
    if (!old) return row;
    const merged = { ...old, ...row };
    // Keep the recorded strategy when refreshing archived sensor/price data;
    // historic reconstruction has no reliable way to infer it.
    merged.strategy = row.strategy ?? old.strategy ?? null;
    const oldGrid = Number(old.gridObservedMinutes) || 0;
    const newGrid = Number(row.gridObservedMinutes) || 0;
    if (newGrid < oldGrid) {
      merged.importCost_cents = old.importCost_cents;
      merged.exportCost_cents = old.exportCost_cents;
      merged.gridObservedMinutes = old.gridObservedMinutes;
      merged.missingImportPriceMinutes = old.missingImportPriceMinutes;
      merged.missingExportPriceMinutes = old.missingExportPriceMinutes;
      merged.pricedImportMinutes = old.pricedImportMinutes;
      merged.pricedExportMinutes = old.pricedExportMinutes;
      merged.ic = old.ic;
      merged.ec = old.ec;
    }
    const oldPricedImport = pricedMinutes(old, 'imp', 'pricedImportMinutes', 'missingImportPriceMinutes');
    const newPricedImport = pricedMinutes(row, 'imp', 'pricedImportMinutes', 'missingImportPriceMinutes');
    if (newPricedImport < oldPricedImport) {
      merged.importCost_cents = old.importCost_cents;
      merged.missingImportPriceMinutes = old.missingImportPriceMinutes;
      merged.pricedImportMinutes = oldPricedImport;
      if (old.ic !== null && old.ic !== undefined) merged.ic = old.ic;
    }
    const oldPricedExport = pricedMinutes(old, 'exp', 'pricedExportMinutes', 'missingExportPriceMinutes');
    const newPricedExport = pricedMinutes(row, 'exp', 'pricedExportMinutes', 'missingExportPriceMinutes');
    if (newPricedExport < oldPricedExport) {
      merged.exportCost_cents = old.exportCost_cents;
      merged.missingExportPriceMinutes = old.missingExportPriceMinutes;
      merged.pricedExportMinutes = oldPricedExport;
      if (old.ec !== null && old.ec !== undefined) merged.ec = old.ec;
    }
    if ((Number(row.batteryObservedMinutes) || 0) < (Number(old.batteryObservedMinutes) || 0)) {
      merged.batteryWearCost_cents = old.batteryWearCost_cents;
      merged.batteryObservedMinutes = old.batteryObservedMinutes;
    }
    // A late update may lose one GX PV sensor after it becomes unavailable.
    // Keep a previously complete flow row instead of replacing it with a
    // partial PV sum; brand-new rows still retain whatever partial flows we
    // can calculate from the sensors that remain available.
    if ((Number(row.pvObservedMinutes) || 0) < (Number(old.pvObservedMinutes) || 0)) {
      for (const key of ['load', 'pv', 'imp', 'exp', 'pv2l', 'pv2b', 'pv2g', 'b2l', 'b2g', 'g2l', 'g2b', 'g2ev', 'pv2ev', 'b2ev'] as const) merged[key] = old[key];
      merged.observedMinutes = old.observedMinutes;
      merged.pvObservedMinutes = old.pvObservedMinutes;
      merged.missing = old.missing;
    }
    if ((Number(row.observedMinutes) || 0) < (Number(old.observedMinutes) || 0)) {
      for (const key of ['load', 'pv', 'imp', 'exp', 'pv2l', 'pv2b', 'pv2g', 'b2l', 'b2g', 'g2l', 'g2b', 'g2ev', 'pv2ev', 'b2ev'] as const) merged[key] = old[key];
      merged.observedMinutes = old.observedMinutes;
      merged.pvObservedMinutes = old.pvObservedMinutes;
      merged.missing = old.missing;
    }
    // Older archives stored tooltip prices after the day-total tax switch had
    // removed energy tax. Restore the display-price component once when a
    // refreshed row has no replacement price. Monetary totals remain archived
    // as originally calculated.
    if (previous.priceDisplayVersion !== 2 && settings && !settings.includeEnergyTaxInDayTotals) {
      const taxCentsIncludingVat = settings.energyTax_eur_per_kWh * 100 * (1 + settings.vat_percent / 100);
      if (row.ic === null && Number.isFinite(Number(old.ic))) merged.ic = Number(old.ic) + taxCentsIncludingVat;
      if (row.ec === null && settings.netMetering && Number.isFinite(Number(old.ec))) merged.ec = Number(old.ec) + taxCentsIncludingVat;
    }
    return merged;
  });
  const quality = { ...incoming.quality };
  quality.gridObservedMs = rows.reduce((sum, row) => sum + (Number(row.gridObservedMinutes) || 0) * 60_000, 0);
  quality.batteryObservedMs = rows.reduce((sum, row) => sum + (Number(row.batteryObservedMinutes) || 0) * 60_000, 0);
  quality.pvObservedMs = rows.reduce((sum, row) => sum + (Number(row.pvObservedMinutes) || 0) * 60_000, 0);
  quality.chartObservedMs = rows.reduce((sum, row) => sum + (Number(row.observedMinutes) || 0) * 60_000, 0);
  quality.missingGridMs = Math.max(0, quality.expectedMs - quality.gridObservedMs);
  quality.missingBatteryMs = Math.max(0, quality.expectedMs - quality.batteryObservedMs);
  quality.missingPvMs = Math.max(0, quality.expectedMs - quality.pvObservedMs);
  quality.missingImportPriceMs = rows.reduce((sum, row) => sum + (Number(row.missingImportPriceMinutes) || 0) * 60_000, 0);
  quality.missingExportPriceMs = rows.reduce((sum, row) => sum + (Number(row.missingExportPriceMinutes) || 0) * 60_000, 0);
  quality.pricedImportMs = rows.reduce((sum, row) => sum + (Number(row.pricedImportMinutes) || 0) * 60_000, 0);
  quality.pricedExportMs = rows.reduce((sum, row) => sum + (Number(row.pricedExportMinutes) || 0) * 60_000, 0);
  const totals = rows.reduce((sum, row) => ({
    costs_cents: sum.costs_cents + (Number(row.importCost_cents) || 0),
    revenue_cents: sum.revenue_cents + (Number(row.exportCost_cents) || 0),
    batteryCosts_cents: sum.batteryCosts_cents + (Number(row.batteryWearCost_cents) || 0),
  }), { costs_cents: 0, revenue_cents: 0, batteryCosts_cents: 0 });
  // A gap should mark the total as partial, not erase all known priced energy.
  const costs = quality.gridObservedMs > 0
    && (quality.missingImportPriceMs === 0 || quality.pricedImportMs > 0) ? totals.costs_cents : null;
  const revenue = quality.gridObservedMs > 0
    && (quality.missingExportPriceMs === 0 || quality.pricedExportMs > 0) ? totals.revenue_cents : null;
  const batteryCosts = quality.batteryObservedMs > 0 ? totals.batteryCosts_cents : null;
  return { ...incoming, priceDisplayVersion: 2, rows, quality, totals: {
    costs_cents: costs, revenue_cents: revenue, batteryCosts_cents: batteryCosts,
    result_cents: costs === null || revenue === null || batteryCosts === null ? null : revenue - costs - batteryCosts,
  } };
}

/** Apply meter corrections to a response copy while keeping the archived day raw. */
function correctDayActualsForDisplay(payload: DayActuals, importFactor: number, exportFactor: number): DayActuals {
  let cumulativeNetCents = 0;
  const importFlowKeys = ['imp', 'g2l', 'g2b', 'g2ev'] as const;
  const exportFlowKeys = ['exp', 'pv2g', 'b2g'] as const;
  const rows = payload.rows.map(row => {
    const displayed = { ...row };
    for (const key of importFlowKeys) {
      const value = row[key];
      if (typeof value === 'number' && Number.isFinite(value)) displayed[key] = value * importFactor;
    }
    for (const key of exportFlowKeys) {
      const value = row[key];
      if (typeof value === 'number' && Number.isFinite(value)) displayed[key] = value * exportFactor;
    }
    if (typeof row.importCost_cents === 'number' && Number.isFinite(row.importCost_cents)) {
      displayed.importCost_cents = row.importCost_cents * importFactor;
    }
    if (typeof row.exportCost_cents === 'number' && Number.isFinite(row.exportCost_cents)) {
      displayed.exportCost_cents = row.exportCost_cents * exportFactor;
    }
    cumulativeNetCents += (Number(displayed.exportCost_cents) || 0)
      - (Number(displayed.importCost_cents) || 0)
      - (Number(displayed.batteryWearCost_cents) || 0);
    displayed.cumulativeNetCents = cumulativeNetCents;
    return displayed;
  });
  const costs = payload.totals.costs_cents === null ? null : payload.totals.costs_cents * importFactor;
  const revenue = payload.totals.revenue_cents === null ? null : payload.totals.revenue_cents * exportFactor;
  const batteryCosts = payload.totals.batteryCosts_cents;
  return {
    ...payload,
    rows,
    totals: {
      costs_cents: costs,
      revenue_cents: revenue,
      batteryCosts_cents: batteryCosts,
      result_cents: costs === null || revenue === null || batteryCosts === null
        ? null
        : revenue - costs - batteryCosts,
    },
  };
}

export async function storeDayActuals(payload: DayActuals): Promise<DayActuals> {
  const operation = queue.then(async () => {
    const previous = await readDay(payload.dateKey);
    const settings = previous && previous.priceDisplayVersion !== 2 ? await loadSettings() : undefined;
    const merged = mergeDay(previous ?? undefined, payload, settings);
    if (merged.rows.some(row => (Number(row.gridObservedMinutes) || 0) > 0 || (Number(row.batteryObservedMinutes) || 0) > 0 || (Number(row.observedMinutes) || 0) > 0)) {
      await writeJson(archivePath(payload.dateKey), merged);
    }
    return merged;
  });
  queue = operation.then(() => undefined, () => undefined);
  return operation;
}

export async function getDayActualsRange(): Promise<{ minDate: string | null; maxDate: string | null }> {
  let names: string[];
  try { names = await fs.readdir(archiveDir()); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { minDate: null, maxDate: null };
    throw error;
  }
  const dates = names.map(name => name.match(/^(\d{4}-\d{2}-\d{2})\.json$/)?.[1]).filter((date): date is string => !!date).sort();
  return { minDate: dates[0] ?? null, maxDate: dates.at(-1) ?? null };
}

export async function readArchivedDayActuals(dateKey: string): Promise<DayActuals | null> {
  return readDay(dateKey);
}

export async function fetchAndStoreDayActuals(now = new Date(), dateKey?: string): Promise<DayActuals> {
  const fetched = await getDayActuals(now, dateKey);
  if (fetched.isFuture) return fetched;
  const settings = await loadSettings();
  const currentDateKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: fetched.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  if (fetched.dateKey === currentDateKey) {
    const activeQuarterMs = Math.floor(now.getTime() / (15 * 60_000)) * (15 * 60_000);
    const activeRow = fetched.rows.find(row => row.timestampMs === activeQuarterMs);
    if (activeRow) activeRow.strategy = settings.strategy;
  }
  const storedRaw = await storeDayActuals(fetched);
  return correctDayActualsForDisplay(
    storedRaw,
    settings.gridImportCorrectionFactor,
    settings.gridExportCorrectionFactor,
  );
}

/** Bootstrap the current day and recent HA-retained history, then keep today's archive current. */
export function startDayActualsArchive(): void {
  let collectingToday = false;
  let backfill: Promise<void> | null = null;
  let backfillDone = false;
  let boundaryRefreshDateKey: string | null = null;
  let boundaryRefreshAttemptDateKey: string | null = null;
  let boundaryRefreshAttempts = 0;
  const collect = async () => {
    if (collectingToday) return;
    collectingToday = true;
    try {
      const today = await fetchAndStoreDayActuals();
      const now = new Date();
      const localParts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
        timeZone: today.timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(now).filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)]));
      const minutesSinceMidnight = Number(localParts.hour) * 60 + Number(localParts.minute);
      if (boundaryRefreshAttemptDateKey !== today.dateKey) {
        boundaryRefreshAttemptDateKey = today.dateKey;
        boundaryRefreshAttempts = 0;
      }
      if (minutesSinceMidnight >= 10 && boundaryRefreshDateKey !== today.dateKey && boundaryRefreshAttempts < 6) {
        boundaryRefreshAttempts += 1;
        const previousDay = new Date(`${today.dateKey}T12:00:00Z`);
        previousDay.setUTCDate(previousDay.getUTCDate() - 1);
        const previousDateKey = previousDay.toISOString().slice(0, 10);
        try {
          const refreshed = await fetchAndStoreDayActuals(now, previousDateKey);
          const finalSlotStart = Math.floor((Date.parse(refreshed.end) - 1) / (15 * 60_000)) * (15 * 60_000);
          const finalSlot = refreshed.rows.find(row => row.timestampMs === finalSlotStart);
          const finalSlotComplete = Number(finalSlot?.gridObservedMinutes) >= 15
            && Number(finalSlot?.batteryObservedMinutes) >= 15;
          if (finalSlotComplete) {
            boundaryRefreshDateKey = today.dateKey;
          } else if (boundaryRefreshAttempts >= 6) {
            console.warn(`[day-actuals] ${previousDateKey} final slot remains incomplete after ${boundaryRefreshAttempts} refresh attempts`);
          }
        } catch (error) {
          console.warn(`[day-actuals] could not finalize ${previousDateKey}:`, error instanceof Error ? error.message : String(error));
          boundaryRefreshAttempts -= 1;
        }
      }
      if (!backfill && !backfillDone) {
        backfill = (async () => {
          const base = new Date(`${today.dateKey}T12:00:00Z`);
          for (let ago = 1; ago <= 9; ago += 1) {
            const day = new Date(base);
            day.setUTCDate(day.getUTCDate() - ago);
            const key = day.toISOString().slice(0, 10);
            const archived = await readArchivedDayActuals(key);
            const pricesIncomplete = archived?.rows.some(row => !Number.isFinite(row.ic) || !Number.isFinite(row.ec));
            if (!archived || pricesIncomplete) {
              try { await fetchAndStoreDayActuals(new Date(), key); }
              catch (error) { console.warn(`[day-actuals] could not backfill ${key}:`, error instanceof Error ? error.message : String(error)); }
            }
          }
        })().finally(() => { backfill = null; backfillDone = true; });
      }
    } catch (error) {
      console.warn('[day-actuals] archive collection failed:', error instanceof Error ? error.message : String(error));
    } finally { collectingToday = false; }
  };
  void collect();
  setInterval(() => { void collect(); }, 5 * 60_000).unref();
}
