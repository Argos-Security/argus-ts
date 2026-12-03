import type {
  ArgosTransport,
  TransportRequest,
  TransportResponse,
} from '../../src/ports/outbound/transport';

/**
 * Mirrors `services/ingestion/internal/domain/event.go::ParseEvent`.
 * It intentionally accepts nothing the real parser would reject, so an
 * SDK regression (flat payload, missing actor.ip, missing event.method, …)
 * fails here instead of silently passing.
 */
export interface ParsedV2Event {
  schema_version?: unknown;
  event: { type: string; method: string; path: string; timestamp?: string };
  actor: { ip: string; user_id?: string; ua?: string; session_id?: string };
  data?: Record<string, unknown>;
  performance?: Record<string, unknown>;
}

export class ParseError extends Error {
  constructor(public readonly field: string) {
    super(`${field} is required`);
    this.name = 'ParseError';
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function requireString(parent: Record<string, unknown>, field: string, path: string): string {
  const value = parent[field];
  if (typeof value !== 'string' || value.trim() === '') throw new ParseError(path);
  return value;
}

/** Strict v2 parser — same required fields as the Go parser. */
export function parseV2Event(payload: unknown): ParsedV2Event {
  if (!isObject(payload)) throw new ParseError('payload');
  if (!isObject(payload.event)) throw new ParseError('event');
  if (!isObject(payload.actor)) throw new ParseError('actor');

  const event = payload.event;
  requireString(event, 'type', 'event.type');
  requireString(event, 'method', 'event.method');
  requireString(event, 'path', 'event.path');
  requireString(payload.actor, 'ip', 'actor.ip');

  if (payload.data !== undefined && !isObject(payload.data)) throw new ParseError('data');
  if (payload.performance !== undefined && !isObject(payload.performance)) {
    throw new ParseError('performance');
  }

  return payload as unknown as ParsedV2Event;
}

export interface StrictIngestOptions {
  /** Event JSON containing any of these fragments gets a 403 BLOCK. */
  blockFragments?: string[];
}

export class StrictIngestService implements ArgosTransport {
  readonly requests: TransportRequest[] = [];
  readonly parsed: ParsedV2Event[] = [];
  readonly blocks: Array<{ ip: string; reason: string }> = [];
  private nextId = 1;

  constructor(private readonly options: StrictIngestOptions = {}) {}

  get lastRequest(): TransportRequest | undefined {
    return this.requests.at(-1);
  }

  async send(request: TransportRequest): Promise<TransportResponse> {
    this.requests.push(request);

    if (request.endpoint === '/api/v1/ingest' && request.method === 'POST') {
      return this.ingestOne(request);
    }
    if (request.endpoint === '/api/v1/ingest/batch' && request.method === 'POST') {
      return this.ingestBatch(request);
    }
    if (request.endpoint === '/api/v1/admin/blocklist' && request.method === 'POST') {
      const body = (request.body ?? {}) as Record<string, unknown>;
      this.blocks.push({ ip: String(body.value ?? ''), reason: String(body.reason ?? '') });
      return { status: 200, body: JSON.stringify({ id: `entry-${this.nextId++}`, ...body }) };
    }
    return { status: 404, body: JSON.stringify({ error: `unexpected endpoint ${request.endpoint}` }) };
  }

  private ingestOne(request: TransportRequest): TransportResponse {
    const envelope = (request.body ?? {}) as Record<string, unknown>;
    if (!isObject(envelope.payload)) {
      return badRequest('payload');
    }
    let event: ParsedV2Event;
    try {
      event = parseV2Event(envelope.payload);
    } catch (e) {
      return badRequest((e as ParseError).message.replace(/ is required$/, ''));
    }

    this.parsed.push(event);
    if (this.isBlocked(event)) {
      return {
        status: 403,
        body: JSON.stringify({
          verdict: 'BLOCK',
          anomaly_score: 0.99,
          event_id: `evt-${this.nextId++}`,
          reason: 'suspicious_payload',
        }),
      };
    }
    return {
      status: 200,
      body: JSON.stringify({
        verdict: 'ALLOW',
        anomaly_score: 0.01,
        event_id: `evt-${this.nextId++}`,
        reason: 'clean',
      }),
    };
  }

  private ingestBatch(request: TransportRequest): TransportResponse {
    const envelope = (request.body ?? {}) as { events?: unknown };
    const packets = Array.isArray(envelope.events) ? envelope.events : [];
    const events: unknown[] = [];
    for (const [i, packet] of packets.entries()) {
      const payload = isObject(packet) ? packet.payload : undefined;
      let parsed: ParsedV2Event;
      try {
        parsed = parseV2Event(payload);
      } catch (e) {
        return badRequest(`${(e as ParseError).message} (events[${i}])`);
      }
      this.parsed.push(parsed);
      events.push({
        verdict: this.isBlocked(parsed) ? 'BLOCK' : 'ALLOW',
        anomaly_score: this.isBlocked(parsed) ? 0.99 : 0.01,
        event_id: `evt-${this.nextId++}`,
      });
    }
    return { status: 200, body: JSON.stringify({ events }) };
  }

  private isBlocked(event: ParsedV2Event): boolean {
    const haystack = JSON.stringify(event).toLowerCase();
    return (this.options.blockFragments ?? ['<script', 'drop table'])
      .some((fragment) => haystack.includes(fragment.toLowerCase()));
  }
}

function badRequest(field: string): TransportResponse {
  return { status: 400, body: JSON.stringify({ error: `${field} is required` }) };
}
