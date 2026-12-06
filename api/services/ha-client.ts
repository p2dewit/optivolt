/**
 * ha-client.ts
 *
 * Home Assistant client: WebSocket for long-term statistics, REST for entity state.
 * Uses the Node.js built-in WebSocket (Node >= 22) and built-in fetch.
 * Creates a new WebSocket connection per call.
 */

import type { HaReading } from '../../lib/ha-postprocess.ts';
import { fetchWithTimeout } from '../../lib/fetch-utils.ts';
import { supervisorToken } from '../env.ts';

const HA_ENTITY_TIMEOUT_MS = 5000;

// ----------------------------- REST: entity state -----------------------------

export interface HaEntityState {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed: string;
  last_updated: string;
}

interface FetchHaEntityStateOptions {
  haUrl: string;
  haToken: string;
  entityId: string;
  timeoutMs?: number;
}

/**
 * Convert a WebSocket URL (ws:// or wss://) to an HTTP base URL (http:// or https://).
 * Strips the /api/websocket suffix if present.
 */
export function wsUrlToHttp(wsUrl: string): string {
  const url = new URL(wsUrl);
  url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
  // Remove the websocket path suffix
  url.pathname = url.pathname.replace(/\/api\/websocket$/, '');
  return url.toString().replace(/\/$/, '');
}

/**
 * Fetch a single entity state from the HA REST API.
 * In add-on mode, uses the supervisor proxy instead.
 */
export async function fetchHaEntityState({
  haUrl,
  haToken,
  entityId,
  timeoutMs = HA_ENTITY_TIMEOUT_MS,
}: FetchHaEntityStateOptions): Promise<HaEntityState> {
  const addonToken = supervisorToken();
  const baseUrl = addonToken ? 'http://supervisor/core' : wsUrlToHttp(haUrl);
  const token: string = addonToken ?? haToken;

  const url = `${baseUrl}/api/states/${encodeURIComponent(entityId)}`;
  const res = await fetchWithTimeout(
    url,
    { headers: { Authorization: `Bearer ${token}` } },
    { timeoutMs, label: 'Home Assistant entity request' },
  );

  if (!res.ok) {
    throw new Error(`HA returned ${res.status} for entity "${entityId}"`);
  }

  return res.json() as Promise<HaEntityState>;
}

/** Call Home Assistant's switch.turn_on / switch.turn_off service. */
export async function setHaSwitch({
  haUrl,
  haToken,
  entityId,
  turnOn,
  timeoutMs = HA_ENTITY_TIMEOUT_MS,
}: FetchHaEntityStateOptions & { turnOn: boolean }): Promise<void> {
  if (!/^switch\.[a-z0-9_]+$/.test(entityId)) {
    throw new Error(`Invalid Home Assistant switch entity ID: ${entityId}`);
  }
  const addonToken = supervisorToken();
  const baseUrl = addonToken ? 'http://supervisor/core' : wsUrlToHttp(haUrl);
  const token: string = addonToken ?? haToken;
  const service = turnOn ? 'turn_on' : 'turn_off';
  const res = await fetchWithTimeout(`${baseUrl}/api/services/switch/${service}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ entity_id: entityId }),
    },
    { timeoutMs, label: `Home Assistant switch.${service} service` });
  if (!res.ok) throw new Error(`HA returned ${res.status} for switch.${service} on "${entityId}"`);
}

/** Call Home Assistant's climate.turn_on / climate.turn_off service for a configured climate entity. */
export async function setHaClimate({
  haUrl,
  haToken,
  entityId,
  turnOn,
  timeoutMs = HA_ENTITY_TIMEOUT_MS,
}: FetchHaEntityStateOptions & { turnOn: boolean }): Promise<void> {
  if (!/^climate\.[a-z0-9_]+$/.test(entityId)) {
    throw new Error(`Invalid Home Assistant climate entity ID: ${entityId}`);
  }
  const addonToken = supervisorToken();
  const baseUrl = addonToken ? 'http://supervisor/core' : wsUrlToHttp(haUrl);
  const token: string = addonToken ?? haToken;
  const service = turnOn ? 'turn_on' : 'turn_off';
  const res = await fetchWithTimeout(`${baseUrl}/api/services/climate/${service}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ entity_id: entityId }),
    },
    { timeoutMs, label: `Home Assistant climate.${service} service` });
  if (!res.ok) throw new Error(`HA returned ${res.status} for climate.${service} on "${entityId}"`);
}

interface FetchHaHistoryOptions {
  haUrl: string;
  haToken: string;
  entityIds: string[];
  startTime: string;
  endTime: string;
  timeoutMs?: number;
}

/** Fetch short-term recorder states for entities whose value changes over time. */
export async function fetchHaHistory({
  haUrl,
  haToken,
  entityIds,
  startTime,
  endTime,
  timeoutMs = 30000,
}: FetchHaHistoryOptions): Promise<HaEntityState[][]> {
  const addonToken = supervisorToken();
  const baseUrl = addonToken ? 'http://supervisor/core' : wsUrlToHttp(haUrl);
  const token: string = addonToken ?? haToken;
  const url = new URL(`${baseUrl}/api/history/period/${encodeURIComponent(startTime)}`);
  url.searchParams.set('filter_entity_id', entityIds.join(','));
  url.searchParams.set('end_time', endTime);
  const res = await fetchWithTimeout(url,
    { headers: { Authorization: `Bearer ${token}` } },
    { timeoutMs, label: 'Home Assistant recorder history request' });
  if (!res.ok) throw new Error(`HA returned ${res.status} for recorder history`);
  const history = await res.json() as unknown;
  if (!Array.isArray(history)) throw new Error('HA returned an invalid recorder history response');
  return history as HaEntityState[][];
}

export async function fetchHaTimeZone({
  haUrl,
  haToken,
  timeoutMs = HA_ENTITY_TIMEOUT_MS,
}: Omit<FetchHaEntityStateOptions, 'entityId'>): Promise<string> {
  const addonToken = supervisorToken();
  const baseUrl = addonToken ? 'http://supervisor/core' : wsUrlToHttp(haUrl);
  const token: string = addonToken ?? haToken;
  const res = await fetchWithTimeout(`${baseUrl}/api/config`,
    { headers: { Authorization: `Bearer ${token}` } },
    { timeoutMs, label: 'Home Assistant config request' });
  if (!res.ok) throw new Error(`HA returned ${res.status} for its configuration`);
  const config = await res.json() as { time_zone?: unknown };
  if (typeof config.time_zone !== 'string' || !config.time_zone) throw new Error('HA did not return a time zone');
  return config.time_zone;
}

interface FetchHaStatsOptions {
  haUrl: string;
  haToken: string;
  entityIds: string[];
  startTime: string;
  endTime?: string;
  period?: string;
  timeoutMs?: number;
}

type HaWsMessage =
  | { type: 'auth_required' }
  | { type: 'auth_ok' }
  | { type: 'auth_invalid'; message: string }
  | { type: 'result'; success: true; result: Record<string, HaReading[]> }
  | { type: 'result'; success: false; error?: { message?: string } };

/**
 * Fetch statistics from HA via WebSocket.
 */
export async function fetchHaStats({
  haUrl,
  haToken,
  entityIds,
  startTime,
  endTime,
  period = 'hour',
  timeoutMs = 30000,
}: FetchHaStatsOptions): Promise<Record<string, HaReading[]>> {
  // If running as an add-on, always prioritize the supervisor proxy
  const addonToken = supervisorToken();
  const targetUrl = addonToken ? 'ws://supervisor/core/websocket' : haUrl;
  const targetToken: string = addonToken ?? haToken;

  const ws = new WebSocket(targetUrl);

  return new Promise((resolve, reject) => {
    let authenticated = false;
    let commandId = 1;
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        ws.close();
        reject(new Error(`HA WebSocket timed out after ${timeoutMs}ms`));
      }
    }, timeoutMs);

    const done = (fn: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };

    ws.onmessage = (event) => {
      let msg: HaWsMessage;
      try {
        msg = JSON.parse(event.data as string) as HaWsMessage;
      } catch {
        return;
      }

      if (msg.type === 'auth_required') {
        ws.send(JSON.stringify({ type: 'auth', access_token: targetToken }));

      } else if (msg.type === 'auth_ok') {
        authenticated = true;
        const request: Record<string, unknown> = {
          id: commandId++,
          type: 'recorder/statistics_during_period',
          start_time: startTime,
          statistic_ids: entityIds,
          period,
        };
        if (endTime) request['end_time'] = endTime;
        ws.send(JSON.stringify(request));

      } else if (msg.type === 'auth_invalid') {
        ws.close();
        done(() => reject(new Error(`HA authentication failed: ${msg.message}`)));

      } else if (msg.type === 'result') {
        ws.close();
        if (msg.success) {
          done(() => resolve(msg.result));
        } else {
          done(() => reject(new Error(msg.error?.message ?? 'HA returned error result')));
        }
      }
    };

    ws.onerror = (event) => {
      ws.close();
      const msg = (event as ErrorEvent).message ?? String(event);
      done(() => reject(new Error(`HA WebSocket error: ${msg}`)));
    };

    ws.onclose = () => {
      if (!authenticated && !settled) {
        done(() => reject(new Error('HA WebSocket closed before authentication')));
      }
    };
  });
}
