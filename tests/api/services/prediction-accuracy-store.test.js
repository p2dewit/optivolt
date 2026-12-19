import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

let dataDir;
let previousDataDir;
let importCounter = 0;

beforeEach(async () => {
  previousDataDir = process.env.DATA_DIR;
  dataDir = await mkdtemp(path.join(tmpdir(), 'optivolt-prediction-accuracy-'));
  process.env.DATA_DIR = dataDir;
});

afterEach(async () => {
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  await rm(dataDir, { recursive: true, force: true });
});

async function importStore() {
  importCounter += 1;
  return import('../../../api/services/prediction-accuracy-store.ts?t=' + Date.now() + '-' + importCounter);
}

describe('prediction accuracy store', () => {
  it('starts empty and stores the latest accuracy series for page reloads', async () => {
    const store = await importStore();
    expect(await store.getPredictionAccuracySnapshot()).toEqual({ load: null, pv: null });

    await store.savePredictionAccuracy({
      load: {
        recent: [
          { time: 2000, actual: 1200, predicted: 1000, ignored: 'large payload' },
          { time: 1000, actual: null, predicted: 900 },
        ],
        accuracyCoverage: { availableCount: 2, totalCount: 3 },
      },
      pv: { recent: [{ time: 1500, actual: 500, predicted: 600, ghiClear_W_per_m2: 900 }] },
    });

    const snapshot = await store.getPredictionAccuracySnapshot();
    expect(snapshot.load).toMatchObject({
      recent: [
        { time: 1000, actual: null, predicted: 900 },
        { time: 2000, actual: 1200, predicted: 1000 },
      ],
      accuracyCoverage: { availableCount: 2, totalCount: 3 },
    });
    expect(snapshot.pv.recent).toEqual([{ time: 1500, actual: 500, predicted: 600 }]);
    expect(Date.parse(snapshot.load.updatedAt)).not.toBeNaN();
    const raw = JSON.parse(await readFile(path.join(dataDir, 'prediction-accuracy.json'), 'utf8'));
    expect(raw.pv.updatedAt).toBe(snapshot.pv.updatedAt);
  });

  it('updates one chart while retaining the other chart snapshot', async () => {
    const store = await importStore();
    await store.savePredictionAccuracy({ load: { recent: [{ time: 1, actual: 2, predicted: 3 }] } });
    const first = await store.getPredictionAccuracySnapshot();

    await store.savePredictionAccuracy({ pv: { recent: [{ time: 4, actual: 5, predicted: 6 }] } });
    const second = await store.getPredictionAccuracySnapshot();

    expect(second.load).toEqual(first.load);
    expect(second.pv.recent).toEqual([{ time: 4, actual: 5, predicted: 6 }]);
  });
});
