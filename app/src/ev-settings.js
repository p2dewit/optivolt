import { fetchEvChargingStatus, fetchHaEntityState, setEvCharging, setTrackedEvChargerState, setTrackedEvSocPercent, setEvPreheat } from "./api/api.js";
import { getPlugStatus, isPlugConnectedAndLocked } from "./plug-status.js";
import { getUiLocale } from "./i18n.js?v=20261218-header-nl-copy-v2";

const SENSOR_IND_BASE = "mt-1 block text-xs";
const SENSOR_IND_NEUTRAL = `${SENSOR_IND_BASE} text-slate-500 dark:text-slate-400`;
const SENSOR_IND_SUCCESS = `${SENSOR_IND_BASE} text-emerald-600 dark:text-emerald-400`;
const SENSOR_IND_ERROR = `${SENSOR_IND_BASE} text-red-600 dark:text-red-400`;
const EV_LIVE_DATA_MAX_AGE_MS = 30 * 60_000;

const SENSOR_FIELDS = [
  { input: "evSocSensor", indicator: "evSocValue", row: "evTabSocRow", output: "evTabCurrentSoc", defaultUnit: "%" },
  { input: "evPlugSensor", indicator: "evPlugValue", row: "evTabPlugRow", output: "evTabPlugStatus", kind: "plug" },
  { input: "evRangeSensor", indicator: "evRangeValue", row: "evTabRangeRow", output: "evTabRange", defaultUnit: "km" },
  { input: "evChargingPowerSensor", indicator: "evChargingPowerValue", row: "evTabChargingPowerRow", output: "evTabChargingPower", defaultUnit: "W" },
  { input: "evTotalChargedSensor", indicator: "evTotalChargedValue", row: "evTabTotalChargedRow", output: "evTabTotalCharged", defaultUnit: "kWh" },
  { input: "evLastChargeSensor", indicator: "evLastChargeValue", row: "evTabLastChargeRow", output: "evTabLastCharge", defaultUnit: "kWh" },
  { input: "evAcOutPowerL1Sensor", indicator: "evAcOutPowerL1Value", defaultUnit: "W" },
  { input: "evAcOutPowerL2Sensor", indicator: "evAcOutPowerL2Value", defaultUnit: "W" },
  { input: "evVolkswagenChargingStatusSensor", indicator: "evVolkswagenChargingStatusValue" },
];
const EV_METER_OUTPUT_IDS = {
  evTabChargingPower: "ev-tab-charging-power",
  evTabTotalCharged: "ev-tab-total-charged",
  evTabLastCharge: "ev-tab-last-charge",
};

const CONFIG_FIELDS = [
  { input: "evChargeSwitch", indicator: "evChargeSwitchValue", kind: "pulse-button" },
  { input: "evClimateEntity", indicator: "evClimateValue" },
  { input: "evCarLockedEntity", indicator: "evCarLockedValue" },
  { input: "evOutsideTemperatureSensor", indicator: "evOutsideTemperatureValue", defaultUnit: "°C" },
  { input: "evRangeTemperatureSensor1", indicator: "evRangeTemperatureValue1", defaultUnit: "°C" },
  { input: "evRangeTemperatureSensor2", indicator: "evRangeTemperatureValue2", defaultUnit: "°C" },
  { input: "evWindowHeatingEntity", indicator: "evWindowHeatingValue" },
];
const ENTITY_FIELDS = [...SENSOR_FIELDS, ...CONFIG_FIELDS];
let evPictureRenderSequence = 0;
const EV_PICTURE_CACHE_VERSION = "20261202-ev-image-webview";

function resolveEvPictureSource(value) {
  const source = String(value ?? "").trim();
  if (!source) return "";
  if (/^https?:\/\//i.test(source)) {
    try {
      const url = new URL(source, window.location.href);
      // Resolve an app-hosted image relative to the iframe document. This
      // preserves its exact host, scheme, and port without relying on
      // window.location.origin (which can be opaque in older iOS webviews).
      if (url.hostname.toLowerCase() === window.location.hostname.toLowerCase()
        && url.pathname.startsWith("/ev-images/")) {
        return `${url.pathname}${url.search}${url.hash}`;
      }
    } catch {
      // Leave malformed or non-browser URLs unchanged; the image loader will report failure.
    }
    return source;
  }
  if (source.startsWith("/")) return source;
  if (source.includes("/") || source.includes("\\") || source === "." || source === "..") return "";
  return `/ev-images/${encodeURIComponent(source)}`;
}

function pngFallbackSource(source) {
  const match = source.match(/^(.*\.webp)([?#].*)?$/i);
  return match ? `${match[1].slice(0, -5)}.png${match[2] ?? ""}` : "";
}

function versionedImageSource(source) {
  const hashIndex = source.indexOf("#");
  const path = hashIndex < 0 ? source : source.slice(0, hashIndex);
  const hash = hashIndex < 0 ? "" : source.slice(hashIndex);
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}ov=${EV_PICTURE_CACHE_VERSION}${hash}`;
}

/** Load the configured car image, falling back to a transparent PNG twin if WebP cannot load. */
export function renderEvPicture(els) {
  const sequence = ++evPictureRenderSequence;
  const row = els.evTabPictureRow;
  const output = els.evTabPicture;
  if (!row || !output) return;

  row.classList.add("hidden");
  output.removeAttribute("src");
  output.onerror = null;
  output.onload = null;
  const source = resolveEvPictureSource(els.evPicture?.value);
  if (!source) return;

  // Prefer the PNG twin for WebP paths. PNG decoding is broadly supported by
  // older iOS WKWebViews, and avoiding the preload/canvas path keeps this image
  // independent of WebP decode and data-URL behavior inside HA's iframe.
  const pngSource = pngFallbackSource(source);
  const configuredImage = versionedImageSource(source);
  const pngImage = pngSource ? versionedImageSource(pngSource) : "";
  let triedConfiguredSource = !pngImage || pngImage === configuredImage;
  output.onerror = () => {
    if (sequence !== evPictureRenderSequence) return;
    if (!triedConfiguredSource) {
      triedConfiguredSource = true;
      output.src = configuredImage;
      return;
    }
    row.classList.add("hidden");
  };
  output.onload = () => {
    if (sequence === evPictureRenderSequence) row.classList.remove("hidden");
  };
  // Reveal the row immediately so an iOS load-event quirk cannot keep a valid
  // image invisible. A real failure hides it after both source attempts fail.
  row.classList.remove("hidden");
  output.src = pngImage || configuredImage;
}

function formatSensorValue(value, unit) {
  if (isUnavailableSensorValue(value)) return String(value ?? "—") || "—";
  if (unit === "%") return `${value}%`;
  return unit ? `${value} ${unit}` : String(value);
}

function formatMeterKwh(value) {
  if (isUnavailableSensorValue(value)) return String(value ?? "—") || "—";
  const parsed = Number.parseFloat(String(value).replace(",", "."));
  return Number.isFinite(parsed) ? `${parsed.toFixed(1)} kWh` : formatSensorValue(value, "kWh");
}

function isUnavailableSensorValue(value) {
  return ["", "unknown", "unavailable", "none", "null"].includes(String(value ?? "").trim().toLowerCase());
}

function readFreshTemperatureC(input, indicator, nowMs = Date.now()) {
  const entityId = input?.value?.trim();
  if (!entityId || indicator?.dataset.haEntityId !== entityId || indicator.dataset.haStale === "true") return null;
  // Use the source capture time when HA exposes one. VW Connect can refresh
  // last_updated while leaving the underlying measurement stale.
  const updatedAt = Date.parse(indicator.dataset.haCapturedAt || indicator.dataset.haUpdatedAt || "");
  const value = Number.parseFloat(indicator.dataset.haDisplayState ?? indicator.dataset.haState ?? "");
  if (!Number.isFinite(updatedAt) || nowMs - updatedAt < -60_000 || nowMs - updatedAt > 60 * 60_000
    || !Number.isFinite(value) || value < -50 || value > 70) return null;
  return value;
}

function showSensorValue(els, field, state, requestedEntityId, { render = true } = {}) {
  const actualEntityId = String(state.entity_id ?? "").trim();
  if (actualEntityId && actualEntityId !== requestedEntityId) {
    throw new Error(`HA returned ${actualEntityId} for requested entity ${requestedEntityId}`);
  }
  const indicator = els[field.indicator];
  const actualValue = String(state.state ?? "");
  const lastValid = state.optivolt_last_valid_state;
  const stale = isUnavailableSensorValue(actualValue) && lastValid && !isUnavailableSensorValue(lastValid.state);
  const value = stale ? String(lastValid.state) : actualValue;
  const attributes = stale ? lastValid.attributes : state.attributes;
  const unit = state.attributes?.unit_of_measurement || attributes?.unit_of_measurement || field.defaultUnit || "";
  if (field.kind === "pulse-button") {
    indicator.textContent = "Home Assistant pulse button found; its state is ignored";
    indicator.className = SENSOR_IND_SUCCESS;
    indicator.dataset.haEntityId = actualEntityId || requestedEntityId;
    if (render) renderEvSensorStatus(els);
    return;
  }
  if (field.kind === "plug") {
    indicator.replaceChildren(document.createTextNode("Current value: "));
    const displayedValue = document.createElement("span");
    displayedValue.dataset.i18nSkip = "";
    displayedValue.textContent = formatSensorValue(value, unit);
    indicator.append(displayedValue);
    if (stale) {
      indicator.append(document.createTextNode(" · last known; HA: "));
      const currentValue = document.createElement("span");
      currentValue.dataset.i18nSkip = "";
      currentValue.textContent = actualValue;
      indicator.append(currentValue);
    }
  } else {
    indicator.textContent = stale
      ? `Current value: ${formatSensorValue(value, unit)} · last known; HA: ${actualValue}`
      : `Current value: ${formatSensorValue(value, unit)}`;
  }
  indicator.className = stale ? SENSOR_IND_NEUTRAL : SENSOR_IND_SUCCESS;
  indicator.dataset.haState = actualValue;
  indicator.dataset.haDisplayState = value;
  indicator.dataset.haStale = String(!!stale);
  indicator.dataset.haUnit = unit;
  indicator.dataset.haDeviceClass = String(attributes?.device_class ?? "");
  indicator.dataset.haUpdatedAt = String((stale ? lastValid?.last_updated : state.last_updated) ?? "");
  indicator.dataset.haCapturedAt = String((stale ? lastValid?.attributes?.data_captured_at : state.attributes?.data_captured_at)
    ?? (stale ? lastValid?.last_updated : state.last_updated) ?? "");
  indicator.dataset.haEntityId = actualEntityId || requestedEntityId;
  if (render) renderEvSensorStatus(els);
}

function getFreshHaReading(indicator, entityId, maxAgeMs = EV_LIVE_DATA_MAX_AGE_MS) {
  if (!entityId || indicator?.dataset.haEntityId !== entityId || indicator.dataset.haStale === "true") return null;
  const value = indicator.dataset.haDisplayState ?? indicator.dataset.haState;
  const capturedAtMs = Date.parse(indicator.dataset.haCapturedAt || indicator.dataset.haUpdatedAt || "");
  const ageMs = Date.now() - capturedAtMs;
  if (value == null || !Number.isFinite(capturedAtMs) || ageMs < -60_000 || ageMs > maxAgeMs) return null;
  return { value, capturedAtMs };
}

function getLastKnownHaReading(indicator, entityId) {
  if (!entityId || indicator?.dataset.haEntityId !== entityId) return null;
  const value = indicator.dataset.haDisplayState ?? indicator.dataset.haState;
  const capturedAtMs = Date.parse(indicator.dataset.haCapturedAt || indicator.dataset.haUpdatedAt || "");
  if (value == null || isUnavailableSensorValue(value) || !Number.isFinite(capturedAtMs)) return null;
  return { value, capturedAtMs };
}

export function getEvFreshness(els) {
  const entityId = els.evSocSensor?.value?.trim();
  const indicator = els.evSocValue;
  const currentReading = getFreshHaReading(indicator, entityId);
  const lastKnownReading = getLastKnownHaReading(indicator, entityId);
  const candidate = currentReading ?? lastKnownReading;
  const parsedSoc = Number.parseFloat(candidate?.value ?? "");
  const validSoc = Number.isFinite(parsedSoc) && parsedSoc >= 0 && parsedSoc <= 100;
  const actualChargeState = String(els.evTabChargingValue?.dataset.actualCharging ?? "unknown");
  const chargeKnown = actualChargeState === "true" || actualChargeState === "false";
  const pendingCharge = els.evTabChargingValue?.dataset.pending === "true";
  const plugEntityId = els.evPlugSensor?.value?.trim();
  const plugIndicator = els.evPlugValue;
  const plugState = String(plugIndicator?.dataset.haDisplayState ?? plugIndicator?.dataset.haState ?? "")
    .trim().toLowerCase();
  const cableConnected = !!plugEntityId
    && plugIndicator?.dataset.haEntityId === plugEntityId
    && plugIndicator.dataset.haStale !== "true"
    && isPlugConnectedAndLocked(plugState);
  const currentData = validSoc && !!currentReading;
  const parkedAndIdle = validSoc && cableConnected && chargeKnown && actualChargeState === "false" && !pendingCharge;
  const dataAccepted = currentData || parkedAndIdle;
  const reading = currentData ? currentReading : parkedAndIdle ? lastKnownReading : null;
  return {
    currentData,
    parkedAndIdle,
    dataAccepted,
    reading,
    ageMs: reading ? Date.now() - reading.capturedAtMs : NaN,
  };
}

export function renderEvSensorStatus(els) {
  const hasConfiguredSensor = SENSOR_FIELDS.some(field => els[field.input]?.value?.trim())
    || !!els.evChargeSwitch?.value?.trim()
    || !!els.evClimateEntity?.value?.trim()
    || !!els.evOutsideTemperatureSensor?.value?.trim()
    || !!els.evWindowHeatingEntity?.value?.trim();
  if (els.evTabCurrentSocRow) els.evTabCurrentSocRow.classList.toggle('hidden', !hasConfiguredSensor);

  const socSensorConfigured = !!els.evSocSensor?.value?.trim();
  const socFreshness = getEvFreshness(els);
  const socReading = socFreshness.reading;
  const socValue = socSensorConfigured && els.evSocValue?.dataset.haEntityId === els.evSocSensor?.value?.trim()
    ? (socFreshness.dataAccepted ? socReading?.value : undefined)
      ?? els.evSocValue.dataset.evTrackedSoc ?? els.evSocValue.dataset.haDisplayState ?? els.evSocValue.dataset.haState
    : undefined;
  if (els.evTabSocRow) els.evTabSocRow.classList.toggle('hidden', !socSensorConfigured);
  if (els.evTabCurrentSoc && socSensorConfigured) {
    const socStale = !els.evSocValue?.dataset.evTrackedSoc && els.evSocValue?.dataset.haStale === "true";
    const socUnit = els.evSocValue?.dataset.haUnit || "%";
    const parsedSoc = Number.parseFloat(socValue ?? "");
    const displayedSoc = socUnit === "%" && Number.isFinite(parsedSoc)
      ? `${Math.round(parsedSoc)}%`
      : formatSensorValue(socValue, socUnit);
    els.evTabCurrentSoc.textContent = socValue == null ? "—" : `${displayedSoc}${socStale ? " · last known" : ""}`;
  }
  const socPercent = Number.parseFloat(socValue ?? "");
  if (els.evTabSocFill) {
    els.evTabSocFill.style.width = `${Number.isFinite(socPercent) ? Math.max(0, Math.min(100, socPercent)) : 0}%`;
  }

  for (const field of SENSOR_FIELDS) {
    const input = els[field.input];
    const indicator = els[field.indicator];
    const row = els[field.row];
    // These meter rows can be created after the initial element binding in
    // embedded Home Assistant views. Resolve them from the live DOM each time
    // so fresh HA readings still reach the visible tiles after a page reload.
    const output = EV_METER_OUTPUT_IDS[field.output]
      ? document.getElementById(EV_METER_OUTPUT_IDS[field.output])
      : els[field.output];
    const configured = !!input?.value?.trim();
    const value = configured && indicator?.dataset.haEntityId === input?.value?.trim()
      ? (indicator.dataset.haDisplayState ?? indicator.dataset.haState)
      : undefined;
    const stale = indicator?.dataset.haStale === "true";
    const unit = indicator?.dataset.haUnit || field.defaultUnit || "";

    if (field.output === "evTabCurrentSoc") continue;
    if (row && row === els.evTabTotalChargedRow) {
      // Keep the summary row present even if its optional HA meter is not configured;
      // the dash and freshness dot retain a stable position below Last charge.
      row.classList.remove('hidden');
    } else if (row) {
      row.classList.toggle('hidden', !configured);
    }
    if (!output || !configured) continue;

    if (field.output === "evTabLastCharge") {
      const charging = els.evTabChargingValue?.dataset.actualCharging === "true";
      const baseline = Number(els.evTabChargingValue?.dataset.sessionStartTotalKWh);
      const startSoc = Number(els.evTabChargingValue?.dataset.sessionStartSocPercent);
      const total = Number(els.evTotalChargedValue?.dataset.haDisplayState ?? els.evTotalChargedValue?.dataset.haState);
      const meterDeltaKWh = !els.evTotalChargedValue?.dataset.haStale
        && Number.isFinite(baseline) && Number.isFinite(total) && total >= baseline
        ? total - baseline
        : null;
      if (charging) {
        const capacityKWh = Number.parseFloat(els.evBatteryCapacity?.value ?? "");
        const efficiency = Number.parseFloat(els.evChargeEfficiency?.value ?? "") / 100;
        const socGainKWh = Number.isFinite(startSoc) && Number.isFinite(socPercent) && Number.isFinite(capacityKWh) && capacityKWh > 0 && efficiency > 0
          ? Math.max(0, socPercent - startSoc) / 100 * capacityKWh / efficiency
          : null;
        const shownKWh = meterDeltaKWh ?? socGainKWh;
        if (shownKWh != null) output.textContent = `${shownKWh.toFixed(1)} kWh · ongoing`;
        if (els.evTabLastChargeCheck) {
          const difference = meterDeltaKWh == null || socGainKWh == null ? null : Math.abs(meterDeltaKWh - socGainKWh);
          // When the SoC-derived energy is also the main fallback value, repeating it here is
          // redundant. Keep this line only when it compares two independent readings.
          els.evTabLastChargeCheck.classList.toggle("hidden", meterDeltaKWh == null);
          els.evTabLastChargeCheck.textContent = difference != null
            ? `SoC est. ${socGainKWh.toFixed(1)} kWh · Δ ${difference.toFixed(1)}`
            : meterDeltaKWh != null
              ? "SoC estimate unavailable"
              : "";
        }
        if (shownKWh != null) continue;
      }
    }
    if (field.output === "evTabLastCharge" && els.evTabLastChargeCheck) {
      els.evTabLastChargeCheck.textContent = "";
      els.evTabLastChargeCheck.classList.add("hidden");
    }

    if (field.kind === "plug") {
      const status = value == null ? null : getPlugStatus(value);
      const normalizedValue = String(value ?? "").trim().toLowerCase();
      const displayValue = ["on", "true"].includes(normalizedValue)
        ? "Connected"
        : ["off", "false"].includes(normalizedValue)
          ? "Disconnected"
          : value;
      output.textContent = value == null ? "—" : stale ? `${displayValue} · last known` : displayValue;
      output.className = `stat-value ${!stale && status?.connected ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`;
    } else {
      if (field.output === "evTabRange") {
        const rangeKmFromSensor = Number.parseFloat(value ?? "");
        const reportedSoc = Number.parseFloat(socReading?.value ?? els.evSocValue?.dataset.haDisplayState ?? "");
        const estimatedSoc = Number.parseFloat(els.evSocValue?.dataset.evTrackedSoc ?? "");
        const rangeReading = socFreshness.parkedAndIdle
          ? getLastKnownHaReading(indicator, els.evRangeSensor?.value?.trim())
          : getFreshHaReading(indicator, els.evRangeSensor?.value?.trim());
        const rangeSampleAt = rangeReading?.capturedAtMs ?? NaN;
        const socSampleAt = socReading?.capturedAtMs ?? NaN;
        const freshVehiclePair = !!socReading && !!rangeReading
          && unit.trim().toLowerCase() === "km"
          && Number.isFinite(rangeKmFromSensor) && rangeKmFromSensor >= 0
          && Math.abs(rangeSampleAt - socSampleAt) <= 30 * 60_000;
        const referenceAt = Date.parse(els.evSocValue?.dataset.evRangeReferenceAt ?? "");
        const useFreshVehiclePair = freshVehiclePair;
        const referenceSoc = useFreshVehiclePair
          ? reportedSoc
          : Number.parseFloat(els.evSocValue?.dataset.evRangeReferenceSocPercent ?? "");
        const referenceRange = useFreshVehiclePair
          ? rangeKmFromSensor
          : Number.parseFloat(els.evSocValue?.dataset.evRangeReferenceKm ?? "");
        const canEstimateRange = useFreshVehiclePair
          ? Number.isFinite(reportedSoc) && reportedSoc > 0
          : Number.isFinite(estimatedSoc)
            && unit.trim().toLowerCase() === "km"
            && (els.evSocValue?.dataset.haUnit || "%") === "%"
            && Number.isFinite(referenceRange) && referenceRange >= 0
            && Number.isFinite(referenceSoc) && referenceSoc > 0
            && estimatedSoc >= 0;
        const rangeKm = canEstimateRange
          ? useFreshVehiclePair
            ? rangeKmFromSensor
            : referenceRange * estimatedSoc / referenceSoc
          : null;
        output.textContent = canEstimateRange
          ? `${useFreshVehiclePair ? "" : "~"}${Math.round(rangeKm)} km`
          : "—";
        if (useFreshVehiclePair) {
          output.title = `Current vehicle range reading paired with SoC captured ${Math.floor((Date.now() - rangeSampleAt) / 60_000)} min ago`;
        } else if (Number.isFinite(referenceAt)) {
          const referenceTemperature = Number.parseFloat(els.evSocValue?.dataset.evRangeReferenceTemperatureC ?? "");
          output.title = Number.isFinite(referenceTemperature)
            ? `Calibrated from the vehicle app at ${referenceSoc}% SoC and ${referenceRange} km, with outside temperature ${referenceTemperature.toFixed(1)}°C`
            : `Calibrated from the vehicle app at ${referenceSoc}% SoC and ${referenceRange} km`;
        } else {
          output.title = freshVehiclePair ? "Based on a recent paired vehicle SoC and range reading" : "Waiting for a fresh paired SoC/range reading or a manual range reference";
        }
        const maxKm = Number.parseFloat(els.evRangeGaugeMax?.value ?? "");
        const percentage = Number.isFinite(rangeKm) && Number.isFinite(maxKm) && maxKm > 0
          ? Math.max(0, Math.min(100, (rangeKm / maxKm) * 100))
          : 0;
        if (els.evTabRangeFill) els.evTabRangeFill.style.width = `${percentage}%`;
      } else {
        const displayValue = field.defaultUnit === "kWh" ? formatMeterKwh(value) : formatSensorValue(value, unit);
        output.textContent = value == null ? "—" : `${displayValue}${stale ? " · last known" : ""}`;
      }
    }
  }
  const hasChargingPower = !!els.evChargingPowerSensor?.value?.trim();
  const hasLastCharge = !!els.evLastChargeSensor?.value?.trim();
  if (els.evTabMeterPairRow) els.evTabMeterPairRow.classList.toggle("hidden", !hasChargingPower && !hasLastCharge);

  const chargeConfigured = !!els.evChargeSwitch?.value?.trim();
  const chargerEnabled = els.evTabChargerValue?.dataset.chargerEnabled === "true";
  const chargerPending = els.evTabChargerValue?.dataset.pending === "true";
  if (els.evTabChargerRow) els.evTabChargerRow.classList.toggle('hidden', !chargeConfigured);
  if (els.evTabCharger) {
    els.evTabCharger.setAttribute('aria-checked', String(chargerEnabled));
    els.evTabCharger.disabled = !chargeConfigured || chargerPending;
    els.evTabCharger.classList.toggle('is-on', chargerEnabled);
    els.evTabCharger.classList.toggle('is-off', !chargerEnabled);
  }
  if (els.evTabChargerValue) {
    els.evTabChargerValue.textContent = chargerPending ? "Updating…" : (chargerEnabled ? "On" : "Off");
    els.evTabChargerValue.className = "stat-value";
    if (els.evTabCharger?.dataset.actionError) {
      els.evTabChargerValue.textContent = `Error: ${els.evTabCharger.dataset.actionError}`;
      els.evTabChargerValue.className = "stat-value text-red-600 dark:text-red-400";
    }
  }
  const actualChargeState = String(els.evTabChargingValue?.dataset.actualCharging ?? "unknown");
  const pendingCharge = els.evTabChargingValue?.dataset.pending === "true";
  const chargeKnown = actualChargeState === "true" || actualChargeState === "false";
  const chargeIsOn = actualChargeState === "true";
  const plugEntityId = els.evPlugSensor?.value?.trim();
  const plugConfigured = !!plugEntityId;
  const plugValue = !!plugEntityId && els.evPlugValue?.dataset.haEntityId === plugEntityId
    ? els.evPlugValue.dataset.haState
    : undefined;
  const outsideTemperatureEntityId = els.evOutsideTemperatureSensor?.value?.trim();
  const outsideTemperatureConfigured = !!outsideTemperatureEntityId;
  const outsideTemperatureIndicator = els.evOutsideTemperatureValue;
  const outsideTemperatureValue = outsideTemperatureConfigured
    && outsideTemperatureIndicator?.dataset.haEntityId === outsideTemperatureEntityId
    ? `${formatSensorValue(outsideTemperatureIndicator.dataset.haDisplayState ?? outsideTemperatureIndicator.dataset.haState, outsideTemperatureIndicator.dataset.haUnit || "°C")}${outsideTemperatureIndicator.dataset.haStale === "true" ? " · last known" : ""}`
    : "—";
  if (els.evTabSensorsCol) els.evTabSensorsCol.classList.toggle('hidden', !plugConfigured && !outsideTemperatureConfigured);
  if (els.evTabOutsideTemperatureRow) els.evTabOutsideTemperatureRow.classList.toggle('hidden', !outsideTemperatureConfigured);
  if (els.evTabOutsideTemperature) els.evTabOutsideTemperature.textContent = outsideTemperatureValue;
  const cableConnected = isPlugConnectedAndLocked(plugValue);
  const chargingActive = cableConnected && chargeIsOn;
  if (els.evTabChargingRow) els.evTabChargingRow.classList.toggle('hidden', !chargeConfigured);
  if (els.evTabCharging) {
    els.evTabCharging.setAttribute('aria-checked', String(chargeIsOn));
    els.evTabCharging.setAttribute('aria-disabled', String(!cableConnected || !chargeConfigured || !chargeKnown));
    els.evTabCharging.disabled = !cableConnected || !chargeConfigured || !chargeKnown || els.evTabCharging.dataset.pending === "true";
    els.evTabCharging.classList.toggle('is-disabled', !cableConnected || !chargeConfigured || !chargeKnown);
    els.evTabCharging.classList.toggle('is-on', chargingActive);
    els.evTabCharging.classList.toggle('is-off', cableConnected && chargeKnown && !chargeIsOn);
  }
  if (els.evTabChargingValue) {
    els.evTabChargingValue.textContent = pendingCharge
      ? (els.evTabChargingValue.dataset.pendingTimedOut === "true" ? "Awaiting confirmation" : "Checking…")
      : chargeKnown ? (chargeIsOn ? "On" : "Off") : "—";
    if (els.evTabCharging.dataset.actionError) {
      els.evTabChargingValue.textContent = `Error: ${els.evTabCharging.dataset.actionError}`;
      els.evTabChargingValue.className = "stat-value text-red-600 dark:text-red-400";
    } else {
      els.evTabChargingValue.className = "stat-value";
    }
  }
  if (els.evTabChargeEvent) {
    const confirmedAt = Date.parse(els.evTabChargingValue?.dataset.confirmedAt ?? "");
    const confirmedCharging = els.evTabChargingValue?.dataset.confirmation === "power-delta"
      && (els.evTabChargingValue.dataset.confirmedCharging === "true" || els.evTabChargingValue.dataset.confirmedCharging === "false");
    els.evTabChargeEvent.classList.toggle("hidden", !confirmedCharging || !Number.isFinite(confirmedAt));
    els.evTabChargeEvent.textContent = confirmedCharging && Number.isFinite(confirmedAt)
      ? `${els.evTabChargingValue.dataset.confirmedCharging === "true" ? "Charging started" : "Charging ended"} (${new Date(confirmedAt).toLocaleDateString(getUiLocale())}, ${new Date(confirmedAt).toLocaleTimeString(getUiLocale(), { hour: "2-digit", minute: "2-digit" })})`
      : "";
  }
  if (els.evTabChargingOverride) {
    const untilMs = Date.parse(els.evTabChargingValue?.dataset.manualOverrideUntil ?? "");
    const overrideActive = els.evTabChargingValue?.dataset.manualOverride === "true"
      && Number.isFinite(untilMs) && untilMs > Date.now();
    els.evTabChargingOverride.classList.toggle("hidden", !overrideActive);
    els.evTabChargingOverride.textContent = overrideActive
      ? `Manual override until ${new Date(untilMs).toLocaleTimeString(getUiLocale(), { hour: "2-digit", minute: "2-digit" })}`
      : "";
  }

  const climateEntityId = els.evClimateEntity?.value?.trim();
  const windowHeatingEntityId = els.evWindowHeatingEntity?.value?.trim();
  const climateState = !!climateEntityId && els.evClimateValue?.dataset.haEntityId === climateEntityId
    ? String(els.evClimateValue.dataset.haState ?? "").trim().toLowerCase()
    : "";
  const windowHeatingState = !!windowHeatingEntityId && els.evWindowHeatingValue?.dataset.haEntityId === windowHeatingEntityId
    ? String(els.evWindowHeatingValue.dataset.haState ?? "").trim().toLowerCase()
    : "";
  const climateKnown = !!climateState && !["unknown", "unavailable"].includes(climateState);
  const windowHeatingKnown = !!windowHeatingState && !["unknown", "unavailable"].includes(windowHeatingState);
  const preheatConfigured = !!climateEntityId || !!windowHeatingEntityId;
  const preheatIsOn = Boolean((climateKnown && climateState !== "off")
    || (windowHeatingKnown && ["on", "true", "1"].includes(windowHeatingState)));
  if (els.evTabSwitchesCol) els.evTabSwitchesCol.classList.toggle('hidden', !chargeConfigured && !preheatConfigured);
  if (els.evTabPreheatRow) els.evTabPreheatRow.classList.toggle('hidden', !preheatConfigured);
  if (els.evTabPreheat) {
    els.evTabPreheat.setAttribute('aria-checked', String(preheatIsOn));
    els.evTabPreheat.classList.toggle('is-on', preheatIsOn);
    els.evTabPreheat.disabled = !preheatConfigured || els.evTabPreheat.dataset.pending === "true";
  }
  if (els.evTabPreheatValue) {
    els.evTabPreheatValue.className = "stat-value";
    // Keep the control's visible state in sync with its switch position. If HA
    // has not returned a state yet, the inactive position is displayed as Off.
    els.evTabPreheatValue.textContent = preheatConfigured ? (preheatIsOn ? "On" : "Off") : "";
    if (els.evTabPreheat.dataset.actionError) {
      els.evTabPreheatValue.textContent = `Error: ${els.evTabPreheat.dataset.actionError}`;
      els.evTabPreheatValue.className = "stat-value text-red-600 dark:text-red-400";
    }
  }
  for (const fill of [els.evTabSocFill, els.evTabRangeFill]) {
    fill?.classList.toggle('is-charging', chargingActive);
  }
  const freshnessDot = els.evTabVehicleDataFreshness;
  if (freshnessDot) {
    const { currentData, parkedAndIdle, dataAccepted, ageMs } = socFreshness;
    freshnessDot.style.display = "inline-block";
    freshnessDot.style.backgroundColor = dataAccepted ? "#10b981" : "#ef4444";
    const description = currentData
      ? `Current eGolf data · SoC captured ${Math.floor(ageMs / 60_000)} min ago`
      : parkedAndIdle
        ? `Parked and not charging · last valid SoC ${Number.isFinite(ageMs) && ageMs >= 0 ? `captured ${Math.floor(ageMs / 60_000)} min ago` : "retained"}`
        : "eGolf data is stale or unavailable";
    freshnessDot.title = description;
    freshnessDot.setAttribute("aria-label", description);
  }
}

export async function refreshEvSensorStates(els, onStatesUpdated = null) {
  const previousSoc = getEvDisplayedSocPercent(els);
  const sensors = [
    ...ENTITY_FIELDS.map(field => ({ input: els[field.input], indicator: els[field.indicator], field })),
  ];
  await Promise.allSettled(sensors.map(async ({ input, indicator, field }) => {
    const entityId = input?.value?.trim();
    if (!entityId || !indicator) return;
    try {
      const state = await fetchHaEntityState(entityId);
      if (input.value.trim() === entityId) showSensorValue(els, field, state, entityId, { render: false });
    } catch {
      if (input.value.trim() === entityId && indicator.dataset.haEntityId === entityId) {
        const lastValue = indicator.dataset.haDisplayState ?? indicator.dataset.haState;
        if (!isUnavailableSensorValue(lastValue)) {
          indicator.dataset.haState = "unavailable";
          indicator.dataset.haDisplayState = lastValue;
          indicator.dataset.haStale = "true";
          indicator.className = SENSOR_IND_NEUTRAL;
          indicator.textContent = `Current value: ${formatSensorValue(lastValue, indicator.dataset.haUnit || field.defaultUnit || "")} · last known; HA unavailable`;
        }
      }
    }
  }));
  try {
    const status = await fetchEvChargingStatus();
    if (els.evTabChargingValue) {
      els.evTabChargingValue.dataset.actualCharging = status.pending ? "unknown" : status.charging == null ? "unknown" : String(status.charging);
      els.evTabChargingValue.dataset.confirmation = status.confirmation ?? "";
      els.evTabChargingValue.dataset.confirmedAt = status.confirmedAt ?? "";
      els.evTabChargingValue.dataset.confirmedCharging = status.charging == null ? "" : String(status.charging);
      if (status.chargingSessionStartTotalKWh != null && Number.isFinite(Number(status.chargingSessionStartTotalKWh))) {
        els.evTabChargingValue.dataset.sessionStartTotalKWh = String(status.chargingSessionStartTotalKWh);
      } else {
        delete els.evTabChargingValue.dataset.sessionStartTotalKWh;
      }
      if (status.chargingSessionStartSocPercent != null && Number.isFinite(Number(status.chargingSessionStartSocPercent))) {
        els.evTabChargingValue.dataset.sessionStartSocPercent = String(status.chargingSessionStartSocPercent);
      } else {
        delete els.evTabChargingValue.dataset.sessionStartSocPercent;
      }
      els.evTabChargingValue.dataset.pending = String(!!status.pending);
      els.evTabChargingValue.dataset.pendingTimedOut = String(!!status.pendingTimedOut);
      els.evTabChargingValue.dataset.manualOverride = String(!!status.manualOverride);
      els.evTabChargingValue.dataset.manualOverrideUntil = status.manualOverride?.until ?? "";
    }
    if (els.evTabChargerValue) {
      // The requested initial display state is Off when the persisted state is
      // not known yet; subsequent changes are stored by the correction switch.
      els.evTabChargerValue.dataset.chargerEnabled = String(status.chargerEnabled === true);
      els.evTabChargerValue.dataset.pending = "false";
    }
    if (els.evSocValue && status.estimatedSocPercent != null && Number.isFinite(Number(status.estimatedSocPercent))) {
      els.evSocValue.dataset.evTrackedSoc = String(status.estimatedSocPercent);
      els.evSocValue.dataset.evTrackedSocUpdatedAt = status.socUpdatedAt ?? "";
      els.evSocValue.dataset.evLearnedChargeEfficiency = status.learnedChargeEfficiencyPercent == null
        ? ""
        : String(status.learnedChargeEfficiencyPercent);
      els.evSocValue.dataset.evRangeReferenceSocPercent = status.rangeReferenceSocPercent == null ? "" : String(status.rangeReferenceSocPercent);
      els.evSocValue.dataset.evRangeReferenceKm = status.rangeReferenceKm == null ? "" : String(status.rangeReferenceKm);
      els.evSocValue.dataset.evRangeReferenceTemperatureC = status.rangeReferenceTemperatureC == null ? "" : String(status.rangeReferenceTemperatureC);
      els.evSocValue.dataset.evRangeReferenceAt = status.rangeReferenceAt ?? "";
      const hasRangeReference = status.rangeReferenceSocPercent != null && status.rangeReferenceKm != null && status.rangeReferenceAt;
      if (hasRangeReference && els.evManualSocPercent && document.activeElement !== els.evManualSocPercent) {
        els.evManualSocPercent.value = Number(status.estimatedSocPercent).toFixed(1);
      }
      if (hasRangeReference && els.evRangeReferenceKm && document.activeElement !== els.evRangeReferenceKm) {
        els.evRangeReferenceKm.value = String(status.rangeReferenceKm);
      }
      if (els.evManualSocStatus) {
        const learned = Number(status.learnedChargeEfficiencyPercent);
        const rangeReferenceStatus = hasRangeReference
          ? `Range reference: ${Number(status.rangeReferenceSocPercent).toFixed(1)}% / ${Math.round(Number(status.rangeReferenceKm))} km at ${Number(status.rangeReferenceTemperatureC).toFixed(1)}°C`
          : "No manual range reference saved yet";
        els.evManualSocStatus.textContent = `${rangeReferenceStatus}. ${status.learnedChargeEfficiencyPercent != null && Number.isFinite(learned)
          ? `Tracked SoC: ${Number(status.estimatedSocPercent).toFixed(1)}% · learned charging efficiency: ${learned.toFixed(1)}%`
          : `Tracked SoC: ${Number(status.estimatedSocPercent).toFixed(1)}% · corrected by new vehicle readings`}`;
        els.evManualSocStatus.className = SENSOR_IND_NEUTRAL;
      }
    } else if (els.evSocValue) {
      delete els.evSocValue.dataset.evTrackedSoc;
      delete els.evSocValue.dataset.evTrackedSocUpdatedAt;
      delete els.evSocValue.dataset.evRangeReferenceSocPercent;
      delete els.evSocValue.dataset.evRangeReferenceKm;
      delete els.evSocValue.dataset.evRangeReferenceTemperatureC;
      delete els.evSocValue.dataset.evRangeReferenceAt;
      if (els.evManualSocStatus) {
        els.evManualSocStatus.textContent = "No tracked SoC yet. A valid vehicle reading will initialize it.";
        els.evManualSocStatus.className = SENSOR_IND_NEUTRAL;
      }
    }
    if (els.evVolkswagenChargingStatusValue && status.lastVolkswagenLatencySeconds != null) {
      const current = els.evVolkswagenChargingStatusValue.dataset.haState;
      const unit = els.evVolkswagenChargingStatusValue.dataset.haUnit || "";
      const valueText = current == null ? "" : `Current value: ${formatSensorValue(current, unit)} · `;
      els.evVolkswagenChargingStatusValue.textContent = `${valueText}last caught up ${Math.floor(status.lastVolkswagenLatencySeconds / 60)}m ${Math.round(status.lastVolkswagenLatencySeconds % 60)}s after Victron`;
    }
  } catch {
    if (els.evTabChargingValue) els.evTabChargingValue.dataset.actualCharging = "unknown";
    if (els.evTabChargerValue) delete els.evTabChargerValue.dataset.pending;
  }
  renderEvSensorStatus(els);
  if (!Object.is(previousSoc, getEvDisplayedSocPercent(els))) {
    onStatesUpdated?.({ socChanged: true });
  }
}

export function getEvDisplayedSocPercent(els) {
  const matches = els.evSocValue?.dataset.haEntityId === els.evSocSensor?.value?.trim();
    const freshness = getEvFreshness(els);
    const value = matches
      ? (freshness.dataAccepted ? freshness.reading?.value : undefined)
        ?? els.evSocValue?.dataset.evTrackedSoc ?? els.evSocValue?.dataset.haDisplayState ?? els.evSocValue?.dataset.haState
      : undefined;
  const parsed = Number.parseFloat(value ?? "");
  return Number.isFinite(parsed) ? parsed : null;
}

export function wireEvSensorInputs(els, { persistConfig, persistConfigDebounced, debounceRun }) {
  const sensors = [
    ...ENTITY_FIELDS.map(field => ({ input: els[field.input], indicator: els[field.indicator], field })),
  ];

  for (const { input, indicator, field } of sensors) {
    if (!input || !indicator) continue;

    let seq = 0;

    input.addEventListener("input", () => {
      seq += 1;
      indicator.textContent = "";
      indicator.className = SENSOR_IND_NEUTRAL;
      delete indicator.dataset.haState;
      delete indicator.dataset.haDisplayState;
      delete indicator.dataset.haStale;
      delete indicator.dataset.haUnit;
      delete indicator.dataset.haEntityId;
      renderEvSensorStatus(els);
    });

    input.addEventListener("blur", async () => {
      const entityId = input.value.trim();
      if (!entityId) {
        indicator.textContent = "";
        return;
      }

      const id = ++seq;

      // Flush immediately so the server has the latest HA credentials before
      // we validate the entity.
      persistConfigDebounced.cancel();
      debounceRun.cancel();
      await persistConfig();

      if (id !== seq) return;

      try {
        const state = await fetchHaEntityState(entityId);
        if (id !== seq || input.value.trim() !== entityId) return;
        showSensorValue(els, field, state, entityId);
      } catch (err) {
        if (id !== seq) return;
        indicator.textContent = `Error: ${err.message}`;
        indicator.className = SENSOR_IND_ERROR;
        delete indicator.dataset.haState;
        delete indicator.dataset.haUnit;
        delete indicator.dataset.haEntityId;
        renderEvSensorStatus(els);
      }
    });
  }

  els.evRangeGaugeMax?.addEventListener("input", () => renderEvSensorStatus(els));
  els.evManualSocApply?.addEventListener("click", async () => {
    const percent = Number(els.evManualSocPercent?.value);
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      if (els.evManualSocStatus) {
        els.evManualSocStatus.textContent = "Enter a value between 0 and 100%.";
        els.evManualSocStatus.className = SENSOR_IND_ERROR;
      }
      return;
    }
    let rangeCalibration;
    const rangeText = String(els.evRangeReferenceKm?.value ?? "").trim();
    if (rangeText) {
      const rangeKm = Number(rangeText);
      const temperature1 = readFreshTemperatureC(els.evRangeTemperatureSensor1, els.evRangeTemperatureValue1);
      const temperature2 = readFreshTemperatureC(els.evRangeTemperatureSensor2, els.evRangeTemperatureValue2);
      if (!Number.isFinite(rangeKm) || rangeKm <= 0 || rangeKm > 1000) {
        if (els.evManualSocStatus) {
          els.evManualSocStatus.textContent = "Enter a valid app range between 0 and 1000 km.";
          els.evManualSocStatus.className = SENSOR_IND_ERROR;
        }
        return;
      }
      if (temperature1 == null || temperature2 == null) {
        if (els.evManualSocStatus) {
          els.evManualSocStatus.textContent = "Both configured outside-temperature sensors must have a fresh value before saving a range reference.";
          els.evManualSocStatus.className = SENSOR_IND_ERROR;
        }
        return;
      }
      rangeCalibration = { rangeKm, temperatureC: (temperature1 + temperature2) / 2 };
    }
    els.evManualSocApply.disabled = true;
    if (els.evManualSocStatus) {
      els.evManualSocStatus.textContent = "Saving tracked SoC…";
      els.evManualSocStatus.className = SENSOR_IND_NEUTRAL;
    }
    try {
      const result = await setTrackedEvSocPercent(percent, rangeCalibration);
      if (els.evSocValue && result.estimatedSocPercent != null) {
        els.evSocValue.dataset.evTrackedSoc = String(result.estimatedSocPercent);
        els.evSocValue.dataset.evTrackedSocUpdatedAt = result.socUpdatedAt ?? "";
        els.evSocValue.dataset.evLearnedChargeEfficiency = result.learnedChargeEfficiencyPercent == null
          ? ""
          : String(result.learnedChargeEfficiencyPercent);
      }
      await refreshEvSensorStates(els);
      if (els.evManualSocStatus) {
        els.evManualSocStatus.textContent = rangeCalibration
          ? `Tracked SoC set to ${percent.toFixed(1)}%; range calibrated to ${Math.round(rangeCalibration.rangeKm)} km at ${rangeCalibration.temperatureC.toFixed(1)}°C. A later fresh paired vehicle reading can replace this reference.`
          : `Tracked SoC corrected to ${percent.toFixed(1)}%. New vehicle readings will update it.`;
        els.evManualSocStatus.className = SENSOR_IND_SUCCESS;
      }
    } catch (error) {
      if (els.evManualSocStatus) {
        els.evManualSocStatus.textContent = `Could not update tracked SoC: ${error.message}`;
        els.evManualSocStatus.className = SENSOR_IND_ERROR;
      }
    } finally {
      els.evManualSocApply.disabled = false;
    }
  });
  els.evTabCharging?.addEventListener("click", async () => {
    if (els.evTabCharging.disabled) return;
    delete els.evTabCharging.dataset.actionError;
    const enable = els.evTabCharging.getAttribute("aria-checked") !== "true";
    els.evTabCharging.dataset.pending = "true";
    els.evTabCharging.disabled = true;
    if (els.evTabChargingValue) els.evTabChargingValue.textContent = "Updating…";
    try {
      persistConfigDebounced.cancel();
      await persistConfig();
      await setEvCharging(enable);
      await refreshEvSensorStates(els);
    } catch (error) {
      els.evTabCharging.dataset.actionError = error.message;
    } finally {
      delete els.evTabCharging.dataset.pending;
      renderEvSensorStatus(els);
    }
  });
  els.evTabCharger?.addEventListener("click", async () => {
    if (els.evTabCharger.disabled) return;
    delete els.evTabCharger.dataset.actionError;
    const enabled = els.evTabCharger.getAttribute("aria-checked") !== "true";
    if (els.evTabChargerValue) {
      els.evTabChargerValue.dataset.pending = "true";
      els.evTabChargerValue.textContent = "Updating…";
    }
    renderEvSensorStatus(els);
    try {
      await setTrackedEvChargerState(enabled);
      await refreshEvSensorStates(els);
    } catch (error) {
      els.evTabCharger.dataset.actionError = error.message;
      if (els.evTabChargerValue) delete els.evTabChargerValue.dataset.pending;
    } finally {
      renderEvSensorStatus(els);
    }
  });
  els.evTabPreheat?.addEventListener("click", async () => {
    if (els.evTabPreheat.disabled) return;
    delete els.evTabPreheat.dataset.actionError;
    const enable = els.evTabPreheat.getAttribute("aria-checked") !== "true";
    els.evTabPreheat.dataset.pending = "true";
    els.evTabPreheat.disabled = true;
    if (els.evTabPreheatValue) els.evTabPreheatValue.textContent = "Updating…";
    try {
      persistConfigDebounced.cancel();
      await persistConfig();
      await setEvPreheat(enable);
      await refreshEvSensorStates(els);
    } catch (error) {
      els.evTabPreheat.dataset.actionError = error.message;
    } finally {
      delete els.evTabPreheat.dataset.pending;
      renderEvSensorStatus(els);
    }
  });
  els.evPicture?.addEventListener("input", () => {
    if (!els.evPicture.value.trim()) renderEvPicture(els);
  });
  els.evPicture?.addEventListener("change", () => renderEvPicture(els));
  renderEvPicture(els);
}
