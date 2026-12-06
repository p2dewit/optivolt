import { assertCondition } from '../http-errors.ts';
import { loadData, saveData } from './data-store.ts';
import type { EvRecurringTargetInput } from './ev-recurring-targets.ts';
import { createEvRecurringTarget, updateEvRecurringTarget } from './ev-recurring-targets.ts';

export async function loadEvRecurringTargets() {
  const data = await loadData();
  return { targets: data.evRecurringTargets ?? [] };
}

export async function createStoredEvRecurringTarget(input: EvRecurringTargetInput) {
  const data = await loadData();
  const target = createEvRecurringTarget(input);
  const targets = [...(data.evRecurringTargets ?? []), target];
  await saveData({ ...data, evRecurringTargets: targets });
  return { target, targets };
}

export async function updateStoredEvRecurringTarget(id: string, input: EvRecurringTargetInput) {
  const data = await loadData();
  const targets = data.evRecurringTargets ?? [];
  const index = targets.findIndex(target => target.id === id);
  assertCondition(index >= 0, 404, 'Recurring EV target not found');
  const target = updateEvRecurringTarget(targets[index], input);
  const next = targets.map((item, i) => i === index ? target : item);
  await saveData({ ...data, evRecurringTargets: next });
  return { target, targets: next };
}

export async function deleteStoredEvRecurringTarget(id: string) {
  const data = await loadData();
  const targets = data.evRecurringTargets ?? [];
  const next = targets.filter(target => target.id !== id);
  assertCondition(next.length !== targets.length, 404, 'Recurring EV target not found');
  await saveData({ ...data, evRecurringTargets: next });
  return { targets: next };
}
