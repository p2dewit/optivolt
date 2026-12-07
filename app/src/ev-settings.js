import { fetchHaEntityState } from "./api/api.js";
import { getPlugStatus } from "./plug-status.js";

const SENSOR_IND_BASE = "mt-1 block text-xs";
const SENSOR_IND_NEUTRAL = `${SENSOR_IND_BASE} text-slate-500 dark:text-slate-400`;
const SENSOR_IND_SUCCESS = `${SENSOR_IND_BASE} text-emerald-600 dark:text-emerald-400`;
const SENSOR_IND_ERROR = `${SENSOR_IND_BASE} text-red-600 dark:text-red-400`;

const SENSOR_FIELDS = [
  { input: "evSocSensor", indicator: "evSocValue", row: "evTabSocRow", output: "evTabCurrentSoc", defaultUnit: "%" },
  { input: "evSocBmsSensor", indicator: "evSocBmsValue", defaultUnit: "%" },
  { input: "evPlugSensor", indicator: "evPlugValue", row: "evTabPlugRow", output: "evTabPlugStatus", kind: "plug" },
  { input: "evRangeSensor", indicator: "evRangeValue", row: "evTabRangeRow", output: "evTabRange", defaultUnit: "km" },
  { input: "evChargePowerSensor", indicator: "evChargePowerValue", row: "evTabChargePowerRow", output: "evTabChargePower", defaultUnit: "W", kind: "chargingMeasurement" },
  { input: "evChargeEnergySensor", indicator: "evChargeEnergyValue", row: "evTabChargeEnergyRow", output: "evTabChargeEnergy", defaultUnit: "kWh", kind: "chargingMeasurement" },
  { input: "evLastChargeEnergySensor", indicator: "evLastChargeEnergyValue", row: "evTabLastChargeEnergyRow", output: "evTabLastChargeEnergy", defaultUnit: "kWh", kind: "chargingMeasurement" },
  { input: "ev12vCurrentSensor", indicator: "ev12vCurrentValue", row: "evTab12vCurrentRow", output: "evTab12vCurrent", defaultUnit: "A" },
  { input: "ev12vSocSensor", indicator: "ev12vSocValue", row: "evTab12vSocRow", output: "evTab12vSoc", defaultUnit: "%" },
  { input: "ev12vVoltageSensor", indicator: "ev12vVoltageValue", row: "evTab12vVoltageRow", output: "evTab12vVoltage", defaultUnit: "V" },
];

function formatSensorValue(value, unit) {
  if (unit === "%") return `${value}%`;
  return unit ? `${value} ${unit}` : String(value);
}

function showSensorValue(els, field, state) {
  const indicator = els[field.indicator];
  const value = String(state.state ?? "");
  const unit = state.attributes?.unit_of_measurement || field.defaultUnit || "";
  const plugStatus = field.kind === "plug" ? getPlugStatus(value) : null;
  indicator.textContent = plugStatus
    ? `Current value: ${plugStatus.text}`
    : `Current value: ${formatSensorValue(value, unit)}`;
  indicator.className = SENSOR_IND_SUCCESS;
  indicator.dataset.haState = value;
  indicator.dataset.haUnit = unit;
  renderEvSensorStatus(els);
}

export function renderEvSensorStatus(els) {
  const hasConfiguredSensor = SENSOR_FIELDS.some(field => els[field.input]?.value?.trim());
  if (els.evTabCurrentSocRow) els.evTabCurrentSocRow.classList.toggle('hidden', !hasConfiguredSensor);

  const socBmsConfigured = !!els.evSocBmsSensor?.value?.trim();
  const socBms = els.evSocBmsValue?.dataset.haState;
  const socSensorConfigured = !!els.evSocSensor?.value?.trim();
  const rawSoc = socBmsConfigured ? socBms : els.evSocValue?.dataset.haState;
  const socNumber = rawSoc == null ? NaN : Number(rawSoc);
  const displaySoc = socBmsConfigured
    ? (Number.isFinite(socNumber) ? ((socNumber - 6) / 0.88).toFixed(2) : null)
    : rawSoc;
  if (els.evTabSocRow) els.evTabSocRow.classList.toggle('hidden', !socSensorConfigured && !socBmsConfigured);
  if (els.evTabCurrentSoc && (socSensorConfigured || socBmsConfigured)) {
    els.evTabCurrentSoc.textContent = displaySoc == null ? "—" : `${displaySoc}%`;
  }

  for (const field of SENSOR_FIELDS) {
    const input = els[field.input];
    const indicator = els[field.indicator];
    const row = els[field.row];
    const output = els[field.output];
    const configured = !!input?.value?.trim();
    const value = indicator?.dataset.haState;
    const unit = indicator?.dataset.haUnit || field.defaultUnit || "";

    if (field.output === "evTabCurrentSoc") continue;
    if (row) row.classList.toggle('hidden', !configured);
    if (!output || !configured) continue;

    if (field.kind === "plug") {
      const status = value == null ? null : getPlugStatus(value);
      output.textContent = status?.text ?? value ?? "—";
      output.className = `stat-value ${status?.connected ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`;
    } else if (field.kind === "chargingMeasurement") {
      const measurement = value?.trim() ? Number(value) : NaN;
      output.textContent = Number.isFinite(measurement)
        ? formatSensorValue((unit === "W" ? measurement / 1000 : measurement).toFixed(2), unit === "W" ? "kW" : unit)
        : "—";
    } else {
      output.textContent = value == null ? "—" : formatSensorValue(value, unit);
    }
  }
}

export async function refreshEvSensorStates(els, { chargingOnly = false } = {}) {
  const sensors = [
    ...SENSOR_FIELDS.filter(field => !chargingOnly || field.kind === "chargingMeasurement")
      .map(field => ({ input: els[field.input], indicator: els[field.indicator], field })),
  ];
  await Promise.allSettled(sensors.map(async ({ input, indicator, field }) => {
    const entityId = input?.value?.trim();
    if (!entityId || !indicator) return;
    try {
      const state = await fetchHaEntityState(entityId);
      if (input.value.trim() === entityId) showSensorValue(els, field, state);
    } catch {
      // HA not configured or entity unavailable - leave indicator as-is
    }
  }));
}

export function wireEvSensorInputs(els, { persistConfig, persistConfigDebounced, debounceRun }) {
  const sensors = [
    ...SENSOR_FIELDS.map(field => ({ input: els[field.input], indicator: els[field.indicator], field })),
  ];

  for (const { input, indicator, field } of sensors) {
    if (!input || !indicator) continue;

    let seq = 0;

    input.addEventListener("input", () => {
      indicator.textContent = "";
      indicator.className = SENSOR_IND_NEUTRAL;
      delete indicator.dataset.haState;
      delete indicator.dataset.haUnit;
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
        if (id !== seq) return;
        showSensorValue(els, field, state);
      } catch (err) {
        if (id !== seq) return;
        indicator.textContent = `Error: ${err.message}`;
        indicator.className = SENSOR_IND_ERROR;
        delete indicator.dataset.haState;
        delete indicator.dataset.haUnit;
        renderEvSensorStatus(els);
      }
    });
  }
}
