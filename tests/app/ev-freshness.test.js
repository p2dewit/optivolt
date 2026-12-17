import { afterEach, describe, expect, it, vi } from 'vitest';
import { getEvFreshness } from '../../app/src/ev-settings.js';

const makeElements = ({ capturedAt, plugState = 'on', charging = 'false' }) => ({
  evSocSensor: { value: 'sensor.ev_soc' },
  evSocValue: { dataset: {
    haEntityId: 'sensor.ev_soc',
    haState: '28',
    haCapturedAt: capturedAt,
  } },
  evPlugSensor: { value: 'binary_sensor.ev_plug' },
  evPlugValue: { dataset: {
    haEntityId: 'binary_sensor.ev_plug',
    haState: plugState,
  } },
  evTabChargingValue: { dataset: {
    actualCharging: charging,
    pending: 'false',
  } },
});

describe('EV SoC freshness indicator', () => {
  afterEach(() => vi.useRealTimers());

  it('accepts the last valid SoC while the cable is connected and charging is idle', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T09:00:00+01:00'));
    const els = makeElements({ capturedAt: '2026-12-13T21:03:08+00:00' });

    expect(getEvFreshness(els)).toMatchObject({
      currentData: false,
      parkedAndIdle: true,
      dataAccepted: true,
      reading: { value: '28' },
    });
  });

  it('does not treat a stale vehicle reading as current once charging starts', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T09:00:00+01:00'));
    const els = makeElements({ capturedAt: '2026-12-13T21:03:08+00:00', charging: 'true' });

    expect(getEvFreshness(els)).toMatchObject({
      currentData: false,
      parkedAndIdle: false,
      dataAccepted: false,
      reading: null,
    });
  });
});
