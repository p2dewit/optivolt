import { loadSettings } from './settings-store.ts';
import { loadData } from './data-store.ts';
import { fetchHaEntityState, setHaSwitch } from './ha-client.ts';
import { isAddon } from '../env.ts';
import { isCableConnectedAndLocked } from './ev-switch-control.ts';
import { recurringTargetOccurrences } from './ev-recurring-targets.ts';
import { loadActivePreheatWindows, saveActivePreheatWindows } from './ev-preheat-state-store.ts';

const POLL_MS = 30_000;
let timer: ReturnType<typeof setInterval> | null = null;
let running = false;

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const [settings, data, active] = await Promise.all([loadSettings(), loadData(), loadActivePreheatWindows()]);
    const nowMs = Date.now();
    const activeByKey = new Map(active.map(item => [item.key, item]));
    const climateId = settings.evClimateEntity;
    if ((!climateId && active.length === 0) || (!settings.haUrl && !isAddon())) return;

    const pending = recurringTargetOccurrences(data.evRecurringTargets ?? [], nowMs - 24 * 60 * 60_000, nowMs + 24 * 60 * 60_000)
      .map(({ rule, targetAtMs }) => ({ rule, targetAtMs, key: `${rule.id}:${targetAtMs}` }));
    let nextActive = [...active];

    // Close a preheat window that OptiVolt itself started, including after a service restart.
    for (const run of active) {
      if (new Date(run.targetAt).getTime() > nowMs) continue;
      const anotherScheduledWindow = active.some(other => other.key !== run.key
        && other.entityId === run.entityId && new Date(other.targetAt).getTime() > nowMs);
      if (!anotherScheduledWindow) {
        await setHaSwitch({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: run.entityId, turnOn: false });
      }
      nextActive = nextActive.filter(item => item.key !== run.key);
      console.info(`[ev-preheat] Stopped climate control for completed weekly target ${run.key}`);
    }

    const leadMs = settings.evPreheatLeadMinutes * 60_000;
    const dueToStart = pending.find(({ rule, targetAtMs, key }) => rule.preheat
      && nowMs >= targetAtMs - leadMs && nowMs < targetAtMs && !activeByKey.has(key));
    if (settings.evEnabled && dueToStart && settings.evPlugSensor) {
      const plug = await fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: settings.evPlugSensor });
      if (isCableConnectedAndLocked(plug.state)) {
        const climate = await fetchHaEntityState({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: climateId });
        const alreadyScheduled = active.some(run => run.entityId === climateId && new Date(run.targetAt).getTime() > nowMs);
        if (climate.state.trim().toLowerCase() === 'off') {
          await setHaSwitch({ haUrl: settings.haUrl, haToken: settings.haToken, entityId: climateId, turnOn: true });
        }
        if (climate.state.trim().toLowerCase() === 'off' || alreadyScheduled) {
          const run = { key: dueToStart.key, targetAt: new Date(dueToStart.targetAtMs).toISOString(), entityId: climateId };
          nextActive = [...nextActive.filter(item => item.key !== run.key), run];
          console.info(`[ev-preheat] Started climate control for weekly target ${run.key}`);
        }
      }
    }
    if (JSON.stringify(active) !== JSON.stringify(nextActive)) await saveActivePreheatWindows(nextActive);
  } catch (error) {
    console.warn('[ev-preheat] Could not synchronize scheduled climate control:', error instanceof Error ? error.message : String(error));
  } finally {
    running = false;
  }
}

/** Run weekly climate-control windows; charging remains optimized by the regular EV solver. */
export function startEvPreheatControl(): void {
  if (timer) return;
  void tick();
  timer = setInterval(() => { void tick(); }, POLL_MS);
  timer.unref?.();
}
