import { fetchDayActuals, fetchDayActualsRange } from './api/api.js';
import { drawFlowsBarStackSigned } from './charts.js?v=20261218-header-nl-copy-v2';
import { aggregateRowsHourly, dailyGridEnergyTotals, resolveFlowsResolution } from './plan-view.js';
import { mountViewToggles, subscribeViewToggles } from './view-toggles.js';
import { getPlan, subscribePlan } from './plan-store.js';
import { displayPriceRows, displayPriceTotals, priceDisplayMultiplier } from './price-display.js?v=20261215-prices-vat-v1';
import { getUiLocale, t } from './i18n.js?v=20261218-header-nl-copy-v2';

const REVENUE_KEY = 'optivolt:showActualRevenueLine';
const ACTIVE = 'rounded-full px-2.5 py-1 text-xs font-medium bg-white text-ink shadow-sm dark:bg-slate-700 dark:text-slate-100 transition-all';
const INACTIVE = 'rounded-full px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-all';
const SLOT_MS = 15 * 60_000;

function setToggle(button, active) {
  if (!button) return;
  button.className = active ? ACTIVE : INACTIVE;
  button.setAttribute('aria-pressed', String(active));
}
function euro(cents) {
  if (cents == null || !Number.isFinite(Number(cents))) return '—';
  return new Intl.NumberFormat(getUiLocale(), { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 }).format(Number(cents) / 100);
}
function formatKWh(value) {
  if (!Number.isFinite(value)) return '—';
  return `${new Intl.NumberFormat(getUiLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} kWh`;
}
function setFinancialValue(element, cents) {
  if (!element) return;
  const value = cents != null && Number.isFinite(Number(cents)) ? Number(cents) : null;
  element.textContent = euro(value);
  element.classList.toggle('financial-positive', value !== null && value > 0);
  element.classList.toggle('financial-negative', value !== null && value < 0);
}
function setNeutralFinancialValue(element, cents) {
  if (!element) return;
  element.textContent = euro(cents);
  element.classList.remove('financial-positive', 'financial-negative');
}
function formatMinutes(milliseconds) {
  if (!(milliseconds > 0)) return null;
  return `${Math.ceil(milliseconds / 60_000)} min`;
}
function addDays(key, amount) {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + amount);
  return d.toISOString().slice(0, 10);
}
function planStepMs(planRows) {
  if (!Array.isArray(planRows)) return SLOT_MS;
  for (let index = 1; index < planRows.length; index += 1) {
    const gap = Number(planRows[index]?.timestampMs) - Number(planRows[index - 1]?.timestampMs);
    if (Number.isFinite(gap) && gap > 0) return gap;
  }
  return SLOT_MS;
}
function latestPlannedDateKey(planRows, timeZone, todayKey) {
  const tomorrowKey = addDays(todayKey, 1);
  if (!Array.isArray(planRows) || planRows.length === 0) return tomorrowKey;
  const latestTimestamp = planRows.reduce((latest, row) => {
    const timestamp = Number(row?.timestampMs);
    return Number.isFinite(timestamp) ? Math.max(latest, timestamp) : latest;
  }, Number.NEGATIVE_INFINITY);
  if (!Number.isFinite(latestTimestamp)) return tomorrowKey;
  const lastCoveredMs = latestTimestamp + planStepMs(planRows) - 1;
  const planDateKey = dateKeyAt(new Date(lastCoveredMs), timeZone);
  return planDateKey > tomorrowKey ? planDateKey : tomorrowKey;
}
function dayDifference(dateKey, referenceKey) {
  return Math.round((Date.parse(`${dateKey}T00:00:00Z`) - Date.parse(`${referenceKey}T00:00:00Z`)) / 86_400_000);
}
function dateKeyAt(date, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(date).filter(p => p.type !== 'literal').map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function daySelectorLabel(dateKey, todayKey, timeZone) {
  const offset = dayDifference(dateKey, todayKey);
  const date = new Date(`${dateKey}T12:00:00Z`);
  const shortParts = Object.fromEntries(new Intl.DateTimeFormat(getUiLocale(), {
    timeZone, day: 'numeric', month: 'short',
  }).formatToParts(date).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
  const month = shortParts.month.replace(/\.$/, '');
  const shortDate = `${shortParts.day} ${month.charAt(0).toUpperCase()}${month.slice(1)}`;
  if (offset === 0) return `${t('Today')} ${shortDate}`;
  if (offset === -1) return `${t('Yesterday')} ${shortDate}`;
  if (offset === 1) return `${t('Tomorrow')} ${shortDate}`;
  return new Intl.DateTimeFormat(getUiLocale(), {
    timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  }).format(date);
}
function planAt(planRows, timestampMs) {
  if (!planRows?.length) return null;
  let stepMs = 15 * 60_000;
  for (let i = 1; i < planRows.length; i += 1) {
    const gap = planRows[i].timestampMs - planRows[i - 1].timestampMs;
    if (gap > 0) { stepMs = gap; break; }
  }
  const row = [...planRows].reverse().find(r => r.timestampMs <= timestampMs && timestampMs < r.timestampMs + stepMs);
  if (!row) return null;
  return { ...row, stepMs };
}

function planRebalanceRange(plan) {
  const window = plan?.rebalanceWindow;
  const rows = plan?.rows;
  if (!window || !Array.isArray(rows)) return null;
  const start = rows[window.startIdx];
  const last = rows[window.endIdx];
  if (!start || !last) return null;
  const stepMs = planStepMs(rows);
  return { startMs: start.timestampMs, endMs: last.timestampMs + stepMs };
}

function mapRebalanceRangeToChartRows(range, rows, stepSize_m) {
  if (!range || !Array.isArray(rows) || rows.length === 0) return null;
  const chartStepMs = Number(stepSize_m) * 60_000;
  const indexes = rows.flatMap((row, index) => {
    const rowStart = Number(row.timestampMs);
    return rowStart < range.endMs && rowStart + chartStepMs > range.startMs ? [index] : [];
  });
  return indexes.length ? { startIdx: indexes[0], endIdx: indexes[indexes.length - 1] } : null;
}

function formatTimeRange(range, timeZone) {
  if (!range) return null;
  const format = timestamp => new Intl.DateTimeFormat(getUiLocale(), {
    timeZone, hour: '2-digit', minute: '2-digit',
  }).format(new Date(timestamp));
  return `${format(range.startMs)}–${format(range.endMs)}`;
}

export function plannedRangeTotals(startMs, endMs, planRows) {
  const durationMs = endMs - startMs;
  if (!Array.isArray(planRows) || planRows.length === 0 || !(durationMs > 0)) {
    return { complete: false, coverage: 0, coveredMs: 0, totals: null };
  }
  const sorted = [...planRows].sort((a, b) => a.timestampMs - b.timestampMs);
  const stepMs = sorted.slice(1).map((row, i) => row.timestampMs - sorted[i].timestampMs).find(gap => gap > 0) ?? SLOT_MS;
  const totals = { costs_cents: 0, revenue_cents: 0, batteryCosts_cents: 0 };
  let coveredMs = 0;
  for (const row of sorted) {
    const overlapMs = Math.max(0, Math.min(endMs, row.timestampMs + stepMs) - Math.max(startMs, row.timestampMs));
    if (!overlapMs) continue;
    const fraction = overlapMs / stepMs;
    const fields = [row.importCost_cents, row.exportCost_cents, row.batteryWearCost_cents];
    if (!fields.every(value => Number.isFinite(Number(value)))) return { complete: false, coverage: coveredMs / durationMs, coveredMs, totals: null };
    totals.costs_cents += Number(row.importCost_cents) * fraction;
    totals.revenue_cents += Number(row.exportCost_cents) * fraction;
    totals.batteryCosts_cents += Number(row.batteryWearCost_cents) * fraction;
    coveredMs += overlapMs;
  }
  const complete = coveredMs >= durationMs - 1;
  return {
    complete,
    coverage: Math.min(1, coveredMs / durationMs),
    coveredMs,
    totals: coveredMs > 0 ? {
      ...totals,
      result_cents: totals.revenue_cents - totals.costs_cents - totals.batteryCosts_cents,
    } : null,
  };
}

export function plannedDayTotals(startMs, endMs, planRows) {
  const range = plannedRangeTotals(startMs, endMs, planRows);
  return range.complete ? { complete: true, totals: range.totals } : { complete: false, totals: null };
}

export function dayActualsTooltipPrices(actual, planned) {
  return {
    ic: Number.isFinite(actual?.ic) ? actual.ic : Number.isFinite(planned?.ic) ? planned.ic : null,
    ec: Number.isFinite(actual?.ec) ? actual.ec : Number.isFinite(planned?.ec) ? planned.ec : null,
  };
}

export function actualTotalsFromServer(totals) {
  if (!totals) return null;
  return {
    result_cents: Number.isFinite(totals.result_cents) ? totals.result_cents : null,
    costs_cents: Number.isFinite(totals.costs_cents) ? totals.costs_cents : null,
    revenue_cents: Number.isFinite(totals.revenue_cents) ? totals.revenue_cents : null,
    batteryCosts_cents: Number.isFinite(totals.batteryCosts_cents) ? totals.batteryCosts_cents : null,
  };
}

export function dailyGridChargeCents(dailyGridCharges_eur_per_day, includeGridCharges, priceMultiplier = 1) {
  if (!includeGridCharges) return 0;
  const amount = Number(dailyGridCharges_eur_per_day);
  if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(priceMultiplier)) return 0;
  return amount * 100 * priceMultiplier;
}

export function addDailyGridCharge(totals, dailyGridCharges_eur_per_day, includeGridCharges, priceMultiplier = 1) {
  if (!totals) return null;
  const chargeCents = dailyGridChargeCents(dailyGridCharges_eur_per_day, includeGridCharges, priceMultiplier);
  if (!chargeCents) return totals;
  const costs = Number.isFinite(totals.costs_cents) ? totals.costs_cents + chargeCents : null;
  const revenue = Number.isFinite(totals.revenue_cents) ? totals.revenue_cents : null;
  const batteryCosts = Number.isFinite(totals.batteryCosts_cents) ? totals.batteryCosts_cents : null;
  return {
    ...totals,
    costs_cents: costs,
    result_cents: costs === null || revenue === null || batteryCosts === null ? null : revenue - costs - batteryCosts,
  };
}

function addActualAndPlanned(actual, planned) {
  if (!actual) return planned?.totals ?? null;
  if (!planned?.totals) return actual;
  const costs = Number.isFinite(actual.costs_cents) ? actual.costs_cents + planned.totals.costs_cents : null;
  const revenue = Number.isFinite(actual.revenue_cents) ? actual.revenue_cents + planned.totals.revenue_cents : null;
  const batteryCosts = Number.isFinite(actual.batteryCosts_cents) ? actual.batteryCosts_cents + planned.totals.batteryCosts_cents : null;
  return {
    costs_cents: costs,
    revenue_cents: revenue,
    batteryCosts_cents: batteryCosts,
    result_cents: costs === null || revenue === null || batteryCosts === null ? null : revenue - costs - batteryCosts,
  };
}

export function initDayActuals(els) {
  if (!els.actualFlows) return;
  let payload = null;
  let plan = getPlan();
  let todayPayload = null;
  let selectedDateKey = null;
  let archiveRange = { minDate: null, maxDate: null };
  let revenue = false;
  let lastChartSignature = null;
  try { revenue = localStorage.getItem(REVENUE_KEY) === 'true'; } catch { /* Storage can be unavailable in private mode. */ }
  setToggle(els.showActualRevenue, revenue);
  const toggles = mountViewToggles(els.actualViewToggles);

  function updateNavigation() {
    const todayKey = dateKeyAt(new Date(), payload.timeZone);
    const maxDateKey = latestPlannedDateKey(plan?.rows, payload.timeZone, todayKey);
    const offset = dayDifference(payload.dateKey, todayKey);
    const selected = daySelectorLabel(payload.dateKey, todayKey, payload.timeZone);
    if (els.dayActualsPrev) {
      els.dayActualsPrev.textContent = t(offset === 0 ? '← Yesterday' : offset === 1 ? '← Today' : '← Previous day');
      els.dayActualsPrev.hidden = Boolean(archiveRange.minDate && payload.dateKey <= archiveRange.minDate);
    }
    if (els.dayActualsNext) {
      els.dayActualsNext.textContent = t(offset === 0 ? 'Tomorrow →' : 'Next day →');
      els.dayActualsNext.hidden = payload.dateKey >= maxDateKey;
    }
    if (els.dayActualsDay) els.dayActualsDay.textContent = selected;
    if (els.dayActualsDate) {
      els.dayActualsDate.value = payload.dateKey;
      els.dayActualsDate.min = archiveRange.minDate ?? todayKey;
      els.dayActualsDate.max = maxDateKey;
    }
  }

  function chartRows() {
    const start = new Date(payload.start).getTime();
    const end = new Date(payload.end).getTime();
    const now = new Date(payload.observedAt).getTime();
    const todayKey = dateKeyAt(new Date(), payload.timeZone);
    const dayOffset = dayDifference(payload.dateKey, todayKey);
    const actuals = new Map(payload.rows.map(row => [Math.floor(row.timestampMs / SLOT_MS) * SLOT_MS, row]));
    const rows = [];
    let netCents = 0;
    for (let timestampMs = start; timestampMs < end; timestampMs += SLOT_MS) {
      const actual = actuals.get(timestampMs);
      const actualUntil = Math.max(0, Math.min(SLOT_MS, now - timestampMs));
      const remaining = SLOT_MS - actualUntil;
      const useActual = dayOffset <= 0 && actualUntil > 0;
      const planned = dayOffset >= 0 && remaining > 0 ? planAt(plan?.rows, timestampMs + actualUntil) : null;
      // The flow tooltip reads quarter-hour buy/sell prices from these rows.
      // Preserve the realized prices for elapsed slots and use the optimizer's
      // prices for planned slots (including the planned remainder of today).
      const row = {
        timestampMs,
        tIdx: rows.length,
        soc_percent: null,
        dayActualsTooltip: true,
        actualStrategy: useActual && actual ? actual.strategy ?? null : null,
        plannedStrategy: planned ? plan?.strategy ?? null : null,
        strategy: useActual && actual ? actual.strategy ?? null : planned ? plan?.strategy ?? null : null,
        ...dayActualsTooltipPrices(actual, planned),
      };
      const keys = ['load', 'pv', 'imp', 'exp', 'pv2l', 'pv2b', 'pv2g', 'b2l', 'b2g', 'g2l', 'g2b', 'g2ev', 'pv2ev', 'b2ev'];
      for (const key of keys) {
        const actualPower = useActual && actual ? Number(actual[key]) || 0 : 0;
        const planPower = planned ? (Number(planned[key]) || 0) * remaining / SLOT_MS : 0;
        // Actual rows already encode their observed energy as an equivalent
        // 15-minute power value; keep that energy whole, then add only the
        // planned share after Now for a quarter that straddles the boundary.
        row[`actual_${key}`] = actualPower;
        row[`planned_${key}`] = planPower;
        row[key] = actualPower + planPower;
      }
      const actualNet = useActual && actual
        ? (Number(actual.exportCost_cents) || 0) - (Number(actual.importCost_cents) || 0) - (Number(actual.batteryWearCost_cents) || 0)
        : 0;
      const planShare = planned ? remaining / planned.stepMs : 0;
      row.source = useActual && planned ? 'mixed' : planned ? 'planned' : 'actual';
      const planNet = planned ? ((Number(planned.exportCost_cents) || 0) - (Number(planned.importCost_cents) || 0) - (Number(planned.batteryWearCost_cents) || 0)) * planShare : 0;
      netCents += actualNet + planNet;
      row.importCost_cents = (Number(actual?.importCost_cents) || 0) + (Number(planned?.importCost_cents) || 0) * planShare;
      row.exportCost_cents = (Number(actual?.exportCost_cents) || 0) + (Number(planned?.exportCost_cents) || 0) * planShare;
      row.batteryWearCost_cents = (Number(actual?.batteryWearCost_cents) || 0) + (Number(planned?.batteryWearCost_cents) || 0) * planShare;
      row.cumulativeNetCents = netCents;
      rows.push(row);
    }
    return rows;
  }

  function render() {
    if (!payload) return;
    const todayKey = dateKeyAt(new Date(), payload.timeZone);
    const dayOffset = dayDifference(payload.dateKey, todayKey);
    updateNavigation();
    const rows = chartRows();
    const energy = dailyGridEnergyTotals(rows, 15, payload.timeZone).find(day => day.date === payload.dateKey);
    const dayStartMs = new Date(payload.start).getTime();
    const dayEndMs = new Date(payload.end).getTime();
    const plannedRowsForDay = (plan?.rows ?? []).filter(row => row.timestampMs >= dayStartMs && row.timestampMs < dayEndMs);
    const planWindow = planRebalanceRange(plan);
    const dayRebalanceRange = planWindow && planWindow.startMs < dayEndMs && planWindow.endMs > dayStartMs
      ? planWindow
      : null;
    const hasEnergyData = dayOffset < 0
      ? payload.rows.length > 0
      : dayOffset === 0
        ? payload.rows.length > 0 || plannedRowsForDay.length > 0
        : plannedRowsForDay.length > 0;
    if (els.dayGridImportActual) els.dayGridImportActual.textContent = hasEnergyData ? formatKWh(energy?.actualImportKWh ?? 0) : '—';
    if (els.dayGridImportPlanned) els.dayGridImportPlanned.textContent = hasEnergyData ? formatKWh(energy?.plannedImportKWh ?? 0) : '—';
    if (els.dayGridExportActual) els.dayGridExportActual.textContent = hasEnergyData ? formatKWh(energy?.actualExportKWh ?? 0) : '—';
    if (els.dayGridExportPlanned) els.dayGridExportPlanned.textContent = hasEnergyData ? formatKWh(energy?.plannedExportKWh ?? 0) : '—';
    const priceMultiplier = priceDisplayMultiplier(els.showPricesInclVat?.checked, els.vatPercent?.value);
    const displayRows = displayPriceRows(rows, priceMultiplier);
    const resolution = resolveFlowsResolution(24);
    const visibleRows = resolution === '60' ? aggregateRowsHourly(displayRows, 15) : displayRows;
    const chartStepSize_m = resolution === '60' ? 60 : 15;
    const chartRebalanceWindow = mapRebalanceRangeToChartRows(dayRebalanceRange, visibleRows, chartStepSize_m);
    toggles.update({ hasExtended: false, resolution });
    const marker = dayOffset === 0 ? { timestampMs: new Date(payload.observedAt).getTime(), startMs: new Date(payload.start).getTime(), stepMs: chartStepSize_m * 60_000 } : null;
    const chartSignature = JSON.stringify({ resolution, revenue, marker, chartRebalanceWindow, rows: visibleRows });
    if (chartSignature !== lastChartSignature) {
      drawFlowsBarStackSigned(els.actualFlows, visibleRows, chartStepSize_m, chartRebalanceWindow, null, revenue, marker, { splitActualPlanned: true });
      lastChartSignature = chartSignature;
    }

    const dayStart = dayStartMs;
    const dayEnd = dayEndMs;
    const observedAt = new Date(payload.observedAt).getTime();
    const plannedTotals = dayOffset > 0
      ? plannedDayTotals(dayStart, dayEnd, plan?.rows)
      : null;
    const plannedRest = dayOffset === 0
      ? plannedRangeTotals(Math.max(dayStart, observedAt), dayEnd, plan?.rows)
      : null;
    const totals = dayOffset === 0
      ? addActualAndPlanned(todayPayload?.totals, plannedRest)
      : dayOffset < 0 ? payload.totals : plannedTotals?.totals;
    const displayedTotals = addDailyGridCharge(
      displayPriceTotals(actualTotalsFromServer(totals), priceMultiplier),
      els.dailyGridCharges?.value,
      els.includeGridCharges?.checked,
      priceMultiplier,
    );
    setFinancialValue(els.dayResult, displayedTotals?.result_cents);
    setNeutralFinancialValue(els.dayCosts, displayedTotals?.costs_cents);
    setFinancialValue(els.dayRevenue, displayedTotals?.revenue_cents);
    setNeutralFinancialValue(els.dayBatteryCosts, displayedTotals?.batteryCosts_cents);
    const date = payload.dateKey;
    const label = dayOffset === 0 ? 'Today' : dayOffset === -1 ? 'Yesterday' : dayOffset === 1 ? 'Tomorrow'
      : new Intl.DateTimeFormat(getUiLocale(), { timeZone: payload.timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
        .format(new Date(`${date}T12:00:00Z`));
    const at = new Intl.DateTimeFormat(getUiLocale(), { timeZone: payload.timeZone, hour: '2-digit', minute: '2-digit' }).format(new Date(payload.observedAt));
    if (dayOffset > 0) {
      const rebalancingNote = dayRebalanceRange
        ? ` ${t('Battery calibration/rebalancing planned')} ${formatTimeRange(dayRebalanceRange, payload.timeZone)}.`
        : '';
      els.dayActualsStatus.textContent = t(plannedRowsForDay.length === 0
        ? `No planned power flows available for ${label.toLowerCase()} (${date}).${rebalancingNote}`
        : plannedTotals.complete
          ? `Planned power flows and daily costs for ${label.toLowerCase()} (${date}).${rebalancingNote}`
          : `Partial plan for ${label.toLowerCase()} (${date}); daily totals appear when the plan covers the full day.${rebalancingNote}`);
      return;
    }
    const quality = payload.quality;
    const gaps = [['grid', formatMinutes(quality.missingGridMs)], ['battery', formatMinutes(quality.missingBatteryMs)], ['PV', formatMinutes(quality.missingPvMs)], ['import price', formatMinutes(quality.missingImportPriceMs)], ['export price', formatMinutes(quality.missingExportPriceMs)]].filter(([, duration]) => duration).map(([name, duration]) => `${name}: ${duration}`);
    const prefix = t(dayOffset < 0 ? `Actual power flows for ${label.toLowerCase()} (${date}).` : `Today (${date}): actual through ${at}, planned after Now.`);
    const planNote = dayOffset === 0 && observedAt < dayEnd
      ? plannedRest.coverage === 1 ? t(' Planned costs and revenue through midnight included.')
        : plannedRest.coverage > 0 ? t(` Planned costs and revenue included for ${Math.round(plannedRest.coverage * 100)}% of the remaining time.`)
          : t(' No planned costs or revenue available for the remaining time yet.')
      : '';
    els.dayActualsStatus.textContent = dayOffset === 0
      ? `${prefix}${planNote}`
      : gaps.length ? t(`${prefix} Partial data — ${gaps.join(', ')}.${planNote}`) : `${prefix}${planNote}`;
  }

  async function refresh() {
    try {
      const [nextPayload, range] = await Promise.all([
        fetchDayActuals(selectedDateKey ?? undefined),
        fetchDayActualsRange().catch(() => null),
      ]);
      payload = nextPayload;
      if (range) archiveRange = range;
      plan = getPlan();
      if (nextPayload.dateKey === dateKeyAt(new Date(), nextPayload.timeZone)) todayPayload = nextPayload;
      render();
    } catch (error) { els.dayActualsStatus.textContent = t(`Day actuals unavailable: ${error.message}`); }
  }
  els.dailyGridCharges?.addEventListener("input", render);
  els.dailyGridCharges?.addEventListener("change", render);
  els.includeGridCharges?.addEventListener("change", render);
  function changeDay(offset) {
    const base = payload?.dateKey ?? selectedDateKey ?? dateKeyAt(new Date(), payload?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'Europe/Amsterdam');
    const next = addDays(base, offset);
    const timeZone = payload?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'Europe/Amsterdam';
    const today = dateKeyAt(new Date(), timeZone);
    const maxDate = latestPlannedDateKey(plan?.rows, timeZone, today);
    if (next > maxDate || (archiveRange.minDate && next < archiveRange.minDate)) return;
    selectedDateKey = next;
    payload = null;
    void refresh();
  }
  els.dayActualsPrev?.addEventListener('click', () => changeDay(-1));
  els.dayActualsNext?.addEventListener('click', () => changeDay(1));
  els.dayActualsDate?.addEventListener('change', () => {
    if (!els.dayActualsDate.value) return;
    const timeZone = payload?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'Europe/Amsterdam';
    const today = dateKeyAt(new Date(), timeZone);
    const maxDate = latestPlannedDateKey(plan?.rows, timeZone, today);
    if (els.dayActualsDate.value > maxDate
      || (archiveRange.minDate && els.dayActualsDate.value < archiveRange.minDate)) {
      updateNavigation();
      return;
    }
    selectedDateKey = els.dayActualsDate.value;
    payload = null;
    void refresh();
  });
  els.showActualRevenue?.addEventListener('click', () => {
    revenue = !revenue; setToggle(els.showActualRevenue, revenue);
    try { localStorage.setItem(REVENUE_KEY, String(revenue)); } catch { /* Keep the in-memory choice. */ }
    render();
  });
  subscribeViewToggles(render);
  subscribePlan(nextPlan => { plan = nextPlan; render(); });
  window.addEventListener('optivolt:price-display-changed', render);
  void refresh();
  setInterval(() => { void refresh(); }, 60_000);
}
