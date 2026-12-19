// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../app/src/api/api.js?v=20261218-persist-accuracy-v1', () => ({
  fetchStoredData: vi.fn().mockResolvedValue({}),
  fetchPredictionAccuracy: vi.fn().mockResolvedValue({
    load: { recent: [{ time: 1, actual: 1200, predicted: 1000 }], accuracyCoverage: { availableCount: 2, totalCount: 2 } },
    pv: { recent: [{ time: 2, actual: 900, predicted: 850 }] },
  }),
  runCombinedForecast: vi.fn(),
  runPvForecast: vi.fn(),
}));

vi.mock('../../app/src/predictions/config-form.js', () => ({
  hydratePredictionForm: vi.fn().mockResolvedValue(undefined),
  savePredictionFormToServer: vi.fn().mockResolvedValue(undefined),
  wirePredictionForm: vi.fn(),
}));

vi.mock('../../app/src/predictions/accuracy-charts.js?v=20261218-header-nl-copy-v2', () => ({
  renderLoadAccuracyChart: vi.fn(),
  renderPvAccuracyChart: vi.fn(),
}));

vi.mock('../../app/src/predictions/forecast-chart.js', () => ({
  createForecastChartController: () => ({
    getAdjustments: () => [],
    loadAdjustments: vi.fn().mockResolvedValue(undefined),
    render: vi.fn(),
    wireAdjustmentPopover: vi.fn(),
  }),
}));

import { fetchStoredData, fetchPredictionAccuracy, runCombinedForecast } from '../../app/src/api/api.js?v=20261218-persist-accuracy-v1';
import { renderLoadAccuracyChart, renderPvAccuracyChart } from '../../app/src/predictions/accuracy-charts.js?v=20261218-header-nl-copy-v2';
import { hydratePredictionForm, savePredictionFormToServer } from '../../app/src/predictions/config-form.js';
import { initPredictionsTab } from '../../app/src/predictions.js';

afterEach(() => {
  vi.clearAllMocks();
});

describe('predictions tab boot', () => {
  it('reads stored state only — no config write, no forecast compute', async () => {
    await initPredictionsTab();

    expect(hydratePredictionForm).toHaveBeenCalledTimes(1);
    expect(fetchStoredData).toHaveBeenCalledTimes(1);
    expect(fetchPredictionAccuracy).toHaveBeenCalledTimes(1);
    expect(renderLoadAccuracyChart).toHaveBeenCalledWith([{ time: 1, actual: 1200, predicted: 1000 }]);
    expect(renderPvAccuracyChart).toHaveBeenCalledWith([{ time: 2, actual: 900, predicted: 850 }]);
    // Page load must not write the config back nor kick off a forecast run;
    // both are reserved for an explicit user action.
    expect(savePredictionFormToServer).not.toHaveBeenCalled();
    expect(runCombinedForecast).not.toHaveBeenCalled();
  });
});
