import type { HaEntityState } from './ha-client.ts';

export const EV_SOC_SAMPLE_MAX_AGE_MS = 30 * 60_000;

export interface EvSocSample {
  percent: number;
  updatedAt: string;
  updatedAtMs: number;
}

/** A connected cable means the vehicle is stationary; active charging uses the tracked estimate. */
export function isEvParked(plugState: string | null | undefined, charging: boolean | null, chargerEnabled: boolean | null): boolean {
  return isEvConnectedPlugState(plugState) && charging !== true && chargerEnabled !== true;
}

function isEvConnectedPlugState(state: string | null | undefined): boolean {
  const value = String(state ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ');
  return ['on', 'true', '1', '3', 'yes', 'aangesloten', 'connected', 'connected and locked', 'locked and connected', 'plugged and locked'].includes(value);
}

/**
 * Parse a valid vehicle SoC snapshot. Old snapshots are accepted only when the
 * vehicle is known to be parked; callers must separately ensure it is newer
 * than the last snapshot so manual corrections and charging estimates win.
 */
export function parseEvSocSample(
  entity: HaEntityState | null,
  nowMs: number,
  allowStale = false,
): EvSocSample | null {
  if (!entity) return null;
  const percent = Number.parseFloat(entity.state);
  const updatedAt = String(entity.attributes?.data_captured_at ?? entity.last_updated ?? '');
  const updatedAtMs = Date.parse(updatedAt);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100 || !Number.isFinite(updatedAtMs)
    || updatedAtMs > nowMs + 60_000
    || (!allowStale && nowMs - updatedAtMs > EV_SOC_SAMPLE_MAX_AGE_MS)) return null;
  return { percent, updatedAt, updatedAtMs };
}

export function isNewParkedEvSocSample(
  parked: boolean,
  sampleAtMs: number,
  previousSampleAtMs: number,
): boolean {
  if (!parked || !Number.isFinite(sampleAtMs)) return false;
  return !Number.isFinite(previousSampleAtMs) || sampleAtMs > previousSampleAtMs;
}
