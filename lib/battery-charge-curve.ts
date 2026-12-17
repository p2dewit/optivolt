import type { BatteryChargePowerSocPoint } from './types.ts';

/**
 * Conservative Pylontech charge ceiling, calibrated from HA history of BMS
 * maximum-allowed-charge-current × DC-bus-voltage (30 Nov–7 Dec 2026).
 * The observed ceiling tapered from about 17.4 kW DC below 75% SoC to 12.2 kW
 * at 85%, 8.1 kW at 90%, 4.7 kW at 95%, and 1.7 kW at 99%. The piecewise-linear
 * curve deliberately sits below those observations to give the plan time to
 * reach its target before high-price slots. Values are battery-side DC watts.
 */
export const BATTERY_CHARGE_POWER_SOC_CURVE: BatteryChargePowerSocPoint[] = [
  { soc_percent: 0, power_W: 19_000 },
  { soc_percent: 75, power_W: 19_000 },
  { soc_percent: 100, power_W: 500 },
];
