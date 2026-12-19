import { getJson, postJson } from "./client.js";

// --- Settings ---
export async function fetchStoredSettings() {
  const settings = await getJson("/settings");
  if (settings && typeof settings === "object") {
    return settings;
  }
  return {};
}

export function saveStoredSettings(config) {
  return postJson("/settings", config);
}

// --- Solver ---
export function requestRemoteSolve(body = {}) {
  return postJson("/calculate", body);
}

// The server's cached last plan; 404s (throws) when none is current.
export function fetchLastPlan() {
  return getJson("/calculate/last");
}
export const startSolverBenchmark = (strategy) => postJson("/solver/benchmark", { strategy });
export const fetchSolverBenchmark = (id) => getJson(`/solver/benchmark/${encodeURIComponent(id)}`);

// --- Data ---
export function fetchStoredData() {
  return getJson("/data");
}

// --- VRM ---
export function refreshVrmSettings() {
  return postJson("/vrm/refresh-settings", {});
}

// --- Home Assistant ---
export function fetchHaEntityState(entityId) {
  return getJson(`/ha/entity/${encodeURIComponent(entityId)}`);
}
export const setEvPreheat = (enabled) => postJson('/ev/preheat', { enabled });
export const setEvCharging = (enabled) => postJson('/ev/charging', { enabled });
export const setTrackedEvChargerState = (enabled) => postJson('/ev/charger-state', { enabled });
export const fetchEvChargingStatus = () => getJson('/ev/charging/status');
export const setTrackedEvSocPercent = (percent, rangeCalibration = null) => postJson('/ev/soc/correction', { percent, ...(rangeCalibration ?? {}) });

// --- EV ---
export const fetchEvSchedule = () => getJson('/ev/schedule');
export const fetchEvCurrent = () => getJson('/ev/current');
export const fetchEvScheduleEntries = () => getJson('/ev/schedule-entries');
export const createEvScheduleEntry = (entry) => postJson('/ev/schedule-entries', entry);
export const updateEvScheduleEntry = (id, entry) => postJson(`/ev/schedule-entries/${encodeURIComponent(id)}`, entry, { method: 'PATCH' });
export const deleteEvScheduleEntry = (id) => postJson(`/ev/schedule-entries/${encodeURIComponent(id)}`, {}, { method: 'DELETE' });
export const fetchEvRecurringTargets = () => getJson('/ev/recurring-targets');
export const createEvRecurringTarget = (target) => postJson('/ev/recurring-targets', target);
export const updateEvRecurringTarget = (id, target) => postJson(`/ev/recurring-targets/${encodeURIComponent(id)}`, target, { method: 'PATCH' });
export const deleteEvRecurringTarget = (id) => postJson(`/ev/recurring-targets/${encodeURIComponent(id)}`, {}, { method: 'DELETE' });
export const fetchEvTripPresets = () => getJson('/ev/trip-presets');
export const saveEvTripPreset = (preset) => postJson('/ev/trip-presets', preset, { method: 'PUT' });
export const deleteEvTripPreset = (id) => postJson(`/ev/trip-presets/${encodeURIComponent(id)}`, {}, { method: 'DELETE' });

// --- Predictions ---
export const fetchPredictionConfig = () => getJson('/predictions/config');
export const savePredictionConfig = (c) => postJson('/predictions/config', c);
export const runValidation = () => postJson('/predictions/validate', {});
export const runLoadForecast = () => postJson('/predictions/load/forecast', {});
export const runPvForecast = () => postJson('/predictions/pv/forecast', {});
export const runCombinedForecast = () => postJson('/predictions/forecast', {});
export const fetchForecast = runCombinedForecast;
export const fetchPredictionAdjustments = () => getJson('/predictions/adjustments');
export const createPredictionAdjustment = (adjustment) => postJson('/predictions/adjustments', adjustment);
export const updatePredictionAdjustment = (id, adjustment) => postJson(`/predictions/adjustments/${encodeURIComponent(id)}`, adjustment, { method: 'PATCH' });
export const deletePredictionAdjustment = (id) => postJson(`/predictions/adjustments/${encodeURIComponent(id)}`, {}, { method: 'DELETE' });

// --- Forecast accuracy ---
export const fetchForecastAccuracy = () => getJson('/forecast-accuracy');
export const fetchPredictionAccuracy = () => getJson('/predictions/accuracy', { headers: { 'Cache-Control': 'no-cache' } });
export const fetchLiveBlockGuardStatus = () => getJson('/live-block-guard');
export const refreshLiveBlockGuard = () => postJson('/live-block-guard/refresh', {});
export const updateLiveBlockGuardMonitorPlan = (plan) => postJson('/live-block-guard/monitor-plan', { plan });
export const fetchVictronMode = () => getJson('/victron/mode');
export const fetchVictronPlanStatus = () => getJson('/victron/plan-status');
export const fetchDayActuals = (dateKey) => getJson(`/day-actuals${dateKey ? `?date=${encodeURIComponent(dateKey)}` : ''}`);
export const fetchDayActualsRange = () => getJson('/day-actuals/range');
