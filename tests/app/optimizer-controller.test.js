// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOptimizerController } from '../../app/src/optimizer-controller.js';
import { resetPlanStore } from '../../app/src/plan-store.js';

function checkbox(checked = false) {
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = checked;
  return input;
}

function input(value = '') {
  const element = document.createElement('input');
  element.value = value;
  return element;
}

function immediateDebounce(fn) {
  const debounced = vi.fn((...args) => fn(...args));
  debounced.cancel = vi.fn();
  return debounced;
}

function setupController(overrides = {}) {
  // Each controller subscribes to the shared plan store; drop the previous
  // test's subscriber (and its plan) before mounting a new one.
  resetPlanStore();
  const rows = [{ tIdx: 0, timestampMs: 1714586400000, soc_percent: 55 }];
  const rebalanceWindow = { startIdx: 0, endIdx: 0 };
  const summary = { netGridCost_cents: 12.5 };
  const els = {
    cap: input('9000'),
    evDepartureTime: input('2026-05-01T18:30'),
    evDepartureTargetSoc: input('80'),
    evEnabled: checkbox(true),
    evTargetSoc: input('80'),
    flows: document.createElement('canvas'),
    loadpv: document.createElement('canvas'),
    prices: document.createElement('canvas'),
    pushToVictron: checkbox(false),
    run: document.createElement('button'),
    socOverviewBatteryOpen: document.createElement('button'),
    socOverviewEvOpen: document.createElement('button'),
    socChartDialog: document.createElement('dialog'),
    socChartDialogTitle: document.createElement('h2'),
    socChartDialogCanvas: document.createElement('canvas'),
    socChartDialogClose: document.createElement('button'),
    soc: document.createElement('canvas'),
    status: document.createElement('div'),
    step: input('30'),
    table: document.createElement('table'),
    tableDess: checkbox(false),
    tableKwh: checkbox(true),
    tableUnit: document.createElement('span'),
    updateDataBeforeRun: checkbox(true),
  };
  const services = {
    debounce: vi.fn((fn) => immediateDebounce(fn)),
    drawFlowsBarStackSigned: vi.fn(),
    drawBatterySocChart: vi.fn(),
    drawEvSocChartTab: vi.fn(),
    drawLoadPvGrouped: vi.fn(),
    drawPricesStepLines: vi.fn(),
    drawSocChart: vi.fn(),
    fetchLastPlan: vi.fn().mockRejectedValue(new Error('no cached plan')),
    fetchStoredData: vi.fn().mockResolvedValue({ soc: { value: 73.5 } }),
    renderTable: vi.fn(),
    requestRemoteSolve: vi.fn().mockResolvedValue({
      initialSoc_percent: 42,
      rebalanceWindow,
      rows,
      solverStatus: 'optimal',
      summary,
      tsStart: '2026-05-01T12:00:00.000Z',
    }),
    saveConfig: vi.fn().mockResolvedValue(undefined),
    snapshotUI: vi.fn(() => ({ tableShowKwh: els.tableKwh.checked })),
    updateEvPanel: vi.fn(),
    updatePlanMeta: vi.fn(),
    updateRebalanceNudgeUI: vi.fn(),
    updateSummaryUI: vi.fn(),
  };

  const evEntries = [{ type: 'departure', time: '2026-05-01T18:30', soc_percent: 80 }];
  return {
    controller: createOptimizerController({ els, services, getEvEntries: () => evEntries, ...overrides }),
    els,
    rebalanceWindow,
    rows,
    services,
    summary,
  };
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('optimizer controller', () => {
  it('renders current battery and EV SoC in the overview meters', async () => {
    const { controller, els, services } = setupController();
    els.socOverviewBatteryValue = document.createElement('span');
    els.socOverviewBatteryMeter = document.createElement('div');
    els.socOverviewBatteryFill = document.createElement('span');
    els.socOverviewEvValue = document.createElement('span');
    els.socOverviewEvMeter = document.createElement('div');
    els.socOverviewEvFill = document.createElement('span');
    els.evSocSensor = input('sensor.e_golf_soc');
    els.evSocValue = document.createElement('span');
    els.evSocValue.dataset.haEntityId = 'sensor.e_golf_soc';
    els.evSocValue.dataset.haState = '41';
    services.fetchStoredData.mockResolvedValue({ soc: { value: 73.5 } });

    await controller.refreshSocOverview();

    expect(els.socOverviewBatteryValue.textContent).toBe('74%');
    expect(els.socOverviewBatteryFill.style.width).toBe('73.5%');
    expect(els.socOverviewBatteryMeter.getAttribute('aria-valuenow')).toBe('74');
    expect(els.socOverviewEvValue.textContent).toBe('41%');
    expect(els.socOverviewEvFill.style.width).toBe('41%');
  });

  it('opens the matching battery-only or EV SoC chart from the SoC icons', async () => {
    const { controller, els, rows, services } = setupController();
    await controller.onRun();
    document.documentElement.lang = 'nl-NL';

    els.socOverviewBatteryOpen.click();
    expect(els.socChartDialogTitle.textContent).toBe('Batterij SoC');
    expect(els.socChartDialog.hasAttribute('open')).toBe(true);
    expect(services.drawBatterySocChart).toHaveBeenCalledWith(els.socChartDialogCanvas, rows, 30, null);
    expect(services.drawEvSocChartTab).not.toHaveBeenCalled();

    els.socChartDialogClose.click();
    expect(els.socChartDialog.hasAttribute('open')).toBe(false);

    els.socOverviewEvOpen.click();
    expect(els.socChartDialogTitle.textContent).toBe('EV SoC');
    expect(services.drawEvSocChartTab).toHaveBeenCalledWith(
      els.socChartDialogCanvas,
      rows,
      expect.objectContaining({
        currentSocPercent: null,
        includeEnergyPrices: true,
        pricesKnownUntilMs: null,
      }),
    );
    document.documentElement.lang = 'en';
  });

  it('persists settings, solves remotely, and renders optimizer outputs', async () => {
    const { controller, els, rebalanceWindow, rows, services, summary } = setupController();

    await controller.onRun();

    expect(services.saveConfig).toHaveBeenCalledWith({ tableShowKwh: true });
    expect(services.requestRemoteSolve).toHaveBeenCalledWith({
      updateData: true,
      writeToVictron: false,
    });
    // Plan end is the last planned slot's start, not the boundary after it.
    expect(services.updatePlanMeta).toHaveBeenCalledWith(
      els,
      '2026-05-01T12:00:00.000Z',
      1714586400000,
    );
    expect(services.updateSummaryUI).toHaveBeenCalledWith(els, summary);
    expect(services.updateRebalanceNudgeUI).toHaveBeenCalledWith(els, null);

    const tableArgs = services.renderTable.mock.calls[0][0];
    expect(tableArgs.rows).toBe(rows);
    expect(tableArgs.cfg).toEqual({ batteryCapacity_Wh: 9000, stepSize_m: 30 });
    expect(tableArgs.targets).toEqual({ table: els.table, tableUnit: els.tableUnit });
    expect(tableArgs.showKwh).toBe(true);
    expect(tableArgs.showDess).toBe(false);
    expect(tableArgs.rebalanceWindow).toEqual(rebalanceWindow);
    expect(tableArgs.evSettings).toEqual({
      arrivals: [],
      departures: ['2026-05-01T18:30'],
      trips: [],
    });

    expect(services.drawFlowsBarStackSigned).toHaveBeenCalledWith(
      els.flows,
      rows,
      30,
      rebalanceWindow,
      tableArgs.evSettings,
      false,
      null,
      expect.objectContaining({ dailyGridTotals: expect.any(Array) }),
    );
    expect(services.drawSocChart).toHaveBeenCalledWith(els.soc, rows, 30, tableArgs.evSettings, null);
    expect(services.drawPricesStepLines).toHaveBeenCalledWith(els.prices, rows, 30, null);
    expect(services.drawLoadPvGrouped).toHaveBeenCalledWith(els.loadpv, rows, 30);
    expect(services.updateEvPanel).toHaveBeenCalledWith(els, rows, summary, 30, tableArgs.evSettings);
    expect(els.status.textContent).toBe('Plan calculated locally · not sent to Victron');
    expect(els.run.disabled).toBe(false);
    expect(els.run.classList.contains('loading')).toBe(false);
  });

  it('finishes a local recompute without losing the last Victron push time', async () => {
    const { controller, els, rows, services, summary } = setupController();
    const lastPushAtMs = Date.now() - 10 * 60_000;
    services.fetchLastPlan.mockResolvedValue({
      computedAtMs: lastPushAtMs,
      initialSoc_percent: 42,
      inputsCurrent: true,
      lastVictronPushAtMs: lastPushAtMs,
      rows,
      summary,
      tsStart: '2026-05-01T12:00:00.000Z',
    });
    await controller.loadLastPlan();

    services.requestRemoteSolve.mockResolvedValue({
      computedAtMs: Date.now(),
      initialSoc_percent: 42,
      rebalanceWindow: { startIdx: 0, endIdx: 0 },
      rows,
      solverStatus: 'optimal',
      summary,
      tsStart: '2026-05-01T12:00:00.000Z',
    });
    els.pushToVictron.checked = false;
    await controller.onRun();

    expect(els.status.textContent).toContain('Plan calculated locally');
    expect(els.status.textContent).toContain('not sent to Victron');
    expect(els.status.textContent).toContain('last Victron push');
    expect(els.status.textContent).not.toBe('Calculating…');
  });

  it('keeps a solved plan on screen when rendering throws', async () => {
    const { controller, els, services, summary } = setupController();
    services.drawSocChart.mockImplementation(() => {
      throw new Error('canvas exploded');
    });

    await controller.onRun();

    // The solve succeeded — and may already have been written to Victron — so the summary must
    // survive, and the failure has to read as a display problem rather than a planning one.
    expect(services.updateSummaryUI).toHaveBeenCalledWith(els, summary);
    expect(services.updateSummaryUI).not.toHaveBeenCalledWith(els, null);
    expect(els.status.textContent).toBe('Plan calculated, but display failed: canvas exploded');
    expect(els.run.disabled).toBe(false);
  });

  it('reports a failed solve and clears the summary', async () => {
    const { controller, els, services } = setupController();
    services.requestRemoteSolve.mockRejectedValue(new Error('solver unavailable'));

    await controller.onRun();

    expect(services.updateSummaryUI).toHaveBeenCalledWith(els, null);
    expect(els.status.textContent).toBe('Error: solver unavailable');
    expect(els.run.disabled).toBe(false);
  });

  it('renders the EV panel when the EV toggle is off', async () => {
    const { controller, els, services } = setupController();
    els.evEnabled.checked = false;

    await controller.onRun();

    // getEvSettings returns null with EV off; the panel has to survive it.
    expect(services.updateEvPanel).toHaveBeenCalledWith(els, expect.anything(), expect.anything(), 30, null);
    expect(els.status.textContent).toBe('Plan calculated locally · not sent to Victron');
  });

  it('re-renders cached table rows when table display toggles change', async () => {
    const { controller, els, services } = setupController();
    await controller.onRun();
    services.renderTable.mockClear();
    services.saveConfig.mockClear();

    els.tableKwh.checked = false;
    controller.onTableDisplayChange({ currentTarget: els.tableKwh });
    await Promise.resolve();

    expect(services.renderTable).toHaveBeenCalledTimes(1);
    expect(services.renderTable.mock.calls[0][0].showKwh).toBe(false);
    expect(services.saveConfig).toHaveBeenCalledWith({ tableShowKwh: false });
  });

  it('marks the chart placeholders as calculating while a solve is in flight', async () => {
    document.body.innerHTML = `
      <div id="panel-optimizer"><div class="chart-empty"><span>Run the optimizer to see results</span></div></div>
      <div id="panel-ev"><div class="chart-empty"><span>Run the optimizer to see results</span></div></div>`;
    const texts = () => [...document.querySelectorAll('.chart-empty span')].map(s => s.textContent);

    const { controller, services } = setupController();
    let releaseSolve;
    services.requestRemoteSolve.mockImplementation(
      () => new Promise(resolve => { releaseSolve = resolve; }),
    );

    const run = controller.onRun();
    // Set synchronously, before the awaited config persist.
    expect(texts()).toEqual(['Calculating…', 'Calculating…']);

    await new Promise(resolve => setTimeout(resolve, 0));
    expect(texts()).toEqual(['Calculating…', 'Calculating…']);

    releaseSolve({ rows: [], solverStatus: 'Optimal', summary: {} });
    await run;
  });

  it('restores the actionable placeholder when a solve fails', async () => {
    document.body.innerHTML =
      '<div id="panel-optimizer"><div class="chart-empty"><span>x</span></div></div>';

    const { controller, services } = setupController();
    services.requestRemoteSolve.mockRejectedValue(new Error('boom'));

    await controller.onRun();

    expect(document.querySelector('.chart-empty span').textContent)
      .toBe('Run the optimizer to see results');
  });

  it('renders the server-cached plan without solving and returns the payload', async () => {
    const { controller, els, rows, services, summary } = setupController();
    const payload = {
      computedAtMs: Date.now() - 5 * 60_000,
      initialSoc_percent: 42,
      inputsCurrent: true,
      rows,
      solverStatus: 'optimal',
      summary,
      tsStart: '2026-05-01T12:00:00.000Z',
    };
    services.fetchLastPlan.mockResolvedValue(payload);

    await expect(controller.loadLastPlan()).resolves.toBe(payload);

    expect(services.requestRemoteSolve).not.toHaveBeenCalled();
    expect(services.updateSummaryUI).toHaveBeenCalledWith(els, summary);
    expect(services.renderTable).toHaveBeenCalledTimes(1);
    expect(services.updateEvPanel).toHaveBeenCalledWith(els, rows, summary, 30, expect.anything());
    expect(els.status.textContent).toMatch(/^Loaded existing plan \(\d{2}:\d{2}\)$/);
  });

  it('reports no cached plan without touching the UI', async () => {
    const { controller, els, services } = setupController();

    // 404 surfaces as a rejection from the API client.
    await expect(controller.loadLastPlan()).resolves.toBeNull();

    // An empty plan is equally unusable.
    services.fetchLastPlan.mockResolvedValue({ rows: [] });
    await expect(controller.loadLastPlan()).resolves.toBeNull();

    expect(services.updateSummaryUI).not.toHaveBeenCalled();
    expect(services.renderTable).not.toHaveBeenCalled();
    expect(els.status.textContent).toBe('');
  });

  it('discards a solve response that a newer run superseded', async () => {
    const { controller, els, services } = setupController();
    const releases = [];
    services.requestRemoteSolve.mockImplementation(
      () => new Promise(resolve => { releases.push(resolve); }),
    );

    const stale = controller.onRun();
    const fresh = controller.onRun();
    await new Promise(resolve => setTimeout(resolve, 0));

    releases[1]({
      rows: [{ tIdx: 0, timestampMs: 1714586400000, soc_percent: 55 }],
      solverStatus: 'optimal',
      summary: { netGridCost_cents: 1 },
    });
    await fresh;
    expect(els.status.textContent).toBe('Plan calculated locally · not sent to Victron');
    services.updateSummaryUI.mockClear();
    services.renderTable.mockClear();

    // The older solve lands last; nothing it carries may reach the UI.
    releases[0]({
      rows: [{ tIdx: 0, timestampMs: 1714586400000, soc_percent: 99 }],
      solverStatus: 'infeasible',
      summary: { netGridCost_cents: 999 },
    });
    await stale;

    expect(services.updateSummaryUI).not.toHaveBeenCalled();
    expect(services.renderTable).not.toHaveBeenCalled();
    expect(els.status.textContent).toBe('Plan calculated locally · not sent to Victron');
    expect(els.run.disabled).toBe(false);
    expect(els.run.classList.contains('loading')).toBe(false);
  });

  it('discards a stale solve failure instead of clearing a newer plan', async () => {
    const { controller, els, services } = setupController();
    let failStale;
    services.requestRemoteSolve.mockImplementationOnce(
      () => new Promise((_resolve, reject) => { failStale = reject; }),
    );

    const stale = controller.onRun();
    await controller.onRun();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(els.status.textContent).toBe('Plan calculated locally · not sent to Victron');

    failStale(new Error('solver unavailable'));
    await stale;

    expect(services.updateSummaryUI).not.toHaveBeenCalledWith(els, null);
    expect(els.status.textContent).toBe('Plan calculated locally · not sent to Victron');
  });

  it('drops a cached plan that arrives after a newer solve', async () => {
    const { controller, els, services } = setupController();
    let releaseCached;
    services.fetchLastPlan.mockImplementation(
      () => new Promise(resolve => { releaseCached = resolve; }),
    );

    const cached = controller.loadLastPlan();
    await controller.onRun();
    expect(els.status.textContent).toBe('Plan calculated locally · not sent to Victron');
    services.updateSummaryUI.mockClear();

    releaseCached({
      inputsCurrent: true,
      rows: [{ tIdx: 0, timestampMs: 1714586400000, soc_percent: 12 }],
      summary: { netGridCost_cents: 999 },
    });
    await expect(cached).resolves.toBeNull();

    expect(services.updateSummaryUI).not.toHaveBeenCalled();
    expect(els.status.textContent).toBe('Plan calculated locally · not sent to Victron');
  });

  it('re-reads the cached forecasts when the server regenerated them', async () => {
    const onForecastsRefreshed = vi.fn();
    const { controller, services } = setupController({ onForecastsRefreshed });
    services.saveConfig.mockResolvedValue({ forecastsRefreshed: true });

    await controller.persistConfig();

    expect(onForecastsRefreshed).toHaveBeenCalledTimes(1);
  });

  it('leaves the cached forecasts alone when the server did not regenerate', async () => {
    const onForecastsRefreshed = vi.fn();
    const { controller, services } = setupController({ onForecastsRefreshed });
    services.saveConfig.mockResolvedValue({ forecastsRefreshed: false });

    await controller.persistConfig();

    expect(onForecastsRefreshed).not.toHaveBeenCalled();
  });

  it('paints the plan with the EV entries refreshed by the solve', async () => {
    // The solve prunes an entry whose event has happened; the annotations must follow.
    let evEntries = [{ type: 'arrival', time: '2026-05-01T15:00' }];
    const refreshEvEntries = vi.fn(async () => { evEntries = []; });
    const { controller, services } = setupController({
      getEvEntries: () => evEntries,
      refreshEvEntries,
    });

    await controller.onRun();

    expect(refreshEvEntries).toHaveBeenCalledTimes(1);
    expect(services.drawSocChart.mock.calls.at(-1)[3]).toEqual({
      arrivals: [],
      departures: [],
      trips: [],
    });
  });

  it('still paints a solved plan when the EV entry refresh fails', async () => {
    const refreshEvEntries = vi.fn().mockRejectedValue(new Error('offline'));
    const { controller, els, services } = setupController({ refreshEvEntries });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await controller.onRun();

    expect(services.updateSummaryUI).toHaveBeenCalledWith(els, expect.objectContaining({ netGridCost_cents: 12.5 }));
    expect(els.status.textContent).toBe('Plan calculated locally · not sent to Victron');
  });
});
