/** Convert the solver's summed two-phase current to the per-phase UI value. */
export function evCurrentPerPhase(totalCurrentA) {
  if (totalCurrentA == null) return null;
  const perPhase = Number(totalCurrentA) / 2;
  return Number.isFinite(perPhase) ? perPhase : null;
}
