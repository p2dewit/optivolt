import { describe, expect, it } from 'vitest';
import {
  isEvParked,
  isNewParkedEvSocSample,
  parseEvSocSample,
} from '../../../api/services/ev-soc-policy.ts';

const NOW = Date.parse('2026-12-14T08:30:00+01:00');

describe('EV SoC freshness while parked', () => {
  it('treats an attached cable as parked when charging is not active', () => {
    expect(isEvParked('on', false, false)).toBe(true);
    expect(isEvParked('aangesloten', false, false)).toBe(true);
    expect(isEvParked('off', false, false)).toBe(false);
    expect(isEvParked('unavailable', false, false)).toBe(false);
    expect(isEvParked('on', true, false)).toBe(false);
    expect(isEvParked('on', false, true)).toBe(false);
  });

  it('keeps a valid stale SoC snapshot usable when the vehicle is parked', () => {
    const snapshot = {
      state: '28',
      attributes: { data_captured_at: '2026-12-13T21:03:08+00:00' },
      last_updated: '2026-12-13T22:40:30+01:00',
    };

    expect(parseEvSocSample(snapshot, NOW, false)).toBeNull();
    expect(parseEvSocSample(snapshot, NOW, true)).toMatchObject({ percent: 28 });
  });

  it('rejects invalid SoC and timestamps even while parked', () => {
    expect(parseEvSocSample({ state: 'unknown', attributes: {}, last_updated: '2026-12-14T08:00:00Z' }, NOW, true)).toBeNull();
    expect(parseEvSocSample({ state: '101', attributes: {}, last_updated: '2026-12-14T08:00:00Z' }, NOW, true)).toBeNull();
    expect(parseEvSocSample({ state: '28', attributes: {}, last_updated: 'invalid' }, NOW, true)).toBeNull();
    expect(parseEvSocSample({ state: '28', attributes: {}, last_updated: '2026-12-14T08:32:00+01:00' }, NOW, true)).toBeNull();
  });

  it('accepts a parked snapshot only when it is newer than the stored sensor sample', () => {
    const newer = Date.parse('2026-12-13T21:03:08+00:00');
    const previous = Date.parse('2026-12-13T20:57:43+00:00');
    expect(isNewParkedEvSocSample(true, newer, previous)).toBe(true);
    expect(isNewParkedEvSocSample(true, previous, previous)).toBe(false);
    expect(isNewParkedEvSocSample(false, newer, previous)).toBe(false);
  });
});
