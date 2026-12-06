import path from 'node:path';
import { resolveDataDir, readJson, writeJson } from './json-store.ts';

export interface ActivePreheatWindow {
  key: string;
  targetAt: string;
  entityId: string;
}

const PATH = path.join(resolveDataDir(), 'ev-preheat-state.json');

export async function loadActivePreheatWindows(): Promise<ActivePreheatWindow[]> {
  try {
    const state = await readJson<{ active: ActivePreheatWindow[] }>(PATH);
    return Array.isArray(state.active) ? state.active : [];
  } catch {
    return [];
  }
}

export async function saveActivePreheatWindows(active: ActivePreheatWindow[]): Promise<void> {
  await writeJson(PATH, { active });
}
