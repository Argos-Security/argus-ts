import { describe, expect, it, vi, afterEach } from 'vitest';
import { ArgosClient, argosClient, createClient, createClientSync } from '../../src/composition/argos-client';
import { Event } from '../../src/domain/models/event';
import { FakeClock } from '../helpers/fake-clock';
import { FakeTransport, jsonResponse } from '../helpers/fake-transport';
import { RecordingDiagnostics } from '../helpers/recording-diagnostics';
import type { SpecSource } from '../../src/ports/outbound/spec-source';

const ENV = 'f5256970-7c07-78c5-3a85-203022e59a95';

function makeClient(handler?: ConstructorParameters<typeof FakeTransport>[0], env = ENV) {
  const transport = new FakeTransport(handler);
  const specSource: SpecSource = { fetch: async () => null };
  const diag = new RecordingDiagnostics();
  const client = new ArgosClient(
    { apiKey: 'k', environmentId: env },
    { transport, specSource, clock: new FakeClock(), diagnostics: diag },
  );
  return { client, transport, diag };
}

describe('ArgosClient composition', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('exposes merged configuration and the environment id', () => {
    const { client } = makeClient();
    expect(client.getConfig().apiKey).toBe('k');
    expect(client.getConfig().timeout).toBe(30_000);
    expect(client.getEnvironmentId()).toBe(ENV);
    expect(client.specValidator()).toBeDefined();
  });

  it('ingests an event end-to-end through the port', async () => {
    const { client, transport } = makeClient(() => jsonResponse({ event_id: 'e1', verdict: 'ALLOW' }));
    const event = await client.ingest({ event_type: 'login', user_id: 'u1' }, { client_ip: '203.0.113.5' });
    expect(event.id).toBe('e1');
    expect(transport.lastRequest).toMatchObject({ endpoint: '/api/v1/ingest' });
  });

  it('queues events and flushes them as a batch', async () => {
    const { client, transport } = makeClient(() => jsonResponse({ events: [{ event_id: 'e1' }] }));
    client.queueEvent({ user_id: 'u1' }, { client_ip: '203.0.113.5' });
    expect(await client.flushQueue()).toHaveLength(1);
    expect(transport.lastRequest).toMatchObject({ endpoint: '/api/v1/ingest/batch' });
    expect(await client.flushQueue()).toEqual([]);
  });

  it('checks IP and user blocklists', async () => {
    const { client } = makeClient((req) => req.endpoint.endsWith('/ip/check')
      ? jsonResponse({ blocked: true, reason: 'ip' })
      : jsonResponse({ blocked: false }));
    expect(await client.isBlocked('203.0.113.1')).toEqual({ blocked: true, reason: 'ip' });
    expect(await client.isUserBlocked('u1')).toEqual({ blocked: false, reason: '' });
    const status = await client.checkAccess('203.0.113.1', 'u1');
    expect(status.blocked).toBe(true);
  });

  it('manages the blocklist', async () => {
    const { client } = makeClient((req) => {
      if (req.method === 'GET') return jsonResponse([{ id: 'a' }]);
      return jsonResponse({ id: 'new' });
    });
    expect(await client.getBlocklist()).toEqual([{ id: 'a' }]);
    expect(await client.blockIP('203.0.113.2', ENV)).toEqual({ id: 'new' });
    expect(await client.blockUser('u2', ENV, 'abuse')).toEqual({ id: 'new' });
    await expect(client.unblock('a')).resolves.toBeUndefined();
  });

  it('fetches a decision and health status', async () => {
    const { client } = makeClient((req) => req.endpoint === '/health'
      ? jsonResponse({ status: 'ok' })
      : jsonResponse({ verdict: 'BLOCK', reason: 'ml' }));
    expect(await client.getDecision('e1')).toEqual({ verdict: 'BLOCK', reason: 'ml' });
    expect(await client.healthCheck()).toEqual({ status: 'ok' });
  });

  it('proxies a request through /api/v1/proxy', async () => {
    const { client, transport } = makeClient(() => jsonResponse({ status: 200, body: { ok: true } }));
    const res = await client.proxy({ url: 'https://example.test/x', method: 'GET' });
    expect(res.status).toBe(200);
    expect(transport.lastRequest).toMatchObject({ method: 'POST', endpoint: '/api/v1/proxy' });
    expect((transport.lastRequest!.body as Record<string, unknown>).url).toBe('https://example.test/x');
  });

  it('auto-detects the environment when none is configured', async () => {
    const transport = new FakeTransport((req) => req.endpoint === '/api/v1/me'
      ? jsonResponse({ environment_id: 'detected-env' })
      : jsonResponse({}));
    const client = new ArgosClient(
      { apiKey: 'k' },
      { transport, specSource: { fetch: async () => null }, clock: new FakeClock(), diagnostics: new RecordingDiagnostics() },
    );
    await client.initialize();
    expect(client.getEnvironmentId()).toBe('detected-env');
    expect(client.getConfig().environmentId).toBe('detected-env');
  });

  it('getEnvironmentIdOrEmpty kicks off detection without blocking', async () => {
    const transport = new FakeTransport((req) => req.endpoint === '/api/v1/me'
      ? jsonResponse({ environment_id: 'later-env' })
      : jsonResponse({}));
    const client = new ArgosClient(
      { apiKey: 'k' },
      { transport, specSource: { fetch: async () => null }, clock: new FakeClock(), diagnostics: new RecordingDiagnostics() },
    );
    expect(client.getEnvironmentIdOrEmpty()).toBe('');
    await new Promise((r) => setTimeout(r, 0));
    expect(client.getEnvironmentId()).toBe('later-env');
  });

  it('loads and caches the OpenAPI spec from the transport', async () => {
    const specDoc = JSON.stringify({ paths: { '/x': { get: {} } } });
    const transport = new FakeTransport((req) => req.endpoint === '/api/v1/spec'
      ? jsonResponse({ spec: specDoc })
      : jsonResponse({}));
    const client = new ArgosClient(
      { apiKey: 'k', environmentId: ENV },
      { transport, clock: new FakeClock(), diagnostics: new RecordingDiagnostics() },
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(client.specValidator().isLoaded).toBe(true);
    expect(client.specValidator().pathCount).toBe(1);
  });

  it('starts and stops the background flush timer', async () => {
    vi.useFakeTimers();
    const { client, transport } = makeClient((req) => req.endpoint === '/api/v1/ingest/batch'
      ? jsonResponse({ events: [] })
      : jsonResponse({}));
    client.queueEvent({ user_id: 'u' }, { client_ip: '203.0.113.5' });
    await vi.advanceTimersByTimeAsync(5_100);
    expect(transport.requests.some((r) => r.endpoint === '/api/v1/ingest/batch')).toBe(true);

    client.queueEvent({ user_id: 'u2' }, { client_ip: '203.0.113.6' });
    client.close();
    await vi.advanceTimersByTimeAsync(5_100);
    const batchCalls = transport.requests.filter((r) => r.endpoint === '/api/v1/ingest/batch').length;
    expect(batchCalls).toBe(1);
  });

  it('does not schedule a timer when queueSize is 0', () => {
    const spy = vi.spyOn(globalThis, 'setInterval');
    const transport = new FakeTransport();
    const client = new ArgosClient(
      { apiKey: 'k', environmentId: ENV, queueSize: 0 },
      { transport, specSource: { fetch: async () => null }, clock: new FakeClock(), diagnostics: new RecordingDiagnostics() },
    );
    expect(spy).not.toHaveBeenCalled();
    expect(() => client.close()).not.toThrow();
    spy.mockRestore();
  });

  it('factory helpers return working clients', async () => {
    const transport = new FakeTransport((req) => req.endpoint === '/api/v1/me'
      ? jsonResponse({ environment_id: ENV })
      : jsonResponse({ event_id: 'e' }));
    const ports = { transport, specSource: { fetch: async () => null }, clock: new FakeClock(), diagnostics: new RecordingDiagnostics() };

    const created = await ArgosClient.create({ apiKey: 'k' }, ports);
    expect(created.getEnvironmentId()).toBe(ENV);
    expect(await created.ingest({ user_id: 'u' }, { client_ip: '203.0.113.5' })).toBeInstanceOf(Event);

    const sync = createClientSync({ apiKey: 'k', environmentId: ENV }, ports);
    expect(sync).toBeInstanceOf(ArgosClient);

    const viaFactory = await createClient({ apiKey: 'k', environmentId: ENV }, ports);
    expect(viaFactory).toBeInstanceOf(ArgosClient);
    expect(argosClient).toBe(ArgosClient);
  });
});
