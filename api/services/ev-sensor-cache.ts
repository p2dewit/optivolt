import path from 'node:path';
import { resolveDataDir, readJson, writeJson } from './json-store.ts';

const CACHE_PATH = path.join(resolveDataDir(), 'ev-sensor-last-valid.json');
const MAX_CACHE_ENTRIES = 64;

export interface LastValidHaEntityState {
  state: string;
  attributes: Record<string, unknown>;
  last_changed: string | null;
  last_updated: string | null;
  cached_at: string;
}

type CacheFile = Record<string, LastValidHaEntityState>;
let cacheWriteTail: Promise<void> = Promise.resolve();

const SAFE_ATTRIBUTES = [
  'device_class',
  'friendly_name',
  'unit_of_measurement',
  'data_captured_at',
  'freshness_source',
] as const;

export function isUsableHaState(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim() === '') return false;
  return !['unknown', 'unavailable', 'none', 'null'].includes(value.trim().toLowerCase());
}

async function loadCache(): Promise<CacheFile> {
  try {
    const cache = await readJson<CacheFile>(CACHE_PATH);
    return cache && typeof cache === 'object' && !Array.isArray(cache) ? cache : {};
  } catch {
    return {};
  }
}

function safeAttributes(attributes: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(SAFE_ATTRIBUTES
    .filter((key) => attributes[key] !== undefined)
    .map((key) => [key, attributes[key]]));
}

export async function getLastValidHaEntityState(entityId: string): Promise<LastValidHaEntityState | null> {
  const cached = (await loadCache())[entityId];
  return cached && isUsableHaState(cached.state) ? cached : null;
}

export async function saveLastValidHaEntityState(entityId: string, state: {
  state: string;
  attributes: Record<string, unknown>;
  last_changed?: string;
  last_updated?: string;
}): Promise<LastValidHaEntityState> {
  let saved: LastValidHaEntityState | null = null;
  const task = cacheWriteTail.then(async () => {
    const cache = await loadCache();
    const previous = cache[entityId];
    if (previous?.state === state.state && previous.last_updated === (state.last_updated ?? null)) {
      saved = previous;
      return;
    }
    const entry: LastValidHaEntityState = {
      state: state.state,
      attributes: safeAttributes(state.attributes ?? {}),
      last_changed: state.last_changed ?? null,
      last_updated: state.last_updated ?? null,
      cached_at: new Date().toISOString(),
    };
    cache[entityId] = entry;
    const entries = Object.entries(cache)
      .sort((a, b) => Date.parse(b[1]?.cached_at ?? '') - Date.parse(a[1]?.cached_at ?? ''))
      .slice(0, MAX_CACHE_ENTRIES);
    await writeJson(CACHE_PATH, Object.fromEntries(entries));
    saved = entry;
  });
  cacheWriteTail = task.then(() => undefined, () => undefined);
  await task;
  if (!saved) throw new Error('Failed to store the latest valid HA state');
  return saved;
}
