import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { assertCondition, toHttpError } from '../http-errors.ts';
import { getLastPlan } from '../services/planner-service.ts';
import { loadSettings } from '../services/settings-store.ts';
import { fetchHaEntityState, setHaSwitch } from '../services/ha-client.ts';
import { isAddon } from '../env.ts';
import { fetchEvChargingStatus, requestManualEvCharging, setTrackedEvChargerState, setTrackedEvSocPercent } from '../services/ev-switch-control.ts';
import type { EvScheduleEntryInput } from '../services/ev-schedule-entries.ts';
import type { EvTripPresetInput } from '../services/ev-trip-preset-store.ts';
import {
  deleteEvTripPreset,
  loadEvTripPresets,
  saveEvTripPreset,
} from '../services/ev-trip-preset-store.ts';
import {
  createStoredEvScheduleEntry,
  deleteStoredEvScheduleEntry,
  loadActiveEvScheduleEntriesAndPrune,
  updateStoredEvScheduleEntry,
} from '../services/ev-schedule-store.ts';
import type { EvRecurringTargetInput } from '../services/ev-recurring-targets.ts';
import {
  createStoredEvRecurringTarget,
  deleteStoredEvRecurringTarget,
  loadEvRecurringTargets,
  updateStoredEvRecurringTarget,
} from '../services/ev-recurring-target-store.ts';

const router = express.Router();

router.get('/charging/status', async (_req: Request, res: Response, next: NextFunction) => {
  try { res.json(await fetchEvChargingStatus()); }
  catch (error) { next(toHttpError(error, 500, 'Failed to read EV charging status')); }
});

router.post('/soc/correction', async (req: Request, res: Response, next: NextFunction) => {
  try {
    assertCondition(typeof req.body?.percent === 'number' && Number.isFinite(req.body.percent), 400, 'percent must be a number');
    assertCondition(req.body.percent >= 0 && req.body.percent <= 100, 400, 'percent must be between 0 and 100');
    let rangeCalibration: { rangeKm: number; temperatureC: number } | undefined;
    if (req.body?.rangeKm != null || req.body?.temperatureC != null) {
      assertCondition(typeof req.body.rangeKm === 'number' && Number.isFinite(req.body.rangeKm) && req.body.rangeKm > 0, 400, 'rangeKm must be a positive number');
      assertCondition(typeof req.body.temperatureC === 'number' && Number.isFinite(req.body.temperatureC) && req.body.temperatureC >= -50 && req.body.temperatureC <= 70, 400, 'temperatureC must be between -50 and 70');
      rangeCalibration = { rangeKm: req.body.rangeKm, temperatureC: req.body.temperatureC };
    }
    res.json(await setTrackedEvSocPercent(req.body.percent as number, rangeCalibration));
  } catch (error) { next(toHttpError(error, 400, 'Failed to correct tracked EV SoC')); }
});

router.post('/charging', async (req: Request, res: Response, next: NextFunction) => {
  try {
    assertCondition(typeof req.body?.enabled === 'boolean', 400, 'enabled must be a boolean');
    const settings = await loadSettings();
    res.json(await requestManualEvCharging(settings, req.body.enabled as boolean));
  } catch (error) { next(toHttpError(error, 500, 'Failed to set charging state')); }
});

router.post('/charger-state', async (req: Request, res: Response, next: NextFunction) => {
  try {
    assertCondition(typeof req.body?.enabled === 'boolean', 400, 'enabled must be a boolean');
    res.json(await setTrackedEvChargerState(req.body.enabled as boolean));
  } catch (error) { next(toHttpError(error, 409, 'Failed to correct tracked charger state')); }
});

router.post('/preheat', async (req: Request, res: Response, next: NextFunction) => {
  try {
    assertCondition(typeof req.body?.enabled === 'boolean', 400, 'enabled must be a boolean');
    const settings = await loadSettings();
    assertCondition(!!settings.evClimateEntity || !!settings.evWindowHeatingEntity, 422, 'Configure a Climate control or Window heating switch entity ID first');
    assertCondition(!!settings.haUrl || isAddon(), 422, 'HA URL is not configured');

    const enabled = req.body.enabled as boolean;
    const entities = [settings.evClimateEntity, settings.evWindowHeatingEntity].filter(Boolean);
    const results: Array<{ entityId: string; state: string; warning?: string }> = [];
    const failures: string[] = [];
    for (const entityId of entities) {
      try {
        const before = await fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId });
        if (['unknown', 'unavailable'].includes(before.state.trim().toLowerCase())) {
          results.push({ entityId, state: before.state, warning: 'Entity is unavailable; skipped' });
          continue;
        }
        await setHaSwitch({ haUrl: settings.haUrl, haToken: settings.haToken, entityId, turnOn: enabled });
        const after = await fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId });
        results.push({ entityId, state: after.state });
      } catch (error) {
        failures.push(`${entityId}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (results.every(result => result.warning)) {
      throw new Error([...results.map(result => `${result.entityId}: ${result.warning}`), ...failures].join('; '));
    }
    res.json({ enabled, states: results, warnings: [...results.filter(result => result.warning).map(result => `${result.entityId}: ${result.warning}`), ...failures] });
  } catch (error) { next(toHttpError(error, 500, 'Failed to set preheat state')); }
});

router.get('/recurring-targets', async (_req: Request, res: Response, next: NextFunction) => {
  try { res.json(await loadEvRecurringTargets()); }
  catch (error) { next(toHttpError(error, 500, 'Failed to read recurring EV targets')); }
});

router.post('/recurring-targets', async (req: Request, res: Response, next: NextFunction) => {
  try {
    assertCondition(req.body && typeof req.body === 'object' && !Array.isArray(req.body), 400, 'Recurring target payload must be an object');
    res.status(201).json(await createStoredEvRecurringTarget(req.body as EvRecurringTargetInput));
  } catch (error) { next(toHttpError(error, 500, 'Failed to create recurring EV target')); }
});

router.patch('/recurring-targets/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    assertCondition(req.body && typeof req.body === 'object' && !Array.isArray(req.body), 400, 'Recurring target payload must be an object');
    res.json(await updateStoredEvRecurringTarget(String(req.params.id), req.body as EvRecurringTargetInput));
  } catch (error) { next(toHttpError(error, 500, 'Failed to update recurring EV target')); }
});

router.delete('/recurring-targets/:id', async (req: Request, res: Response, next: NextFunction) => {
  try { res.json(await deleteStoredEvRecurringTarget(String(req.params.id))); }
  catch (error) { next(toHttpError(error, 500, 'Failed to delete recurring EV target')); }
});

// GET /ev/schedule — full per-slot EV schedule from last computed plan
router.get('/schedule', (_req: Request, res: Response, next: NextFunction) => {
  try {
    const plan = getLastPlan();
    assertCondition(!!plan, 404, 'No plan computed yet');

    const slots = plan.rows.map(row => ({
      timestampMs: row.timestampMs,
      ev_charge_W: row.ev_charge,
      ev_charge_A: row.ev_charge_A,
      ev_charge_mode: row.ev_charge_mode,
      g2ev_W: row.g2ev,
      pv2ev_W: row.pv2ev,
      b2ev_W: row.b2ev,
      ev_soc_percent: row.ev_soc_percent,
    }));

    res.json({
      planStart: new Date(plan.timing.startMs).toISOString(),
      slots,
      summary: {
        evChargeTotal_kWh: plan.summary.evChargeTotal_kWh,
        evChargeFromGrid_kWh: plan.summary.evChargeFromGrid_kWh,
        evChargeFromPv_kWh: plan.summary.evChargeFromPv_kWh,
        evChargeFromBattery_kWh: plan.summary.evChargeFromBattery_kWh,
      },
    });
  } catch (error) {
    next(toHttpError(error, 500, 'Failed to read the EV schedule'));
  }
});

// GET /ev/current — current time slot's EV charging decision
router.get('/current', (_req: Request, res: Response, next: NextFunction) => {
  try {
    const plan = getLastPlan();
    assertCondition(!!plan, 404, 'No plan computed yet');

    const nowMs = Date.now();
    const rows = plan.rows;
    assertCondition(rows.length > 0, 404, 'Computed plan has no slots');

    const firstSlotMs = rows[0].timestampMs;
    const planEndMs = rows[rows.length - 1].timestampMs + plan.timing.stepMin * 60_000;
    if (nowMs < firstSlotMs || nowMs >= planEndMs) {
      const reason = nowMs < firstSlotMs ? 'before_plan' : 'expired_plan';
      res.json({
        timestampMs: null,
        ev_charge_W: 0,
        ev_charge_A: 0,
        ev_charge_mode: 'off',
        g2ev_W: 0,
        pv2ev_W: 0,
        b2ev_W: 0,
        ev_soc_percent: null,
        is_charging: false,
        plan_valid: false,
        reason,
      });
      return;
    }

    let row = rows[0];
    for (let i = rows.length - 1; i >= 0; i--) {
      if (rows[i].timestampMs <= nowMs) {
        row = rows[i];
        break;
      }
    }

    res.json({
      timestampMs: row.timestampMs,
      ev_charge_W: row.ev_charge,
      ev_charge_A: row.ev_charge_A,
      ev_charge_mode: row.ev_charge_mode,
      g2ev_W: row.g2ev,
      pv2ev_W: row.pv2ev,
      b2ev_W: row.b2ev,
      ev_soc_percent: row.ev_soc_percent,
      is_charging: row.ev_charge > 0,
      plan_valid: true,
    });
  } catch (error) {
    next(toHttpError(error, 500, 'Failed to read the current EV decision'));
  }
});

// ----------------------------- Schedule entries -------------------------
// A list of typed (arrival/departure/target) schedule entries, persisted in data.json.

router.get('/schedule-entries', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const { entries } = await loadActiveEvScheduleEntriesAndPrune();
    res.json({ entries });
  } catch (error) {
    next(toHttpError(error, 500, 'Failed to read EV schedule entries'));
  }
});

router.post('/schedule-entries', async (req: Request, res: Response, next: NextFunction) => {
  try {
    assertCondition(
      req.body && typeof req.body === 'object' && !Array.isArray(req.body),
      400,
      'EV schedule entry payload must be an object',
    );
    const result = await createStoredEvScheduleEntry(req.body as EvScheduleEntryInput);
    res.status(201).json(result);
  } catch (error) {
    next(toHttpError(error, 500, 'Failed to create EV schedule entry'));
  }
});

router.patch('/schedule-entries/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    assertCondition(
      req.body && typeof req.body === 'object' && !Array.isArray(req.body),
      400,
      'EV schedule entry payload must be an object',
    );
    const result = await updateStoredEvScheduleEntry(String(req.params.id), req.body as EvScheduleEntryInput);
    res.json(result);
  } catch (error) {
    next(toHttpError(error, 500, 'Failed to update EV schedule entry'));
  }
});

router.delete('/schedule-entries/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await deleteStoredEvScheduleEntry(String(req.params.id)));
  } catch (error) {
    next(toHttpError(error, 500, 'Failed to delete EV schedule entry'));
  }
});

// ----------------------------- Trip usage presets -----------------------
// Named, reusable trip usage estimates ("Knokke" → 35%), persisted in data.json.

router.get('/trip-presets', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ presets: await loadEvTripPresets() });
  } catch (error) {
    next(toHttpError(error, 500, 'Failed to read EV trip presets'));
  }
});

// PUT rather than POST: saving an existing name overwrites its percentage.
router.put('/trip-presets', async (req: Request, res: Response, next: NextFunction) => {
  try {
    assertCondition(
      req.body && typeof req.body === 'object' && !Array.isArray(req.body),
      400,
      'EV trip preset payload must be an object',
    );
    res.json(await saveEvTripPreset(req.body as EvTripPresetInput));
  } catch (error) {
    next(toHttpError(error, 500, 'Failed to save EV trip preset'));
  }
});

router.delete('/trip-presets/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await deleteEvTripPreset(String(req.params.id)));
  } catch (error) {
    next(toHttpError(error, 500, 'Failed to delete EV trip preset'));
  }
});

export default router;
