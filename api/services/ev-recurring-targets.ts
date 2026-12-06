import { randomUUID } from 'node:crypto';
import { HttpError } from '../http-errors.ts';
import type { EvRecurringTarget, EvScheduleEntry } from '../types.ts';

export interface EvRecurringTargetInput {
  weekdays?: unknown;
  time?: unknown;
  timeZone?: unknown;
  soc_percent?: unknown;
  preheat?: unknown;
}

function parseFields(input: EvRecurringTargetInput, base?: EvRecurringTarget) {
  const weekdaysRaw = input.weekdays ?? base?.weekdays;
  const weekdays = Array.isArray(weekdaysRaw) ? [...new Set(weekdaysRaw.map(Number))].sort() : [];
  if (!weekdays.length || weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6)) {
    throw new HttpError(400, 'Select at least one weekday');
  }
  const time = String(input.time ?? base?.time ?? '');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new HttpError(400, 'time must use HH:mm format');
  const timeZone = String(input.timeZone ?? base?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  try { new Intl.DateTimeFormat('en', { timeZone }).format(0); }
  catch { throw new HttpError(400, 'timeZone must be a valid IANA timezone'); }
  const soc_percent = Number(input.soc_percent ?? base?.soc_percent);
  if (!Number.isFinite(soc_percent) || soc_percent < 0 || soc_percent > 100) {
    throw new HttpError(400, 'soc_percent must be a number in [0, 100]');
  }
  const preheat = input.preheat ?? base?.preheat ?? false;
  if (typeof preheat !== 'boolean') throw new HttpError(400, 'preheat must be a boolean');
  return { weekdays, time, timeZone, soc_percent, preheat };
}

export function validateEvRecurringTarget(rule: EvRecurringTarget): void {
  parseFields(rule);
  if (!rule.id || typeof rule.id !== 'string') throw new Error('Invalid evRecurringTargets: id must be a string');
  if (Number.isNaN(new Date(rule.createdAt).getTime()) || Number.isNaN(new Date(rule.updatedAt).getTime())) {
    throw new Error('Invalid evRecurringTargets: timestamps must be valid');
  }
}

export function createEvRecurringTarget(input: EvRecurringTargetInput, nowMs = Date.now()): EvRecurringTarget {
  const now = new Date(nowMs).toISOString();
  return { id: randomUUID(), ...parseFields(input), createdAt: now, updatedAt: now };
}

export function updateEvRecurringTarget(existing: EvRecurringTarget, input: EvRecurringTargetInput, nowMs = Date.now()): EvRecurringTarget {
  return { id: existing.id, ...parseFields(input, existing), createdAt: existing.createdAt, updatedAt: new Date(nowMs).toISOString() };
}

/** Expand weekly wall-clock rules in their saved IANA timezone, independently of the server TZ. */
export function recurringTargetOccurrences(
  rules: EvRecurringTarget[],
  fromMs: number,
  untilMs: number,
): Array<{ rule: EvRecurringTarget; targetAtMs: number }> {
  if (untilMs <= fromMs) return [];
  const result: Array<{ rule: EvRecurringTarget; targetAtMs: number }> = [];
  const localParts = (instant: number, timeZone: string) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date(instant));
    return Object.fromEntries(parts.map(part => [part.type, Number(part.value)])) as { year: number; month: number; day: number };
  };
  const toEpoch = (year: number, month: number, day: number, hour: number, minute: number, timeZone: string) => {
    const desiredUtc = Date.UTC(year, month - 1, day, hour, minute);
    let guess = desiredUtc;
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
    // Correct the UTC guess by the observed wall-clock offset. The schedule times are normally
    // far from DST transition gaps; this also naturally follows Amsterdam's summer/winter offset.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const parts = Object.fromEntries(formatter.formatToParts(new Date(guess)).map(part => [part.type, Number(part.value)]));
      const seenUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
      const delta = desiredUtc - seenUtc;
      if (delta === 0) break;
      guess += delta;
    }
    return guess;
  };
  for (const rule of rules) {
    const start = localParts(fromMs, rule.timeZone);
    const end = localParts(untilMs, rule.timeZone);
    let day = new Date(Date.UTC(start.year, start.month - 1, start.day));
    const lastDay = Date.UTC(end.year, end.month - 1, end.day);
    const [hour, minute] = rule.time.split(':').map(Number);
    while (day.getTime() <= lastDay) {
      const year = day.getUTCFullYear();
      const month = day.getUTCMonth() + 1;
      const date = day.getUTCDate();
      if (rule.weekdays.includes(day.getUTCDay())) {
        const targetAtMs = toEpoch(year, month, date, hour, minute, rule.timeZone);
        if (targetAtMs > fromMs && targetAtMs <= untilMs) result.push({ rule, targetAtMs });
      }
      day = new Date(Date.UTC(year, month - 1, date + 1));
    }
  }
  return result.sort((a, b) => a.targetAtMs - b.targetAtMs || a.rule.id.localeCompare(b.rule.id));
}

/** Turn each in-horizon recurrence into the same deadline consumed by the existing EV optimizer. */
export function expandEvRecurringTargets(rules: EvRecurringTarget[], fromMs: number, untilMs: number): EvScheduleEntry[] {
  return recurringTargetOccurrences(rules, fromMs, untilMs).map(({ rule, targetAtMs }) => ({
    id: `${rule.id}:${targetAtMs}`,
    type: 'target',
    time: new Date(targetAtMs).toISOString(),
    soc_percent: rule.soc_percent,
    createdAt: rule.createdAt,
    updatedAt: rule.updatedAt,
  }));
}
