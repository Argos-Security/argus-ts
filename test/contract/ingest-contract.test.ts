import { describe, expect, it, vi } from 'vitest';
import { ArgosClient } from '../../src/composition/argos-client';
import { FetchArgosTransport } from '../../src/adapters/http/fetch-transport';
import { CircuitBreaker } from '../../src/domain/resilience';
import { mergeDefaults } from '../../src/domain/configuration';
import { ArgosValidationError } from '../../src/domain/errors';
import { ResponseInterpreter } from '../../src/application/services/response-interpreter';
import { NullDiagnostics } from '../../src/ports/outbound/diagnostics';
import { FakeClock } from '../helpers/fake-clock';
import {
  ParseError, StrictIngestService, parseV2Event,
} from '../helpers/strict-ingest-service';

const ENV = 'f5256970-7c07-78c5-3a85-203022e59a95';

function makeClient(service: StrictIngestService, autoBlockOnBlock = false) {
  return new ArgosClient(
    { apiKey: 'k', environmentId: ENV, autoBlockOnBlock, queueSize: 0 },
    {
      transport: service,
      specSource: { fetch: async () => null },
      clock: new FakeClock(),
      diagnostics: new NullDiagnostics(),
    },
  );
}

describe('gateway contract · headers', () => {
  it('sends X-API-Key and X-Environment-ID and never Authorization', async () => {
    const fetchMock = vi.fn(async () => new Response('{"verdict":"ALLOW"}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const transport = new FetchArgosTransport(
      mergeDefaults({ apiKey: 'secret-key', baseURL: 'https://api.test', maxRetries: 0 }),
      new CircuitBreaker(),
      { get: () => ENV },
      new NullDiagnostics(),
    );

    await transport.send({ method: 'POST', endpoint: '/api/v1/ingest', body: { payload: {}, metadata: {} } });

    const headers = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>;
    expect(headers['X-API-Key']).toBe('secret-key');
    expect(headers['X-Environment-ID']).toBe(ENV);
    expect(headers['Content-Type']).toBe('application/json');
    expect(Object.keys(headers).map((h) => h.toLowerCase())).not.toContain('authorization');
    vi.unstubAllGlobals();
  });
});

describe('gateway contract · v2 parser', () => {
  it('accepts the strict v2 shape the middleware emits', () => {
    expect(() => parseV2Event({
      schema_version: 2,
      event: { type: 'http_request', method: 'GET', path: '/api/todos', timestamp: '2026-01-01T00:00:00Z' },
      actor: { ip: '203.0.113.5', user_id: 'u1', ua: 'curl' },
      data: { query: {}, headers: {}, body: '' },
    })).not.toThrow();
  });

  it('rejects the pre-normalisation flat shape with a named field', () => {
    expect(() => parseV2Event({ event_type: 'login', user_id: 'u1' })).toThrow(ParseError);
    try {
      parseV2Event({ event_type: 'login' });
    } catch (e) {
      expect((e as ParseError).field).toBe('event');
    }
  });

  it('strict mock returns 400 when event.method is absent', async () => {
    const service = new StrictIngestService();
    const res = await service.send({
      method: 'POST',
      endpoint: '/api/v1/ingest',
      body: {
        payload: {
          event: { type: 'http_request', path: '/' },
          actor: { ip: '203.0.113.5' },
        },
        metadata: { env_id: ENV },
      },
    });
    expect(res.status).toBe(400);
    expect(JSON.parse(res.body).error).toContain('event.method');
  });

  it('maps a strict 400 into ArgosAPIError with statusCode 400', async () => {
    const service = new StrictIngestService();
    const res = await service.send({
      method: 'POST',
      endpoint: '/api/v1/ingest',
      body: { payload: { event: {}, actor: {} }, metadata: {} },
    });
    expect(() => ResponseInterpreter.interpretIngest(res)).toThrow();
    try {
      ResponseInterpreter.interpretIngest(res);
    } catch (e) {
      expect((e as { statusCode?: number }).statusCode).toBe(400);
    }
  });
});

describe('gateway contract · normalisation', () => {
  it('turns a flat event into the v2 shape the strict parser accepts', async () => {
    const service = new StrictIngestService();
    const client = makeClient(service);

    const event = await client.ingest(
      { event_type: 'login', user_id: 'user_123', status: 'success' },
      { client_ip: '203.0.113.10' },
    );

    expect(event.verdict).toBe('ALLOW');
    const parsed = service.parsed[0];
    expect(parsed).toMatchObject({
      schema_version: 2,
      event: { type: 'login', method: 'POST', path: '/', status: 'success' },
      actor: { ip: '203.0.113.10', user_id: 'user_123' },
      data: { body: '{}', body_encoding: 'json' },
    });
    expect(typeof parsed.event.timestamp).toBe('string');
  });

  it('keeps caller fields the v2 envelope has no slot for inside data.body', async () => {
    const service = new StrictIngestService();
    const client = makeClient(service);

    await client.ingest({ event_type: 'checkout', user_id: 'u1', amount: 42, currency: 'EUR' }, {
      client_ip: '203.0.113.10',
    });

    const body = service.parsed[0].data!.body as string;
    expect(JSON.parse(body)).toEqual({ amount: 42, currency: 'EUR' });
  });

  it('accepts a v2 payload and fills actor.ip from metadata when omitted', async () => {
    const service = new StrictIngestService();
    const client = makeClient(service);

    const event = await client.ingest({
      schema_version: 2,
      event: { type: 'http_request', method: 'GET', path: '/api/todos' },
      actor: { user_id: 'u1' },
      data: { query: {}, headers: {}, body: '' },
    }, { client_ip: '198.51.100.7' });

    expect(event.verdict).toBe('ALLOW');
    expect(service.parsed[0].actor.ip).toBe('198.51.100.7');
  });

  it('rejects a flat event without any IP, naming actor.ip', async () => {
    const service = new StrictIngestService();
    const client = makeClient(service);

    await expect(client.ingest({ event_type: 'login', user_id: 'u1' }))
      .rejects.toThrow(ArgosValidationError);
    try {
      await client.ingest({ event_type: 'login', user_id: 'u1' });
    } catch (e) {
      expect((e as Error).message).toContain('actor.ip');
    }
    // Nothing may reach the wire when the SDK can reject it locally.
    expect(service.requests).toHaveLength(0);
  });

  it('rejects a v2 event missing event.method before the request', async () => {
    const service = new StrictIngestService();
    const client = makeClient(service);

    await expect(client.ingest({
      event: { type: 'http_request', path: '/x' },
      actor: { ip: '203.0.113.5' },
    })).rejects.toThrow(/event\.method/);
    expect(service.requests).toHaveLength(0);
  });
});

describe('gateway contract · BLOCK verdict', () => {
  it('surfaces a 403 BLOCK as an Event block, not a thrown error', async () => {
    const service = new StrictIngestService();
    const client = makeClient(service);

    const event = await client.ingest(
      { event_type: 'search', user_id: 'u1', query: '<script>alert(1)</script>' },
      { client_ip: '203.0.113.66' },
    );

    expect(event.verdict).toBe('BLOCK');
    expect(event.signal).toBe('BLOCK');
    expect(event.anomalyScore).toBe(0.99);
  });

  it('auto-block writes the offending IP into the local cache', async () => {
    const service = new StrictIngestService();
    const client = makeClient(service, true);

    const event = await client.ingest(
      { event_type: 'search', user_id: 'u1', query: '<script>alert(1)</script>' },
      { client_ip: '198.51.100.77' },
    );
    await new Promise((r) => setTimeout(r, 0));

    expect(event.verdict).toBe('BLOCK');
    expect(await client.isBlocked('198.51.100.77')).toEqual({
      blocked: true, reason: 'Auto-blocked: BLOCK verdict',
    });
    expect(service.blocks).toEqual([{ ip: '198.51.100.77', reason: 'Auto-blocked: BLOCK verdict' }]);
  });

  it('surfaces BLOCK per-event in a strict batch response', async () => {
    const service = new StrictIngestService();
    const client = makeClient(service);

    const events = await client.ingestBatch(
      [
        { event_type: 'login', user_id: 'u1' },
        { event_type: 'search', user_id: 'u2', query: 'DROP TABLE users' },
      ],
      [{ client_ip: '203.0.113.11' }, { client_ip: '203.0.113.12' }],
    );

    expect(events.map((e) => e.verdict)).toEqual(['ALLOW', 'BLOCK']);
    expect(service.parsed).toHaveLength(2);
  });

  it('batch rejects a packet the parser cannot accept', async () => {
    const service = new StrictIngestService();

    const res = await service.send({
      method: 'POST',
      endpoint: '/api/v1/ingest/batch',
      body: { events: [{ payload: { event: {}, actor: {} }, metadata: {} }] },
    });
    expect(res.status).toBe(400);
    expect(JSON.parse(res.body).error).toContain('events[0]');
  });
});
