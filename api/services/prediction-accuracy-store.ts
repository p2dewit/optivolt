import path from 'node:path';
import { resolveDataDir, readJson, writeJson } from './json-store.ts';

const STORE_PATH = path.join(resolveDataDir(), 'prediction-accuracy.json');
const MAX_RECENT_POINTS = 1000;

export interface AccuracyPoint {
  time: number;
  actual: number | null;
  predicted: number | null;
}

export interface PredictionAccuracySeries {
  recent: AccuracyPoint[];
  updatedAt: string;
  accuracyCoverage?: { availableCount: number; totalCount: number };
}

export interface PredictionAccuracySnapshot {
  load: PredictionAccuracySeries | null;
  pv: PredictionAccuracySeries | null;
}

type AccuracyUpdate = {
  load?: { recent: unknown; accuracyCoverage?: unknown } | null;
  pv?: { recent: unknown } | null;
};

let updateQueue: Promise<void> = Promise.resolve();

function emptySnapshot(): PredictionAccuracySnapshot {
  return { load: null, pv: null };
}

function cleanPoints(value: unknown): AccuracyPoint[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((point): point is Record<string, unknown> => !!point && typeof point === 'object')
    .filter(point => typeof point.time === 'number' && Number.isFinite(point.time))
    .map(point => ({
      time: Number(point.time),
      actual: typeof point.actual === 'number' && Number.isFinite(point.actual) ? point.actual : null,
      predicted: typeof point.predicted === 'number' && Number.isFinite(point.predicted) ? point.predicted : null,
    }))
    .sort((a, b) => a.time - b.time)
    .slice(-MAX_RECENT_POINTS);
}

function cleanCoverage(value: unknown): { availableCount: number; totalCount: number } | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const coverage = value as Record<string, unknown>;
  if (
    typeof coverage.availableCount !== 'number' || !Number.isFinite(coverage.availableCount) ||
    typeof coverage.totalCount !== 'number' || !Number.isFinite(coverage.totalCount)
  ) return undefined;
  return {
    availableCount: Math.max(0, Number(coverage.availableCount)),
    totalCount: Math.max(0, Number(coverage.totalCount)),
  };
}

async function readSnapshot(): Promise<PredictionAccuracySnapshot> {
  try {
    const raw = await readJson<Partial<PredictionAccuracySnapshot>>(STORE_PATH);
    const normalizeSeries = (series: unknown, includeCoverage: boolean): PredictionAccuracySeries | null => {
      if (!series || typeof series !== 'object') return null;
      const value = series as Record<string, unknown>;
      const updatedAt = typeof value.updatedAt === 'string' ? value.updatedAt : '';
      if (!updatedAt) return null;
      return {
        recent: cleanPoints(value.recent),
        updatedAt,
        ...(includeCoverage ? { accuracyCoverage: cleanCoverage(value.accuracyCoverage) } : {}),
      };
    };
    return {
      load: normalizeSeries(raw.load, true),
      pv: normalizeSeries(raw.pv, false),
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptySnapshot();
    throw error;
  }
}

export async function getPredictionAccuracySnapshot(): Promise<PredictionAccuracySnapshot> {
  return readSnapshot();
}

/** Save only the series returned by this run, preserving the other chart's last result. */
export async function savePredictionAccuracy(update: AccuracyUpdate): Promise<void> {
  const save = async () => {
    const snapshot = await readSnapshot();
    const updatedAt = new Date().toISOString();
    if (update.load) {
      snapshot.load = {
        recent: cleanPoints(update.load.recent),
        updatedAt,
        accuracyCoverage: cleanCoverage(update.load.accuracyCoverage),
      };
    }
    if (update.pv) {
      snapshot.pv = { recent: cleanPoints(update.pv.recent), updatedAt };
    }
    await writeJson(STORE_PATH, snapshot);
  };

  const current = updateQueue.then(save, save);
  updateQueue = current.then(() => undefined, () => undefined);
  return current;
}
