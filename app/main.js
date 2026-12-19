import { initI18n } from "./src/i18n.js?v=20261219-soc-chart-popup-v1";
import { mountForecastAccuracyTooltip } from "./src/forecast-accuracy-tooltip.js?v=20261218-header-nl-copy-v2";
import { refreshVrmSettings, fetchForecastAccuracy, fetchStoredData } from "./src/api/api.js";
import { loadInitialConfig } from "./src/config-store.js";
import { initPredictionsTab, reloadStoredForecasts } from "./src/predictions.js?v=20261218-persist-accuracy-v1";
import {
  refreshEvSensorStates,
  wireEvSensorInputs,
} from "./src/ev-settings.js?v=20261218-header-nl-copy-v2";
import { createEvScheduleController } from "./src/ev-schedule.js";
import { mountChartPlaceholders } from "./src/chart-empty.js";
import { initOptimizerQuickSettings } from "./src/optimizer-quick-settings.js";
import { createOptimizerController } from "./src/optimizer-controller.js?v=20261219-soc-price-lines-mobile-v1";
import {
  getElements,
  wireGlobalInputs,
  wireVrmSettingInput,
} from "./src/ui-binding.js?v=20261219-soc-chart-popup-v1";
import {
  hydrateUI,
  updateTerminalCustomUI,
} from "./src/state.js?v=20261218-header-nl-copy-v2";
import { initDayActuals } from "./src/day-actuals.js?v=20261218-header-nl-copy-v2";
import { initVictronModeIndicator } from "./src/victron-mode.js";
import { initSolverBenchmark } from "./src/solver-benchmark.js";

initI18n();

const accuracyTooltip = mountForecastAccuracyTooltip([
  document.getElementById("forecast-accuracy"),
  document.getElementById("forecast-accuracy-2da"),
]);

// ---------- Helpers ----------
async function refreshForecastAccuracy() {
  const dayAheadElement = document.getElementById("forecast-accuracy");
  const twoDayAheadElement = document.getElementById("forecast-accuracy-2da");
  if (!dayAheadElement || !twoDayAheadElement) return;
  try {
    const result = await fetchForecastAccuracy();
    const updateBadge = (element, score) => {
      const value = element.querySelector(".forecast-accuracy-value");
      if (value) value.textContent = Number.isFinite(score?.scorePercent)
        ? score.scorePercent.toFixed(1) + "%"
        : "—";
      const worst = element.querySelector(".forecast-accuracy-worst");
      if (worst) {
        const date = score?.worstDailyDeliveryDay;
        const dateLabel = date
          ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`))
          : null;
        worst.textContent = Number.isFinite(score?.worstDailyWapePercent)
          ? `Max. error: ${score.worstDailyWapePercent.toFixed(1)}%${dateLabel ? ` · ${dateLabel}` : ""}`
          : "Max. error: —";
      }
      element.dataset.days = String(score?.days || 0);
    };
    updateBadge(dayAheadElement, result);
    updateBadge(twoDayAheadElement, result.twoDayAhead);
    accuracyTooltip.update(result);
  } catch (error) {
    console.warn("Could not load forecast accuracy:", error);
  }
}

function revealCards(panel) {
  const cards = panel.querySelectorAll('.card');
  cards.forEach((card, i) => {
    card.style.animationDelay = `${i * 50}ms`;
    card.classList.add('revealed');
  });
}

// ---------- DOM ----------
mountChartPlaceholders();
const els = getElements();
let evSchedule = null;
const optimizer = createOptimizerController({
  els,
  getEvEntries: () => evSchedule?.getEntries() ?? [],
  onPlanRows: (rows) => {
    evSchedule?.refreshHorizonQuickSet(rows);
    void refreshForecastAccuracy();
  },
  // The server regenerates the stored load/PV series when the horizon changes;
  // the Predictions tab caches them, so it has to re-read.
  onForecastsRefreshed: () => reloadStoredForecasts(),
  // A solve prunes EV schedule entries whose event has happened, so the page
  // re-reads them before painting the plan they belong to.
  refreshEvEntries: () => evSchedule?.loadEntries(),
  services: { fetchStoredData },
});
evSchedule = createEvScheduleController({
  els,
  onChange: () => optimizer.debounceRun(),
});
let optimizerQuickSettings = null;

// ---------- Boot ----------
boot();

function setupTabSwitcher() {
  const tabs = [
    { tab: document.getElementById('tab-optimizer'),   panel: document.getElementById('panel-optimizer') },
    { tab: document.getElementById('tab-predictions'), panel: document.getElementById('panel-predictions') },
    { tab: document.getElementById('tab-ev'),          panel: document.getElementById('panel-ev') },
    { tab: document.getElementById('tab-settings'),    panel: document.getElementById('panel-settings') },
  ].filter(t => t.tab && t.panel);

  let activeIndex = 0;
  let pendingSwitch = null;

  function activateTab(newIndex) {
    // Update tab button styles immediately (styles.css keys off aria-selected)
    tabs.forEach(({ tab }, i) => {
      tab.setAttribute('aria-selected', String(i === newIndex));
    });

    if (newIndex === activeIndex) return;

    // Cancel any in-progress transition and snap to clean state
    if (pendingSwitch !== null) {
      clearTimeout(pendingSwitch);
      pendingSwitch = null;
      tabs.forEach(({ panel }, i) => {
        panel.classList.remove('panel-exit', 'panel-enter');
        panel.classList.toggle('panel-hidden', i !== activeIndex);
      });
    }

    const outgoing = tabs[activeIndex];
    const incoming = tabs[newIndex];

    outgoing.panel.classList.add('panel-exit');

    pendingSwitch = setTimeout(() => {
      pendingSwitch = null;
      outgoing.panel.classList.add('panel-hidden');
      outgoing.panel.classList.remove('panel-exit');

      // Pre-reveal cards so they don't double-fade during the panel crossfade
      incoming.panel.querySelectorAll('.card').forEach(card => {
        card.style.animationDelay = '';
        card.classList.add('revealed');
      });

      // Show incoming, start transparent
      incoming.panel.classList.remove('panel-hidden');
      incoming.panel.classList.add('panel-enter');

      // Force reflow, then remove panel-enter to trigger fade-in transition
      incoming.panel.getBoundingClientRect();
      incoming.panel.classList.remove('panel-enter');

      activeIndex = newIndex;
    }, 200);
  }

  tabs.forEach(({ tab }, i) => tab.addEventListener('click', () => activateTab(i)));
  activateTab(0);
}

async function boot() {
  const { config: initialConfig, source } = await loadInitialConfig();

  hydrateUI(els, initialConfig);
  initSolverBenchmark();
  initDayActuals(els);
  initVictronModeIndicator(els);
  optimizer.hydrateChartPreferences(initialConfig);
  // Migrate existing browser chart choices once; thereafter the server wins.
  if (source === "api" && (initialConfig.chartViewRange == null
    || initialConfig.chartFlowsResolution == null || initialConfig.chartShowNetRevenue == null)) {
    optimizer.queuePersistSnapshot();
  }
  optimizerQuickSettings = initOptimizerQuickSettings({
    selectionInput: els.optimizerQuickSettingsSelection,
    section: els.optimizerQuickSettingsSection,
    body: els.optimizerQuickSettingsBody,
    onSelectionChange: () => {
      void optimizer.persistConfig();
    },
  });

  setupTabSwitcher();
  void refreshForecastAccuracy();
  await initPredictionsTab();

  // Wire inputs with callbacks
  wireGlobalInputs(els, {
    onInput: () => {
      optimizer.queuePersistSnapshot();
      optimizer.debounceRun();
    },
    onSave: optimizer.queuePersistSnapshot,
    onRun: optimizer.onRun,
    onTableDisplayChange: optimizer.onTableDisplayChange,
    onGuardSettingsChange: optimizer.onGuardSettingsChange,
    onPriceDisplayChange: () => {
      optimizer.renderPriceDisplay();
      window.dispatchEvent(new Event('optivolt:price-display-changed'));
    },
    updateTerminalCustomUI: () => updateTerminalCustomUI(els),
  });

  wireVrmSettingInput(els, {
    onRefresh: onRefreshVrmSettings,
  });

  wireEvSensorInputs(els, {
    persistConfig: optimizer.persistConfig,
    persistConfigDebounced: optimizer.persistConfigDebounced,
    debounceRun: optimizer.debounceRun,
  });
  evSchedule.wireEditor();
  await evSchedule.loadEntries();

  if (els.status) {
    els.status.textContent =
      source === "api" ? "Loaded settings from API." : "No settings yet (use the VRM buttons).";
  }

  // Fire-and-forget: fetch HA sensor states so the EV Status card shows current values.
  // Not awaited — HA may be slow or unconfigured; the initial solve should not wait for it.
  void refreshEvSensorStates(els, () => optimizer.refreshEvSocVisuals());
  window.setInterval(() => {
    void refreshEvSensorStates(els, () => optimizer.refreshEvSocVisuals());
  }, 60_000);
  void optimizer.refreshSocOverview();
  window.setInterval(() => { void optimizer.refreshSocOverview(); }, 60_000);

  // Reveal the cards *before* the first solve. Cards are opacity:0 until
  // revealed, so revealing afterwards left the whole panel blank for the
  // duration of the solve — including the status line and the Recompute
  // spinner, the very things meant to signal that work is in progress. On a
  // multi-day horizon that blank period is long enough to look broken.
  const optimizerPanel = document.getElementById('panel-optimizer');
  if (optimizerPanel) revealCards(optimizerPanel);

  // Initial display: paint the server's cached plan first (instant when one
  // still covers now). That single fetch also decides whether the boot solve
  // can be skipped — nothing on this page rewrites the plan's inputs any more,
  // so there is nothing to re-check. The solve is skipped only when the plan is
  // younger than one HA recompute period (the automation recomputes every
  // quarter hour, so such a plan is what a fresh solve would produce) AND no
  // solver input changed since it solved.
  const CACHED_PLAN_FRESH_MS = 16 * 60_000;
  const cached = await optimizer.loadLastPlan();
  const canSkipSolve =
    cached?.inputsCurrent === true &&
    Date.now() - cached.computedAtMs <= CACHED_PLAN_FRESH_MS;
  if (!canSkipSolve) {
    await optimizer.onRun();
  }
}

// ---------- Actions ----------
async function onRefreshVrmSettings() {
  try {
    if (els.status) els.status.textContent = "Refreshing system settings from VRM…";
    const payload = await refreshVrmSettings();
    const saved = payload?.settings || {};
    hydrateUI(els, saved);
    optimizer.hydrateChartPreferences(saved);
    optimizerQuickSettings?.refresh();
    if (els.status) els.status.textContent = "System settings saved from VRM.";
  } catch (err) {
    console.error(err);
    if (els.status) els.status.textContent = `VRM error: ${err.message}`;
  }
}
