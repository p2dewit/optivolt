import { describe, expect, it } from 'vitest';
import { formatEvChargeCurrentPerPhase } from '../../app/src/ev-tab.js';
import { evCurrentPerPhase } from '../../app/src/ev-current.js';

describe('EV current per phase', () => {
  it('converts summed two-phase currents for graph values', () => {
    expect(evCurrentPerPhase(20)).toBe(10);
    expect(evCurrentPerPhase(16)).toBe(8);
    expect(evCurrentPerPhase(null)).toBeNull();
  });
});

describe('EV schedule current display', () => {
  it('shows 10 A per phase for the 20 A sum of a 10 A two-phase charge', () => {
    expect(formatEvChargeCurrentPerPhase(20)).toBe('10.0');
  });

  it('shows a dash for a missing or invalid current', () => {
    expect(formatEvChargeCurrentPerPhase(null)).toBe('–');
    expect(formatEvChargeCurrentPerPhase(Number.NaN)).toBe('–');
  });
});
