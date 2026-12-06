import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { assertCondition, toHttpError } from '../http-errors.ts';
import { loadSettings } from '../services/settings-store.ts';
import { fetchHaEntityState, fetchHaHistory } from '../services/ha-client.ts';
import type { HaEntityState } from '../services/ha-client.ts';
import { getLastValidHaEntityState, isUsableHaState, saveLastValidHaEntityState } from '../services/ev-sensor-cache.ts';
import type { LastValidHaEntityState } from '../services/ev-sensor-cache.ts';
import { isAddon } from '../env.ts';

const router = express.Router();

function isConfiguredEvEntity(settings: Awaited<ReturnType<typeof loadSettings>>, entityId: string): boolean {
  return [
    settings.evSocSensor,
    settings.evPlugSensor,
    settings.evRangeSensor,
    settings.evCarLockedEntity,
    settings.evChargeSwitch,
    settings.evAcOutPowerL1Sensor,
    settings.evAcOutPowerL2Sensor,
    settings.evVolkswagenChargingStatusSensor,
    settings.evClimateEntity,
    settings.evOutsideTemperatureSensor,
    settings.evWindowHeatingEntity,
  ].some((configuredId) => typeof configuredId === 'string' && configuredId.trim() === entityId);
}

async function findLastValidFromHistory(
  settings: Awaited<ReturnType<typeof loadSettings>>,
  entityId: string,
) {
  const endTime = new Date();
  const startTime = new Date(endTime.getTime() - 24 * 60 * 60 * 1000);
  const history = await fetchHaHistory({
    haUrl: settings.haUrl,
    haToken: settings.haToken,
    entityIds: [entityId],
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
    timeoutMs: 10000,
  });
  const lastValid = history.flat()
    .filter((entry) => entry.entity_id === entityId && isUsableHaState(entry.state))
    .sort((a, b) => Date.parse(b.last_updated) - Date.parse(a.last_updated))[0];
  if (!lastValid) return null;
  return saveLastValidHaEntityState(entityId, lastValid);
}

router.get('/entity/:entityId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const entityId = req.params.entityId as string;
    assertCondition(!!entityId, 400, 'entityId is required');

    const settings = await loadSettings();
    assertCondition(
      !!settings.haUrl || isAddon(),
      422,
      'HA URL is not configured',
    );

    let state: HaEntityState & { optivolt_last_valid_state?: LastValidHaEntityState };
    try {
      state = await fetchHaEntityState({
        haUrl: settings.haUrl,
        haToken: settings.haToken,
        entityId,
      });
    } catch (error) {
      // A bad entity id or an unreachable HA is the caller's problem, not ours.
      throw toHttpError(error, 422, error instanceof Error ? error.message : 'Failed to fetch entity state');
    }

    if (isConfiguredEvEntity(settings, entityId)) {
      if (isUsableHaState(state.state)) {
        try {
          await saveLastValidHaEntityState(entityId, state);
        } catch (error) {
          console.warn('[ev-sensor-cache] Could not store the latest valid EV sensor value:', error instanceof Error ? error.message : String(error));
        }
      } else {
        let lastValid = await getLastValidHaEntityState(entityId);
        if (!lastValid) {
          try {
            lastValid = await findLastValidFromHistory(settings, entityId);
          } catch (error) {
            console.warn('[ev-sensor-cache] Could not recover the last valid EV sensor value from HA history:', error instanceof Error ? error.message : String(error));
          }
        }
        if (lastValid) state = { ...state, optivolt_last_valid_state: lastValid };
      }
    }

    res.json(state);
  } catch (error) {
    next(toHttpError(error, 500, 'Failed to read the Home Assistant entity'));
  }
});

export default router;
