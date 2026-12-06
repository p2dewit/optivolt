const PLUG_STATUS = {
  0: { text: "Disconnected and unlocked", connected: false },
  1: { text: "Connected and unlocked", connected: true },
  2: { text: "Disconnected and locked", connected: false },
  3: { text: "Connected and locked", connected: true },
};

export function getPlugStatus(value) {
  const normalized = String(value ?? "").trim().toLowerCase();
  const numeric = Number(normalized);
  if (normalized !== "" && Number.isInteger(numeric) && PLUG_STATUS[numeric]) {
    return PLUG_STATUS[numeric];
  }

  // Keep supporting Home Assistant binary sensors as well as numeric plug states.
  if (["on", "true", "connected", "aangesloten"].includes(normalized)) {
    return { text: "Connected", connected: true };
  }
  if (["off", "false", "disconnected", "losgekoppeld"].includes(normalized)) {
    return { text: "Disconnected", connected: false };
  }
  return null;
}

/** Treat generic HA binary-sensor states as locked, and require numeric state 3 otherwise. */
export function isPlugConnectedAndLocked(value) {
  const normalized = String(value ?? "").trim().toLowerCase();
  const numeric = Number(normalized);
  if (normalized !== "" && Number.isInteger(numeric) && PLUG_STATUS[numeric]) return numeric === 3;
  return ["on", "true", "connected", "aangesloten", "connected and locked", "locked and connected", "plugged and locked"].includes(normalized);
}
