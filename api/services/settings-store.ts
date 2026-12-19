import path from 'node:path';
import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';
import { resolveDataDir, readJson, writeJson } from './json-store.ts';
import { bumpSolverInputsVersion } from './solver-inputs-version.ts';
import type { Settings, DataSources } from '../types.ts';
import type { TerminalSocValuation } from '../../lib/types.ts';

const DATA_DIR = resolveDataDir();
const SETTINGS_PATH = path.join(DATA_DIR, 'settings.json');
const DEFAULT_PATH = fileURLToPath(new URL('../defaults/default-settings.json', import.meta.url));

const NUMERIC_FIELDS: (keyof Settings)[] = [
  'stepSize_m', 'batteryCapacity_Wh', 'minSoc_percent', 'maxSoc_percent',
  'maxChargePower_W', 'maxDischargePower_W',
  'maxGridImport_W', 'maxGridExport_W', 'chargeEfficiency_percent',
  'gridImportCorrectionFactor', 'gridExportCorrectionFactor',
  'dischargeEfficiency_percent', 'batteryCost_cent_per_kWh', 'idleDrain_W',
  'terminalSocCustomPrice_cents_per_kWh', 'rebalanceHoldHours',
  'evMinChargeCurrent_A', 'evMaxChargeCurrent_A', 'evBatteryCapacity_kWh',
  'evMinChargeBlock_minutes',
  'evChargeEfficiency_percent', 'evMaxSoc_percent', 'evSocValue_cents_per_kWh',
  'evTripSocBuffer_percent',
  'evRangeGaugeMax_km',
  'evChargingPowerDeltaThreshold_W',
  'evChargingPowerMinPhaseIncrease_percent',
  'evObservedChargingCurrent_A',
  'evPreheatLeadMinutes',
  'extendedHorizonDays', 'energyTax_eur_per_kWh', 'buyCost_eur_per_kWh',
  'sellCost_eur_per_kWh', 'vat_percent', 'dailyGridCharges_eur_per_day',
  'greenExportMargin_percent',
  'solverMaxThreads', 'solverTimeLimit_s',
];

// Strictly positive: zero step size, capacities, hold hours, or charge currents are unusable.
const POSITIVE_FIELDS: (keyof Settings)[] = [
  'stepSize_m', 'batteryCapacity_Wh', 'rebalanceHoldHours',
  'gridImportCorrectionFactor', 'gridExportCorrectionFactor',
  'evMinChargeCurrent_A', 'evMaxChargeCurrent_A', 'evBatteryCapacity_kWh',
  'evObservedChargingCurrent_A',
  'evRangeGaugeMax_km',
  'solverMaxThreads', 'solverTimeLimit_s',
];

// Zero is a valid limit/cost (e.g. no grid export allowed); negative is not.
const NON_NEGATIVE_FIELDS: (keyof Settings)[] = [
  'maxChargePower_W', 'maxDischargePower_W', 'maxGridImport_W', 'maxGridExport_W',
  'batteryCost_cent_per_kWh', 'idleDrain_W',
  'greenExportMargin_percent',
  'evPreheatLeadMinutes',
  'evChargingPowerDeltaThreshold_W',
  'evChargingPowerMinPhaseIncrease_percent',
  'dailyGridCharges_eur_per_day',
];

// Efficiencies divide LP cost coefficients: zero would produce infinite costs.
const EFFICIENCY_FIELDS: (keyof Settings)[] = [
  'chargeEfficiency_percent', 'dischargeEfficiency_percent', 'evChargeEfficiency_percent',
];

const BOOLEAN_FIELDS: (keyof Settings)[] = [
  'blockFeedInOnNegativePrices', 'monthlyBatteryCalibrationEnabled', 'rebalanceEnabled', 'evEnabled', 'netMetering', 'showPricesInclVat', 'includeEnergyTaxInDayTotals', 'includeGridCharges', 'pushToVictronEnabled', 'updateDataBeforeRun', 'tableShowKwh', 'tableShowDess', 'solverMultiThreadingEnabled',
];

const STRING_FIELDS: (keyof Settings)[] = [
  'haUrl', 'haToken', 'epexPredictorIp', 'evSocSensor', 'evPlugSensor', 'evCarLockedEntity', 'evChargeSwitch', 'evAcOutPowerL1Sensor', 'evAcOutPowerL2Sensor',
  'evVolkswagenChargingStatusSensor', 'evGridLostAlarmSensor', 'evRangeSensor', 'evChargingPowerSensor', 'evGxPowerSensor', 'evTotalChargedSensor', 'evLastChargeSensor', 'evClimateEntity', 'evOutsideTemperatureSensor', 'evRangeTemperatureSensor1', 'evRangeTemperatureSensor2', 'evWindowHeatingEntity', 'evPicture',
];

const TERMINAL_SOC_VALUATIONS: readonly TerminalSocValuation[] = ['zero', 'min', 'avg', 'max', 'custom'];

const DATA_SOURCE_DOMAINS: Record<keyof DataSources, readonly string[]> = {
  load: ['vrm', 'api'],
  pv: ['vrm', 'api'],
  prices: ['vrm', 'api'],
  soc: ['mqtt', 'api'],
};

/** Thrown when settings fail validation; lets callers map it to a 400 instead of a generic 500. */
export class SettingsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SettingsValidationError';
  }
}

function validateSettings(s: Settings): Settings {
  const removedEvSensors = s as Settings & {
    evSocBmsSensor?: string;
    ev12vCurrentSensor?: string;
    ev12vSocSensor?: string;
    ev12vVoltageSensor?: string;
    evGridVoltageL1Sensor?: string;
    evGridVoltageL2Sensor?: string;
    evGridVoltageL3Sensor?: string;
  };
  delete removedEvSensors.evSocBmsSensor;
  delete removedEvSensors.ev12vCurrentSensor;
  delete removedEvSensors.ev12vSocSensor;
  delete removedEvSensors.ev12vVoltageSensor;
  delete removedEvSensors.evGridVoltageL1Sensor;
  delete removedEvSensors.evGridVoltageL2Sensor;
  delete removedEvSensors.evGridVoltageL3Sensor;
  // Drop removed settings on both load and save, including stale client payloads.
  delete (s as Settings & { monthlyGridCharges_eur_per_month?: number }).monthlyGridCharges_eur_per_month;
  delete (s as Settings & { winterBuyPricePercentile_percent?: number }).winterBuyPricePercentile_percent;
  const removedGreenSettings = s as Settings & {
    maximumBuyPrice_eur_per_kWh?: number;
    greenBuyPricePercentile_percent?: number;
    greenSellPricePercentile_percent?: number;
    greenGridImportPenalty_cents_per_kWh?: number;
  };
  delete removedGreenSettings.maximumBuyPrice_eur_per_kWh;
  delete removedGreenSettings.greenBuyPricePercentile_percent;
  delete removedGreenSettings.greenSellPricePercentile_percent;
  delete removedGreenSettings.greenGridImportPenalty_cents_per_kWh;
  s.solverMipGapPercentByStrategy = Object.assign(
    { aggressive: 2, green: 2, winter: 2, self_sufficiency: 2 },
    s.solverMipGapPercentByStrategy ?? {},
  );
  for (const field of NUMERIC_FIELDS) {
    if (!Number.isFinite(s[field] as number)) {
      throw new SettingsValidationError(`Invalid numeric setting: ${field}`);
    }
  }
  for (const field of POSITIVE_FIELDS) {
    if ((s[field] as number) <= 0) {
      throw new SettingsValidationError(`Invalid setting: ${field} must be > 0`);
    }
  }
  if (!Number.isInteger(s.solverMaxThreads) || s.solverMaxThreads > 64) {
    throw new SettingsValidationError('Invalid setting: solverMaxThreads must be an integer from 1 to 64');
  }
  if (!Number.isInteger(s.solverTimeLimit_s) || s.solverTimeLimit_s > 300) {
    throw new SettingsValidationError('Invalid setting: solverTimeLimit_s must be an integer from 1 to 300');
  }
  for (const field of NON_NEGATIVE_FIELDS) {
    if ((s[field] as number) < 0) {
      throw new SettingsValidationError(`Invalid setting: ${field} must be >= 0`);
    }
  }
  if (s.greenExportMargin_percent > 1000) {
    throw new SettingsValidationError('Invalid setting: greenExportMargin_percent must be <= 1000');
  }
  for (const field of EFFICIENCY_FIELDS) {
    const value = s[field] as number;
    if (value <= 0 || value > 100) {
      throw new SettingsValidationError(`Invalid setting: ${field} must be in (0, 100]`);
    }
  }
  for (const field of BOOLEAN_FIELDS) {
    if (typeof s[field] !== 'boolean') {
      throw new SettingsValidationError(`Invalid setting: ${field} must be a boolean`);
    }
  }
  for (const field of STRING_FIELDS) {
    if (typeof s[field] !== 'string') {
      throw new SettingsValidationError(`Invalid setting: ${field} must be a string`);
    }
  }
  s.evClimateEntity = s.evClimateEntity.trim();
  s.epexPredictorIp = s.epexPredictorIp.trim();
  if (s.epexPredictorIp && !isIP(s.epexPredictorIp)) {
    throw new SettingsValidationError('Invalid setting: epexPredictorIp must be a valid IP address');
  }
  if (s.evChargeSwitch && !/^switch\.[a-z0-9_]+$/.test(s.evChargeSwitch)) {
    throw new SettingsValidationError('Invalid setting: evChargeSwitch must be a Home Assistant switch entity ID (switch.*)');
  }
  for (const [field, value] of [['evAcOutPowerL1Sensor', s.evAcOutPowerL1Sensor], ['evAcOutPowerL2Sensor', s.evAcOutPowerL2Sensor]] as const) {
    if (value && !/^sensor\.[a-z0-9_]+$/.test(value)) {
      throw new SettingsValidationError(`Invalid setting: ${field} must be a Home Assistant sensor entity ID (sensor.*)`);
    }
  }
  if (s.evChargingPowerDeltaThreshold_W > 10000) {
    throw new SettingsValidationError('Invalid setting: evChargingPowerDeltaThreshold_W must be <= 10000');
  }
  if (s.evChargingPowerDeltaThreshold_W < 500) {
    throw new SettingsValidationError('Invalid setting: evChargingPowerDeltaThreshold_W must be at least 500 W');
  }
  if (s.evChargingPowerMinPhaseIncrease_percent > 50) {
    throw new SettingsValidationError('Invalid setting: evChargingPowerMinPhaseIncrease_percent must be between 0 and 50');
  }
  if (s.evObservedChargingCurrent_A > 32) {
    throw new SettingsValidationError('Invalid setting: evObservedChargingCurrent_A must be <= 32 A');
  }
  if (s.evVolkswagenChargingStatusSensor && !/^(sensor|binary_sensor)\.[a-z0-9_]+$/.test(s.evVolkswagenChargingStatusSensor)) {
    throw new SettingsValidationError('Invalid setting: evVolkswagenChargingStatusSensor must be a Home Assistant sensor or binary sensor entity ID');
  }
  if (s.evGridLostAlarmSensor && !/^sensor\.[a-z0-9_]+$/.test(s.evGridLostAlarmSensor)) {
    throw new SettingsValidationError('Invalid setting: evGridLostAlarmSensor must be a Home Assistant sensor entity ID (sensor.*)');
  }
  if (s.evGridOutageBehavior !== 'stop' && s.evGridOutageBehavior !== 'continue') {
    throw new SettingsValidationError('Invalid setting: evGridOutageBehavior must be stop or continue');
  }
  if (s.evClimateEntity && !/^switch\.[a-z0-9_]+$/.test(s.evClimateEntity)) {
    throw new SettingsValidationError('Invalid setting: evClimateEntity must be a Home Assistant switch entity ID (switch.*)');
  }
  if (s.evWindowHeatingEntity && !/^switch\.[a-z0-9_]+$/.test(s.evWindowHeatingEntity)) {
    throw new SettingsValidationError('Invalid setting: evWindowHeatingEntity must be a Home Assistant switch entity ID (switch.*)');
  }
  if (!Number.isInteger(s.evPreheatLeadMinutes) || s.evPreheatLeadMinutes > 180) {
    throw new SettingsValidationError('Invalid setting: evPreheatLeadMinutes must be an integer from 0 to 180');
  }
  if (s.evRangeGaugeMax_km > 1500) {
    throw new SettingsValidationError('Invalid setting: evRangeGaugeMax_km must be <= 1500');
  }
  for (const [field, value] of [['evChargingPowerSensor', s.evChargingPowerSensor], ['evGxPowerSensor', s.evGxPowerSensor], ['evTotalChargedSensor', s.evTotalChargedSensor], ['evLastChargeSensor', s.evLastChargeSensor]] as const) {
    if (value && !/^sensor\.[a-z0-9_]+$/.test(value)) {
      throw new SettingsValidationError(`Invalid setting: ${field} must be a Home Assistant sensor entity ID (sensor.*)`);
    }
  }

  if (s.chartViewRange !== null && !['standard', 'full'].includes(s.chartViewRange)) {
    throw new SettingsValidationError('Invalid setting: chartViewRange');
  }
  if (s.chartFlowsResolution !== null && !['auto', '15', '60'].includes(s.chartFlowsResolution)) {
    throw new SettingsValidationError('Invalid setting: chartFlowsResolution');
  }
  if (s.chartShowNetRevenue !== null && typeof s.chartShowNetRevenue !== 'boolean') {
    throw new SettingsValidationError('Invalid setting: chartShowNetRevenue must be a boolean or null');
  }

  if (!['off', 'monitor', 'automatic'].includes(s.liveBlockGuardMode)) {
    throw new SettingsValidationError('Invalid setting: liveBlockGuardMode must be off, monitor, or automatic');
  }

  if (!['aggressive', 'green', 'winter', 'self_sufficiency'].includes(s.strategy)) {
    throw new SettingsValidationError('Invalid setting: strategy must be aggressive, green, winter, or self_sufficiency');
  }
  if (!['aggressive', 'green', 'winter', 'self_sufficiency'].includes(s.solverBenchmarkStrategy)) {
    throw new SettingsValidationError('Invalid setting: solverBenchmarkStrategy must be aggressive, green, winter, or self_sufficiency');
  }
  for (const strategy of ['aggressive', 'green', 'winter', 'self_sufficiency'] as const) {
    const gap = s.solverMipGapPercentByStrategy?.[strategy];
    if (!Number.isFinite(gap) || gap < 0 || gap > 100) {
      throw new SettingsValidationError(`Invalid setting: solverMipGapPercentByStrategy.${strategy} must be between 0 and 100`);
    }
  }

  if (!TERMINAL_SOC_VALUATIONS.includes(s.terminalSocValuation)) {
    throw new SettingsValidationError(
      `Invalid setting: terminalSocValuation must be one of ${TERMINAL_SOC_VALUATIONS.join(', ')}`,
    );
  }

  const sources = s.dataSources as unknown;
  if (!sources || typeof sources !== 'object' || Array.isArray(sources)) {
    throw new SettingsValidationError('Invalid setting: dataSources must be an object');
  }
  for (const [key, domain] of Object.entries(DATA_SOURCE_DOMAINS)) {
    const value = (sources as Record<string, unknown>)[key];
    if (typeof value !== 'string' || !domain.includes(value)) {
      throw new SettingsValidationError(
        `Invalid setting: dataSources.${key} must be one of ${domain.join(', ')}`,
      );
    }
  }

  // Clamp SoC percentages to [0, 100] and ensure min ≤ max.
  s.minSoc_percent = Math.round(100 * Math.max(0, Math.min(1, s.minSoc_percent / 100)));
  s.maxSoc_percent = Math.round(100 * Math.max(0, Math.min(1, s.maxSoc_percent / 100)));
  if (s.maxSoc_percent < s.minSoc_percent) {
    [s.minSoc_percent, s.maxSoc_percent] = [s.maxSoc_percent, s.minSoc_percent];
  }

  // Keep the EV charge-current window ordered; min above max is infeasible.
  if (s.evMaxChargeCurrent_A < s.evMinChargeCurrent_A) {
    [s.evMinChargeCurrent_A, s.evMaxChargeCurrent_A] = [s.evMaxChargeCurrent_A, s.evMinChargeCurrent_A];
  }

  // A negative valuation would invert the incentive and penalize EV charging.
  s.evSocValue_cents_per_kWh = Math.max(0, s.evSocValue_cents_per_kWh);

  // Trip buffer is a SoC share on top of the trip usage; clamp to a sane [0, 100].
  s.evTripSocBuffer_percent = Math.max(0, Math.min(100, s.evTripSocBuffer_percent));

  // EV charge ceiling is a share of the EV battery; clamp to [0, 100] (100 = no cap).
  s.evMaxSoc_percent = Math.max(0, Math.min(100, s.evMaxSoc_percent));

  // Whole days only; 6 extra days is the practical limit of the price forecast feed.
  s.extendedHorizonDays = Math.max(0, Math.min(6, Math.round(s.extendedHorizonDays)));

  if (![0, 30, 60].includes(s.evMinChargeBlock_minutes)) {
    throw new SettingsValidationError('Invalid setting: evMinChargeBlock_minutes must be 0, 30, or 60');
  }
  s.energyTax_eur_per_kWh = Math.round(s.energyTax_eur_per_kWh * 100000) / 100000;
  s.buyCost_eur_per_kWh = Math.round(s.buyCost_eur_per_kWh * 100000) / 100000;
  s.sellCost_eur_per_kWh = Math.round(s.sellCost_eur_per_kWh * 100000) / 100000;
  s.vat_percent = Math.round(s.vat_percent * 100) / 100;
  s.dailyGridCharges_eur_per_day = Math.round(s.dailyGridCharges_eur_per_day * 10000) / 10000;

  if (typeof s.priceForecastUrl !== 'string') {
    s.priceForecastUrl = '';
  }

  if (!Array.isArray(s.optimizerQuickSettings)) {
    s.optimizerQuickSettings = [];
  } else {
    s.optimizerQuickSettings = s.optimizerQuickSettings.filter((id): id is string => typeof id === 'string');
  }

  return s;
}

export const SETTINGS_SCHEMA_VERSION = 1;

/**
 * Bring persisted settings of any prior shape up to the current schema.
 * Version 0 = files written before versioning existed. Missing keys are
 * covered by the defaults merge in loadSettings, so v0 → v1 has no steps.
 * A newer on-disk marker is preserved through load/save (never downgraded),
 * so an upgrade after a downgrade cannot re-run migrations on migrated state.
 */
function migrateSettings(raw: Partial<Settings>): Partial<Settings> {
  const removedEvSensors = raw as Partial<Settings> & {
    evSocBmsSensor?: string;
    ev12vCurrentSensor?: string;
    ev12vSocSensor?: string;
    ev12vVoltageSensor?: string;
  };
  delete removedEvSensors.evSocBmsSensor;
  delete removedEvSensors.ev12vCurrentSensor;
  delete removedEvSensors.ev12vSocSensor;
  delete removedEvSensors.ev12vVoltageSensor;
  const version = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 0;
  if (version > SETTINGS_SCHEMA_VERSION) {
    console.warn(`settings.json schemaVersion ${version} is newer than supported ${SETTINGS_SCHEMA_VERSION}; loading best-effort`);
  }
  // Old fixed Green buy/sell thresholds are obsolete; Green now uses the
  // forecast-horizon cost objective and a replacement-cost export margin.
  delete (raw as Partial<Settings> & { minimumSellPrice_eur_per_kWh?: number }).minimumSellPrice_eur_per_kWh;
  // Removed with the Winter strategy redesign; old persisted settings are ignored.
  delete (raw as Partial<Settings> & { winterBuyPricePercentile_percent?: number }).winterBuyPricePercentile_percent;
  const legacyGreenSettings = raw as Partial<Settings> & {
    maximumBuyPrice_eur_per_kWh?: number;
    greenBuyPricePercentile_percent?: number;
    greenSellPricePercentile_percent?: number;
    greenGridImportPenalty_cents_per_kWh?: number;
  };
  delete legacyGreenSettings.maximumBuyPrice_eur_per_kWh;
  delete legacyGreenSettings.greenBuyPricePercentile_percent;
  delete legacyGreenSettings.greenSellPricePercentile_percent;
  delete legacyGreenSettings.greenGridImportPenalty_cents_per_kWh;
  return raw;
}

/**
 * Load stored settings (migrated to the current schema) or fall back to defaults.
 * This is the canonical way to read settings everywhere.
 */
export async function loadSettings(): Promise<Settings> {
  const defaults = await readJson<Settings>(DEFAULT_PATH);
  try {
    const settings = migrateSettings(await readJson<Partial<Settings>>(SETTINGS_PATH));
    const mergedDataSources = { ...defaults.dataSources, ...settings.dataSources };
    // Math.max: never downgrade a newer on-disk marker (see migrateSettings).
    return validateSettings({
      ...defaults,
      ...settings,
      dataSources: mergedDataSources,
      solverMipGapPercentByStrategy: { ...defaults.solverMipGapPercentByStrategy, ...settings.solverMipGapPercentByStrategy },
      schemaVersion: Math.max(settings.schemaVersion ?? 0, SETTINGS_SCHEMA_VERSION),
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    return validateSettings({ ...defaults, schemaVersion: SETTINGS_SCHEMA_VERSION });
  }
}

// Display preferences do not alter the optimizer's inputs or invalidate its plan.
function solverSettingsJson(settings: Settings): string {
  const {
    tableShowKwh, tableShowDess, chartViewRange, chartFlowsResolution, chartShowNetRevenue,
    pushToVictronEnabled, liveBlockGuardMode, solverBenchmarkStrategy,
    includeEnergyTaxInDayTotals,
    dailyGridCharges_eur_per_day, includeGridCharges,
    gridImportCorrectionFactor, gridExportCorrectionFactor,
    ...inputs
  } = settings;
  return JSON.stringify(inputs);
}

/**
 * Persist settings to DATA_DIR/settings.json (pretty-printed).
 * Validates and clamps before writing, so a bad payload can never poison the stored file.
 */
export async function saveSettings(settings: Settings): Promise<void> {
  const validated = validateSettings({ ...settings, schemaVersion: Math.max(settings.schemaVersion ?? 0, SETTINGS_SCHEMA_VERSION) });
  const inputsChanged = solverSettingsJson(validated) !== solverSettingsJson(await loadSettings());
  await writeJson(SETTINGS_PATH, validated);
  if (inputsChanged) bumpSolverInputsVersion();
}

/**
 * Read only the defaults (no fallback).
 */
export async function loadDefaultSettings(): Promise<Settings> {
  return readJson<Settings>(DEFAULT_PATH);
}
