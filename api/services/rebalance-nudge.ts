import type { Data, SocData } from '../types.ts';

export const FULL_SOC_PERCENT = 100;
export const REBALANCE_NUDGE_AFTER_DAYS = 10;
export const MONTHLY_CALIBRATION_SEARCH_AFTER_DAYS = 25;
export const MONTHLY_CALIBRATION_INTERVAL_DAYS = 28;
export const MONTHLY_CALIBRATION_OVERDUE_GRACE_DAYS = 1;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface RebalanceNudge {
  lastFullSocAt: string | null;
  daysSinceLastFullSoc: number | null;
  rebalanceRecommended: boolean;
  thresholdDays: number;
}

export interface MonthlyCalibrationWindow {
  due: boolean;
  deadlineMs: number;
}

function parseTimestampMs(value: unknown): number | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Begin the monthly calibration search on day 25 and aim to finish the
 * charge/hold by day 28. With no recorded full charge, schedule the first
 * cycle immediately and give it a full four-week search horizon.
 */
export function getMonthlyCalibrationWindow(lastFullSocAt: unknown, nowMs = Date.now()): MonthlyCalibrationWindow {
  const lastFullMs = parseTimestampMs(lastFullSocAt);
  if (lastFullMs == null) {
    return { due: true, deadlineMs: nowMs + MONTHLY_CALIBRATION_INTERVAL_DAYS * DAY_MS };
  }
  return {
    due: nowMs >= lastFullMs + MONTHLY_CALIBRATION_SEARCH_AFTER_DAYS * DAY_MS,
    deadlineMs: lastFullMs + MONTHLY_CALIBRATION_INTERVAL_DAYS * DAY_MS,
  };
}

export function recordFullSocObservation(data: Data, soc: SocData = data.soc): Data {
  if (!Number.isFinite(soc.value) || soc.value < FULL_SOC_PERCENT) return data;

  const observedMs = parseTimestampMs(soc.timestamp);
  if (observedMs == null) return data;

  const existingMs = parseTimestampMs(data.lastFullSocAt);
  if (existingMs != null && existingMs >= observedMs) return data;

  return {
    ...data,
    lastFullSocAt: new Date(observedMs).toISOString(),
  };
}

export function getRebalanceNudge(data: Data, nowMs = Date.now()): RebalanceNudge {
  const lastFullMs = parseTimestampMs(data.lastFullSocAt);
  if (lastFullMs == null) {
    return {
      lastFullSocAt: null,
      daysSinceLastFullSoc: null,
      rebalanceRecommended: false,
      thresholdDays: REBALANCE_NUDGE_AFTER_DAYS,
    };
  }

  const elapsedMs = Math.max(0, nowMs - lastFullMs);
  return {
    lastFullSocAt: new Date(lastFullMs).toISOString(),
    daysSinceLastFullSoc: Math.floor(elapsedMs / DAY_MS),
    rebalanceRecommended: elapsedMs > REBALANCE_NUDGE_AFTER_DAYS * DAY_MS,
    thresholdDays: REBALANCE_NUDGE_AFTER_DAYS,
  };
}
