/** Pure transformations for outbound events.
 *
 *  `normalizeMetadata` fills the metadata envelope; `normalizeEventPayload`
 *  makes sure the `payload` half matches the v2 parser contract required by
 *  the gateway (`event.type`, `event.method`, `event.path`, `actor.ip`).
 *
 *  Callers may pass either a fully-formed v2 payload (middlewares do) or an
 *  ergonomic flat event such as `{ event_type: 'login', user_id: 'u1' }`.
 *  A flat event that cannot supply an actor IP is rejected client-side with an
 *  [[ArgosValidationError]] naming the missing field — the server would reject
 *  it with a bare 400 anyway.
 */

import { ArgosValidationError } from '../errors';

export function normalizeMetadata(
  payload: Record<string, unknown>,
  metadata: Record<string, string> | undefined,
  environmentId: string,
): Record<string, string> {
  const m: Record<string, string> = { ...(metadata ?? {}) };

  // env_id — strip empty so backend can fall back to API-key resolution
  if (!m.env_id) {
    delete m.env_id;
    if (environmentId) m.env_id = environmentId;
  }

  if (!m.schema_version) m.schema_version = '2';

  if (!m.client_ip) {
    if (m.ipAddress) {
      m.client_ip = m.ipAddress;
    } else if (payload.actor && typeof payload.actor === 'object') {
      const ip = (payload.actor as Record<string, unknown>).ip;
      if (typeof ip === 'string') m.client_ip = ip;
    } else if (typeof payload.ip_address === 'string') {
      m.client_ip = payload.ip_address;
    }
  }

  if (!m.externalID && !m.external_id) {
    const fromPayload = (payload.user_id as string)
      ?? (payload.actor && typeof payload.actor === 'object'
            ? (payload.actor as Record<string, unknown>).user_id as string
            : undefined);
    m.externalID = fromPayload || 'anonymous';
  }

  if (!m.userAgent) {
    if (m.user_agent) {
      m.userAgent = m.user_agent;
    } else if (payload.actor && typeof payload.actor === 'object') {
      const ua = (payload.actor as Record<string, unknown>).ua;
      if (typeof ua === 'string') m.userAgent = ua;
    }
  }

  return m;
}

/** Flat fields that we deliberately map into the v2 envelope. Anything left
 *  over is preserved inside `data.body` so no caller data is silently lost. */
const MAPPED_FLAT_KEYS = new Set([
  'event_type', 'type', 'name', 'method', 'path', 'timestamp', 'event',
  'actor', 'user_id', 'ip_address', 'ip', 'user_agent', 'ua', 'session_id',
  'data', 'query', 'headers', 'body', 'body_encoding', 'performance',
  'schema_version', 'status',
]);

export interface NormalizeEventOptions {
  /** Injectable clock for deterministic tests. */
  now?: string;
}

export function normalizeEventPayload(
  payload: Record<string, unknown>,
  metadata: Record<string, string> = {},
  options: NormalizeEventOptions = {},
): Record<string, unknown> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw invalidPayload('payload', 'must be an object');
  }

  const looksV2 = isObject(payload.event) || payload.schema_version === 2 || payload.schema_version === '2';
  return looksV2
    ? normalizeV2(payload, metadata)
    : normalizeFlat(payload, metadata, options.now ?? new Date().toISOString());
}

function normalizeV2(
  payload: Record<string, unknown>,
  metadata: Record<string, string>,
): Record<string, unknown> {
  if (!isObject(payload.event)) {
    throw invalidPayload('event', 'must be an object');
  }

  const event = { ...(payload.event as Record<string, unknown>) };
  const actor = isObject(payload.actor) ? { ...(payload.actor as Record<string, unknown>) } : {};

  // Middlewares carry the client IP in metadata; use it when the actor object
  // omitted it rather than rejecting an otherwise valid request.
  if (!isNonEmptyString(actor.ip) && isNonEmptyString(metadata.client_ip)) {
    actor.ip = metadata.client_ip;
  }
  if (!isNonEmptyString(actor.user_id) && isNonEmptyString(metadata.externalID)) {
    actor.user_id = metadata.externalID;
  }
  if (!isNonEmptyString(actor.ua) && isNonEmptyString(metadata.userAgent)) {
    actor.ua = metadata.userAgent;
  }
  if (!isNonEmptyString(actor.session_id) && isNonEmptyString(metadata.sessionID)) {
    actor.session_id = metadata.sessionID;
  }

  assertRequired(event, 'event');
  if (!isNonEmptyString(actor.ip)) throw invalidPayload('actor.ip');

  return {
    ...payload,
    schema_version: 2,
    event,
    actor,
    data: normalizeData(payload.data, metadata),
  };
}

function normalizeFlat(
  payload: Record<string, unknown>,
  metadata: Record<string, string>,
  now: string,
): Record<string, unknown> {
  const actorSource = isObject(payload.actor) ? payload.actor as Record<string, unknown> : {};

  const type = firstString(payload.event_type, payload.type, payload.name) ?? 'custom';
  const method = firstString(payload.method) ?? 'POST';
  const path = firstString(payload.path) ?? '/';
  const timestamp = firstString(payload.timestamp) ?? now;

  const ip = firstString(
    actorSource.ip,
    payload.ip_address,
    payload.ip,
    metadata.client_ip,
    metadata.ipAddress,
  );
  if (!ip) {
    throw invalidPayload(
      'actor.ip',
      'flat events need an IP — pass metadata.client_ip, payload.ip_address or actor.ip',
    );
  }

  const userId = firstString(
    payload.user_id,
    actorSource.user_id,
    metadata.externalID,
    metadata.external_id,
  ) ?? 'anonymous';
  const userAgent = firstString(
    payload.user_agent,
    payload.ua,
    actorSource.ua,
    metadata.userAgent,
    metadata.user_agent,
  ) ?? '';
  const sessionId = firstString(
    payload.session_id,
    actorSource.session_id,
    metadata.sessionID,
    metadata.session_id,
  );

  const event: Record<string, unknown> = { type, method, path, timestamp };
  if (typeof payload.status === 'string') event.status = payload.status;

  const actor: Record<string, unknown> = { ip, user_id: userId, ua: userAgent };
  if (sessionId) actor.session_id = sessionId;

  return {
    schema_version: 2,
    event,
    actor,
    data: normalizeData(payload.data, metadata, payload, true),
    ...(isObject(payload.performance) ? { performance: payload.performance } : {}),
  };
}

function normalizeData(
  raw: unknown,
  metadata: Record<string, string>,
  flat?: Record<string, unknown>,
  embedResidual = false,
): Record<string, unknown> {
  const source = isObject(raw) ? raw as Record<string, unknown> : {};

  const query = isObject(source.query) ? source.query : {};
  const headers = isObject(source.headers) ? source.headers : {};

  let body: string;
  if (typeof source.body === 'string') {
    body = source.body;
  } else if (source.body !== undefined) {
    body = JSON.stringify(source.body);
  } else if (flat) {
    body = embedResidual ? JSON.stringify(residual(flat)) : '';
  } else {
    body = '';
  }

  const data: Record<string, unknown> = {
    query,
    headers,
    body,
    body_encoding: typeof source.body_encoding === 'string' ? source.body_encoding : 'json',
  };
  if (isNonEmptyString(metadata.sessionID)) data.session_id = metadata.sessionID;
  return data;
}

/** Flat fields the caller sent that the v2 envelope has no slot for. */
function residual(flat: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flat)) {
    if (!MAPPED_FLAT_KEYS.has(key)) out[key] = value;
  }
  // `query` / `headers` only belong in their v2 slots when they are objects;
  // scalar values are payload data and must not be dropped.
  for (const key of ['query', 'headers'] as const) {
    if (flat[key] !== undefined && !isObject(flat[key])) out[key] = flat[key];
  }
  return out;
}

function assertRequired(event: Record<string, unknown>, prefix: string): void {
  for (const field of ['type', 'method', 'path']) {
    if (!isNonEmptyString(event[field])) {
      throw invalidPayload(`${prefix}.${field}`);
    }
  }
}

function invalidPayload(field: string, hint?: string): ArgosValidationError {
  const message = hint ?? 'is required and must be a non-empty string';
  return new ArgosValidationError(
    `Invalid event payload: ${field} ${message}`,
    400,
    JSON.stringify([{ field, message }]),
  );
}

function isObject(value: unknown): boolean {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (isNonEmptyString(value)) return value;
  }
  return undefined;
}
