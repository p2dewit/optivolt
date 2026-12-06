import { fetchEvChargingStatus, fetchHaEntityState, setEvCharging, setTrackedEvChargerState, setEvPreheat } from "./api/api.js";
import { getPlugStatus, isPlugConnectedAndLocked } from "./plug-status.js";

const SENSOR_IND_BASE = "mt-1 block text-xs";
const SENSOR_IND_NEUTRAL = `${SENSOR_IND_BASE} text-slate-500 dark:text-slate-400`;
const SENSOR_IND_SUCCESS = `${SENSOR_IND_BASE} text-emerald-600 dark:text-emerald-400`;
const SENSOR_IND_ERROR = `${SENSOR_IND_BASE} text-red-600 dark:text-red-400`;

const SENSOR_FIELDS = [
  { input: "evSocSensor", indicator: "evSocValue", row: "evTabSocRow", output: "evTabCurrentSoc", defaultUnit: "%" },
  { input: "evPlugSensor", indicator: "evPlugValue", row: "evTabPlugRow", output: "evTabPlugStatus", kind: "plug" },
  { input: "evRangeSensor", indicator: "evRangeValue", row: "evTabRangeRow", output: "evTabRange", defaultUnit: "km" },
  { input: "evAcOutPowerL1Sensor", indicator: "evAcOutPowerL1Value", defaultUnit: "W" },
  { input: "evAcOutPowerL2Sensor", indicator: "evAcOutPowerL2Value", defaultUnit: "W" },
  { input: "evVolkswagenChargingStatusSensor", indicator: "evVolkswagenChargingStatusValue" },
];

const CONFIG_FIELDS = [
  { input: "evChargeSwitch", indicator: "evChargeSwitchValue", kind: "pulse-button" },
  { input: "evClimateEntity", indicator: "evClimateValue" },
  { input: "evCarLockedEntity", indicator: "evCarLockedValue" },
  { input: "evOutsideTemperatureSensor", indicator: "evOutsideTemperatureValue", defaultUnit: "°C" },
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

function isUnavailableSensorValue(value) {
  return ["", "unknown", "unavailable", "none", "null"].includes(String(value ?? "").trim().toLowerCase());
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
  indicator.textContent = stale
    ? `Current value: ${formatSensorValue(value, unit)} · last known; HA: ${actualValue}`
    : `Current value: ${formatSensorValue(value, unit)}`;
  indicator.className = stale ? SENSOR_IND_NEUTRAL : SENSOR_IND_SUCCESS;
  indicator.dataset.haState = actualValue;
  indicator.dataset.haDisplayState = value;
  indicator.dataset.haStale = String(!!stale);
  indicator.dataset.haUnit = unit;
  indicator.dataset.haEntityId = actualEntityId || requestedEntityId;
  if (render) renderEvSensorStatus(els);
}

export function renderEvSensorStatus(els) {
  const hasConfiguredSensor = SENSOR_FIELDS.some(field => els[field.input]?.value?.trim())
    || !!els.evChargeSwitch?.value?.trim()
    || !!els.evClimateEntity?.value?.trim()
    || !!els.evOutsideTemperatureSensor?.value?.trim()
    || !!els.evWindowHeatingEntity?.value?.trim();
  if (els.evTabCurrentSocRow) els.evTabCurrentSocRow.classList.toggle('hidden', !hasConfiguredSensor);

  const socSensorConfigured = !!els.evSocSensor?.value?.trim();
  const socValue = socSensorConfigured && els.evSocValue?.dataset.haEntityId === els.evSocSensor?.value?.trim()
    ? (els.evSocValue?.dataset.evTrackedSoc ?? els.evSocValue.dataset.haDisplayState ?? els.evSocValue.dataset.haState)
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
    const output = els[field.output];
    const configured = !!input?.value?.trim();
    const value = configured && indicator?.dataset.haEntityId === input?.value?.trim()
      ? (indicator.dataset.haDisplayState ?? indicator.dataset.haState)
      : undefined;
    const stale = indicator?.dataset.haStale === "true";
    const unit = indicator?.dataset.haUnit || field.defaultUnit || "";

    if (field.output === "evTabCurrentSoc") continue;
    if (row) row.classList.toggle('hidden', !configured);
    if (!output || !configured) continue;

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
      output.textContent = value == null ? "—" : `${formatSensorValue(value, unit)}${stale ? " · last known" : ""}`;
      if (field.output === "evTabRange") {
        const rangeKm = Number.parseFloat(value ?? "");
        const maxKm = Number.parseFloat(els.evRangeGaugeMax?.value ?? "");
        const percentage = Number.isFinite(rangeKm) && Number.isFinite(maxKm) && maxKm > 0
          ? Math.max(0, Math.min(100, (rangeKm / maxKm) * 100))
          : 0;
        if (els.evTabRangeFill) els.evTabRangeFill.style.width = `${percentage}%`;
      }
    }
  }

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
      ? `Charging ${els.evTabChargingValue.dataset.confirmedCharging === "true" ? "started" : "ended"} (${new Date(confirmedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`
      : "";
  }
  if (els.evTabChargingOverride) {
    const untilMs = Date.parse(els.evTabChargingValue?.dataset.manualOverrideUntil ?? "");
    const overrideActive = els.evTabChargingValue?.dataset.manualOverride === "true"
      && Number.isFinite(untilMs) && untilMs > Date.now();
    els.evTabChargingOverride.classList.toggle("hidden", !overrideActive);
    els.evTabChargingOverride.textContent = overrideActive
      ? `Manual override until ${new Date(untilMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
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
    } else if (els.evSocValue) {
      delete els.evSocValue.dataset.evTrackedSoc;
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
    const value = matches ? (els.evSocValue?.dataset.evTrackedSoc ?? els.evSocValue?.dataset.haDisplayState ?? els.evSocValue?.dataset.haState) : undefined;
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
