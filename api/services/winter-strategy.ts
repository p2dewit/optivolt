import type { Settings } from '../types.ts';

export const WINTER_LOOKAHEAD_DAYS = 7;
export const WINTER_TRAILING_TOLERANCE_MS = 6 * 60 * 60_000;

/** Use the configured horizon; Green and Winter share the same seven-day maximum. */
export function getEffectiveHorizonDays(settings: Pick<Settings, 'strategy' | 'extendedHorizonDays'>): number {
  return settings.extendedHorizonDays;
}

export function getWinterHorizonEndMs(startMs: number, horizonDays = WINTER_LOOKAHEAD_DAYS): number {
  const days = Math.max(0, Math.min(WINTER_LOOKAHEAD_DAYS, horizonDays));
  return startMs + days * 24 * 60 * 60_000;
}
