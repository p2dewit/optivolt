import type { TimeSeries, PlanRow, DessSlot, TerminalSocValuation } from '../lib/types.ts';
import type { DayFilter, Aggregation } from '../lib/load-predictor-historical.ts';
import type { Strategy } from '../lib/types.ts';
import type { HaSensor, HaDerivedSensor } from '../lib/ha-postprocess.ts';

export type { TimeSeries };

// Re-export HA types used by prediction config
export type { HaSensor, HaDerivedSensor };

// ----------------------------- Data sources -----------------------------

export type DataSource = 'vrm' | 'api';
export type SocSource = 'mqtt' | 'api';

export interface DataSources {
  load: DataSource;
  pv: DataSource;
  prices: DataSource;
  soc: SocSource;
}

// ----------------------------- Settings ---------------------------------

export interface Settings {
  /** Persisted-file schema version; stamped by the store on save. */
  schemaVersion?: number;
  stepSize_m: number;
  batteryCapacity_Wh: number;
  minSoc_percent: number;
  maxSoc_percent: number;
  maxChargePower_W: number;
  maxDischargePower_W: number;
  maxGridImport_W: number;
  maxGridExport_W: number;
  /** Multiplier applied to measured positive grid power in historical actuals. */
  gridImportCorrectionFactor: number;
  /** Multiplier applied to measured negative grid power in historical actuals. */
  gridExportCorrectionFactor: number;
  chargeEfficiency_percent: number;
  dischargeEfficiency_percent: number;
  batteryCost_cent_per_kWh: number;
  idleDrain_W: number;
  blockFeedInOnNegativePrices: boolean;
  terminalSocValuation: TerminalSocValuation;
  terminalSocCustomPrice_cents_per_kWh: number;
  optimizerQuickSettings: string[];
  dataSources: DataSources;
  monthlyBatteryCalibrationEnabled: boolean;
  rebalanceEnabled: boolean;
  rebalanceHoldHours: number;
  haUrl: string;
  haToken: string;
  evEnabled: boolean;
  evMinChargeCurrent_A: number;
  evMaxChargeCurrent_A: number;
  evMinChargeBlock_minutes: number;
  evBatteryCapacity_kWh: number;
  evSocSensor: string;
  evPlugSensor: string;
  evCarLockedEntity: string;
  evChargeSwitch: string;
  evAcOutPowerL1Sensor: string;
  evAcOutPowerL2Sensor: string;
  evGridLostAlarmSensor: string;
  evGridOutageBehavior: 'stop' | 'continue';
  evVolkswagenChargingStatusSensor: string;
  evChargingPowerDeltaThreshold_W: number;
  evChargingPowerMinPhaseIncrease_percent: number;
  evObservedChargingCurrent_A: number;
  evClimateEntity: string;
  evPreheatLeadMinutes: number;
  evOutsideTemperatureSensor: string;
  evRangeTemperatureSensor1: string;
  evRangeTemperatureSensor2: string;
  evWindowHeatingEntity: string;
  evRangeSensor: string;
  evChargingPowerSensor: string;
  evGxPowerSensor: string;
  evTotalChargedSensor: string;
  evLastChargeSensor: string;
  evRangeGaugeMax_km: number;
  evPicture: string;
  evChargeEfficiency_percent: number;
  evMaxSoc_percent: number;
  evSocValue_cents_per_kWh: number;
  evTripSocBuffer_percent: number;
  /** Extra planning days beyond the standard day-ahead window. 0 = off (default behaviour). */
  extendedHorizonDays: number;
  /** URL of a price-forecast JSON feed (energieprijs forecast.json format). Empty = disabled. */
  priceForecastUrl: string;
  energyTax_eur_per_kWh: number;
  buyCost_eur_per_kWh: number;
  sellCost_eur_per_kWh: number;
  vat_percent: number;
  /** IP address used by scripts/fetch_epexprediction.py to reach EpexPredictor. */
  epexPredictorIp: string;
  netMetering: boolean;
  showPricesInclVat: boolean;
  /** Whether energy tax is included in DAY ACTUALS import and export amounts. */
  includeEnergyTaxInDayTotals: boolean;
  /** Enexis grid charges per day, stored including VAT and adjusted for display VAT in DAY ACTUALS. */
  dailyGridCharges_eur_per_day: number;
  /** Whether the daily grid charge is included in DAY ACTUALS cost totals. */
  includeGridCharges: boolean;
  strategy: Strategy;
  liveBlockGuardMode: 'off' | 'monitor' | 'automatic';
  pushToVictronEnabled: boolean;
  updateDataBeforeRun: boolean;
  tableShowKwh: boolean;
  tableShowDess: boolean;
  /** Null allows a browser's existing preference to migrate on first load. */
  chartViewRange: 'standard' | 'full' | null;
  chartFlowsResolution: 'auto' | '15' | '60' | null;
  chartShowNetRevenue: boolean | null;
  greenExportMargin_percent: number;
  solverMultiThreadingEnabled: boolean;
  solverMaxThreads: number;
  /** Maximum duration of each HiGHS solve, in seconds. */
  solverTimeLimit_s: number;
  /** Strategy used by Find optimum and to choose the visible per-strategy MIP gap. */
  solverBenchmarkStrategy: Strategy;
  /** Relative MIP-gap tolerance (percent), configured separately for each strategy. */
  solverMipGapPercentByStrategy: Record<Strategy, number>;
}

// ----------------------------- Persisted data ---------------------------

export interface SocData {
  timestamp: string;
  value: number;
}

export interface RebalanceState {
  startMs: number | null;
  /** True when this hold cycle was started automatically for monthly calibration. */
  automatic?: boolean;
  /** Latest timestamp at which the automatic full-charge hold may finish. */
  deadlineMs?: number | null;
}

export type PredictionAdjustmentSeries = 'load' | 'pv';
export type PredictionAdjustmentMode = 'set' | 'add';

export interface PredictionAdjustment {
  id: string;
  series: PredictionAdjustmentSeries;
  mode: PredictionAdjustmentMode;
  value_W: number;
  start: string;
  end: string;
  label?: string;
  createdAt: string;
  updatedAt: string;
}

export type EvScheduleEntryType = 'arrival' | 'departure' | 'target' | 'trip';

export interface EvScheduleEntry {
  id: string;
  type: EvScheduleEntryType;
  /** Arrival/departure/target: the event time. Trip: the departure time. */
  time: string;
  /** Arrival: assumed SoC on arrival. Departure: optional target SoC at departure. Target: required SoC. */
  soc_percent?: number;
  /** Trip only: the arrival (return) time; required, strictly after `time`. */
  endTime?: string;
  /** Trip only: estimated share of the EV battery consumed by the trip, in [0, 100]. */
  usage_percent?: number;
  createdAt: string;
  updatedAt: string;
}

/** Weekly ready-by target. Weekdays use JavaScript numbering: Sunday=0 … Saturday=6. */
export interface EvRecurringTarget {
  id: string;
  weekdays: number[];
  time: string;
  timeZone: string;
  soc_percent: number;
  preheat: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Last observed EV state, persisted so entry pruning / trip conversion can reason about the car
 * without a live Home Assistant round-trip. `soc_percent` is the last SoC seen while the car was
 * plugged in (the best "SoC at unplug" estimate once it leaves), not necessarily the current one.
 */
export interface EvLastState {
  pluggedIn: boolean;
  soc_percent: number | null;
  observedAt: string;
}

export interface Data {
  /** Persisted-file schema version; stamped by the store on save. */
  schemaVersion?: number;
  load: TimeSeries;
  pv: TimeSeries;
  importPrice: TimeSeries;
  exportPrice: TimeSeries;
  importPriceBase?: TimeSeries;
  exportPriceBase?: TimeSeries;
  /** Forecast prices pulled from priceForecastUrl; only extend the actual series, never override it. */
  importPriceForecast?: TimeSeries;
  exportPriceForecast?: TimeSeries;
  importPriceForecastBase?: TimeSeries;
  exportPriceForecastBase?: TimeSeries;
  soc: SocData;
  lastFullSocAt?: string | null;
  rebalanceState?: RebalanceState;
  predictionAdjustments?: PredictionAdjustment[];
  evScheduleEntries?: EvScheduleEntry[];
  evRecurringTargets?: EvRecurringTarget[];
  evTripPresets?: EvTripPreset[];
  evLastState?: EvLastState;
}

/** A named, reusable trip usage estimate ("Brussels commute" → 18%). */
export interface EvTripPreset {
  id: string;
  name: string;
  usage_percent: number;
  updatedAt: string;
}

// ----------------------------- Plan rows with DESS ----------------------

export interface PlanRowWithDess extends PlanRow {
  dess: DessSlot;
}

// ----------------------------- Prediction config ------------------------

export interface PredictionValidationWindow {
  start: string;
  end: string;
}

/** Prediction mode for PV forecasting. Replaces the deprecated forecastResolution field. */
export type PvMode = 'hourly' | 'hybrid' | '15min';
export type PvModel = 'clearSkyRatio' | 'robustLinear';

export interface PvPredictionConfig {
  latitude: number;
  longitude: number;
  historyDays: number;
  pvSensor: string;
  pvMode?: PvMode;
  pvModel?: PvModel;
  /** @deprecated Use pvMode instead. 60 → 'hourly', 15 → 'hybrid'. */
  forecastResolution?: 15 | 60;
}

export interface HistoricalLoadPredictor {
  type: 'historical';
  sensor: string;
  lookbackWeeks: number;
  dayFilter: DayFilter;
  aggregation: Aggregation;
}

export interface FixedLoadPredictor {
  type: 'fixed';
  load_W: number;
}

/** Predicts a sensor's load from the outside-temperature forecast (e.g. a heat pump). */
export interface TemperatureLoadPredictor {
  type: 'temperature';
  sensor: string;
  lookbackWeeks: number;
  dayFilter: DayFilter;
  /** Number of temperature quantile bins per day bucket (anchors to interpolate between). */
  bins: number;
}

/** One term of the load forecast; the total forecast is the per-slot sum over all predictors. */
export type LoadPredictor = HistoricalLoadPredictor | FixedLoadPredictor | TemperatureLoadPredictor;

export interface PredictionConfig {
  /** Persisted-file schema version; stamped by the store on save. */
  schemaVersion?: number;
  sensors: HaSensor[];
  derived: HaDerivedSensor[];
  predictors?: LoadPredictor[];
  validationWindow?: PredictionValidationWindow;
  includeRecent?: boolean;
  pvConfig?: PvPredictionConfig;
}

/** PredictionConfig enriched with HA credentials from Settings, passed to prediction services. */
export interface PredictionRunConfig extends PredictionConfig {
  haUrl: string;
  haToken: string;
  /** Extra forecast days beyond the standard window (from Settings.extendedHorizonDays). */
  extendedHorizonDays?: number;
}
