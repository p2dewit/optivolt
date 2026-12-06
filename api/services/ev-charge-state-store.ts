import path from 'node:path';
import { resolveDataDir, readJson, writeJson } from './json-store.ts';

const STATE_PATH = path.join(resolveDataDir(), 'ev-charge-state.json');

export interface EvChargeState {
  charging: boolean | null;
  chargerEnabled: boolean | null;
  autoStopLatchTargetSocPercent: number | null;
  autoStopLatchAtMs: number | null;
  lastChargeButtonChangedAtMs: number | null;
  confirmedAt: string | null;
  confirmation: 'power-delta' | 'low-load' | null;
  estimatedSocPercent: number | null;
  socUpdatedAt: string | null;
  socSensorValuePercent: number | null;
  socSensorUpdatedAt: string | null;
  lastVolkswagenLatencySeconds: number | null;
  lastVolkswagenLatencyAt: string | null;
  lastCommandAtMs: number;
  pendingCommand: {
    desiredOn: boolean;
    baseline: { l1: number; l2: number; l1UpdatedMs: number; l2UpdatedMs: number; sampledAtMs: number };
    pulseAtMs: number;
    deadlineMs: number;
    timedOut: boolean;
    socPercentBeforePulse: number | null;
    socSensorUpdatedAt: string | null;
    volkswagenStateBefore: string;
    volkswagenChangedBeforeMs: number;
  } | null;
}

const EMPTY_STATE: EvChargeState = {
  charging: null, chargerEnabled: false, autoStopLatchTargetSocPercent: null, autoStopLatchAtMs: null,
  lastChargeButtonChangedAtMs: null,
  confirmedAt: null, confirmation: null,
  estimatedSocPercent: null, socUpdatedAt: null, socSensorValuePercent: null, socSensorUpdatedAt: null,
  lastVolkswagenLatencySeconds: null, lastVolkswagenLatencyAt: null,
  lastCommandAtMs: 0,
  pendingCommand: null,
};

export async function loadEvChargeState(): Promise<EvChargeState> {
  try {
    const state = await readJson<EvChargeState>(STATE_PATH);
    if (typeof state.charging !== 'boolean' && state.charging !== null) return EMPTY_STATE;
    const pendingPulseAtMs = state.pendingCommand?.pulseAtMs;
    return {
      charging: state.charging,
      chargerEnabled: state.chargerEnabled === true || state.chargerEnabled === false
        ? state.chargerEnabled
        : state.charging === true ? true : null,
      autoStopLatchTargetSocPercent: Number.isFinite(state.autoStopLatchTargetSocPercent)
        ? state.autoStopLatchTargetSocPercent
        : null,
      autoStopLatchAtMs: Number.isFinite(state.autoStopLatchAtMs) ? state.autoStopLatchAtMs : null,
      lastChargeButtonChangedAtMs: Number.isFinite(state.lastChargeButtonChangedAtMs)
        ? state.lastChargeButtonChangedAtMs
        : null,
      confirmedAt: typeof state.confirmedAt === 'string' ? state.confirmedAt : null,
      confirmation: state.confirmation === 'power-delta' || state.confirmation === 'low-load' ? state.confirmation : null,
      estimatedSocPercent: Number.isFinite(state.estimatedSocPercent) ? state.estimatedSocPercent : null,
      socUpdatedAt: typeof state.socUpdatedAt === 'string' ? state.socUpdatedAt : null,
      socSensorValuePercent: Number.isFinite(state.socSensorValuePercent) ? state.socSensorValuePercent : null,
      socSensorUpdatedAt: typeof state.socSensorUpdatedAt === 'string' ? state.socSensorUpdatedAt : null,
      lastVolkswagenLatencySeconds: Number.isFinite(state.lastVolkswagenLatencySeconds) ? state.lastVolkswagenLatencySeconds : null,
      lastVolkswagenLatencyAt: typeof state.lastVolkswagenLatencyAt === 'string' ? state.lastVolkswagenLatencyAt : null,
      lastCommandAtMs: Number.isFinite(state.lastCommandAtMs) && state.lastCommandAtMs >= 0
        ? state.lastCommandAtMs
        : typeof pendingPulseAtMs === 'number' && Number.isFinite(pendingPulseAtMs) ? pendingPulseAtMs : 0,
      pendingCommand: state.pendingCommand && typeof state.pendingCommand === 'object' ? state.pendingCommand : null,
    };
  } catch {
    return EMPTY_STATE;
  }
}

export async function saveEvChargeState(
  charging: boolean,
  confirmation: EvChargeState['confirmation'] = 'power-delta',
  changes: Partial<EvChargeState> = {},
): Promise<EvChargeState> {
  const previous = await loadEvChargeState();
  const state: EvChargeState = {
    ...previous, ...changes, charging,
    chargerEnabled: changes.chargerEnabled ?? (charging ? true : previous.chargerEnabled),
    confirmedAt: new Date().toISOString(), confirmation,
  };
  await writeJson(STATE_PATH, state);
  return state;
}

export async function updateEvChargeTracking(changes: Partial<EvChargeState>): Promise<EvChargeState> {
  const state: EvChargeState = { ...await loadEvChargeState(), ...changes };
  await writeJson(STATE_PATH, state);
  return state;
}
