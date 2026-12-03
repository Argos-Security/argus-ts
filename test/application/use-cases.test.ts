import { describe, expect, it } from 'vitest';
import { IngestEventUseCase } from '../../src/application/use-cases/ingest-event';
import { IngestBatchUseCase } from '../../src/application/use-cases/ingest-batch';
import { CheckAccessUseCase } from '../../src/application/use-cases/check-access';
import { BlockEntityUseCase } from '../../src/application/use-cases/block-entity';
import { GetDecisionUseCase } from '../../src/application/use-cases/get-decision';
import { HealthCheckUseCase } from '../../src/application/use-cases/health-check';
import { DetectEnvironmentUseCase } from '../../src/application/use-cases/detect-environment';
import { EventQueueUseCase } from '../../src/application/use-cases/event-queue';
import { SpecValidationService } from '../../src/application/services/spec-validation-service';
import { BlocklistCache } from '../../src/domain/caching';
import { CircuitBreaker } from '../../src/domain/resilience';
import { mergeDefaults, type ArgosOptions } from '../../src/domain/configuration';
import {
  ArgosAuthenticationError, ArgosCircuitOpenError, ArgosValidationError,
} from '../../src/domain/errors';
import type { SpecSource } from '../../src/ports/outbound/spec-source';
import { FakeClock } from '../helpers/fake-clock';
import { FakeTransport, jsonResponse } from '../helpers/fake-transport';
import { RecordingDiagnostics } from '../helpers/recording-diagnostics';

const ENV = 'f5256970-7c07-78c5-3a85-203022e59a95';

function specService(raw: string | null = null) {
  const source: SpecSource = { async fetch() { return raw; } };
  return new SpecValidationService(source, 3_600_000, new FakeClock(), new RecordingDiagnostics());
}

function ingestUsecase(opts: {
  transport?: FakeTransport;
  config?: Partial<ArgosOptions>;
  cache?: BlocklistCache;
  breaker?: CircuitBreaker;
  block?: BlockEntityUseCase;
  diag?: RecordingDiagnostics;
  spec?: SpecValidationService;
  env?: string;
} = {}) {
  const transport = opts.transport ?? new FakeTransport();
  const clock = new FakeClock();
  const cache = opts.cache ?? new BlocklistCache(60_000, clock);
  const breaker = opts.breaker ?? new CircuitBreaker({ threshold: 5, timeout: 60_000 }, clock);
  const diag = opts.diag ?? new RecordingDiagnostics();
  const block = opts.block ?? new BlockEntityUseCase(transport);
  const usecase = new IngestEventUseCase(
    mergeDefaults({ apiKey: 'k', environmentId: ENV, ...opts.config }),
    transport, opts.spec ?? specService(), cache, breaker, block, diag,
    { get: () => opts.env ?? ENV },
  );
  return { usecase, transport, cache, breaker, diag, block };
}

describe('IngestEventUseCase', () => {
  it('POSTs /api/v1/ingest with payload + normalized metadata and returns an Event', async () => {
    const transport = new FakeTransport(() => jsonResponse({
      event_id: 'evt-1', verdict: 'ALLOW', anomaly_score: 0.1,
    }));
    const { usecase } = ingestUsecase({ transport });

    const event = await usecase.execute(
      { event_type: 'login', user_id: 'u1', status: 'success' },
      { client_ip: '203.0.113.5' },
    );

    expect(transport.lastRequest).toMatchObject({ method: 'POST', endpoint: '/api/v1/ingest' });
    const body = transport.lastRequest!.body as { payload: Record<string, unknown>; metadata: Record<string, string> };
    expect(body.payload).toMatchObject({
      schema_version: 2,
      event: { type: 'login', method: 'POST', path: '/', status: 'success' },
      actor: { ip: '203.0.113.5', user_id: 'u1' },
      data: { body: '{}', query: {}, headers: {}, body_encoding: 'json' },
    });
    expect(body.metadata).toMatchObject({ env_id: ENV, externalID: 'u1', schema_version: '2' });
    expect(event).toMatchObject({ id: 'evt-1', verdict: 'ALLOW', anomalyScore: 0.1 });
  });

  it('rejects invalid metadata before any network call', async () => {
    const transport = new FakeTransport();
    const { usecase } = ingestUsecase({ transport });
    await expect(usecase.execute({}, { client_ip: 'bad-ip' })).rejects.toThrow(ArgosValidationError);
    expect(transport.requests).toHaveLength(0);
  });

  it('surfaces 401 as ArgosAuthenticationError', async () => {
    const transport = new FakeTransport(() => ({ status: 401, body: '{}' }));
    const { usecase } = ingestUsecase({ transport });
    await expect(usecase.execute({ user_id: 'u' }, { client_ip: '203.0.113.5' })).rejects.toThrow(ArgosAuthenticationError);
  });

  it('throws ArgosCircuitOpenError without calling the API when open', async () => {
    const transport = new FakeTransport();
    const breaker = new CircuitBreaker({ threshold: 1, timeout: 60_000 }, new FakeClock());
    breaker.recordFailure();
    const { usecase } = ingestUsecase({ transport, breaker });
    await expect(usecase.execute({ user_id: 'u' })).rejects.toThrow(ArgosCircuitOpenError);
    expect(transport.requests).toHaveLength(0);
  });

  it('records a breaker failure on 5xx', async () => {
    const transport = new FakeTransport(() => ({ status: 500, body: 'down' }));
    const { usecase, breaker } = ingestUsecase({ transport });
    await expect(usecase.execute({ user_id: 'u' }, { client_ip: '203.0.113.5' })).rejects.toThrow();
    expect(breaker.failureCountValue).toBe(1);
  });

  it('auto-blocks the client IP on a BLOCK verdict when enabled', async () => {
    const transport = new FakeTransport((req) => {
      if (req.endpoint === '/api/v1/ingest') return jsonResponse({ verdict: 'BLOCK', anomaly_score: 0.99 }, 403);
      return jsonResponse({ id: 'entry-1' });
    });
    const { usecase, cache } = ingestUsecase({
      transport,
      config: { autoBlockOnBlock: true },
    });

    const event = await usecase.execute({ user_id: 'u' }, { client_ip: '203.0.113.7' });
    await new Promise((r) => setTimeout(r, 0));

    expect(event.verdict).toBe('BLOCK');
    expect(cache.get('ip:203.0.113.7')).toEqual({ blocked: true, reason: 'Auto-blocked: BLOCK verdict' });
    const blockReq = transport.requests.find((r) => r.endpoint === '/api/v1/admin/blocklist');
    expect(blockReq?.body).toMatchObject({ type: 'ip', value: '203.0.113.7', environment_id: ENV });
  });

  it('does not auto-block when the switch is off', async () => {
    const transport = new FakeTransport(() => jsonResponse({ verdict: 'BLOCK' }, 403));
    const { usecase, cache } = ingestUsecase({ transport });
    await usecase.execute({ user_id: 'u' }, { client_ip: '203.0.113.8' });
    await new Promise((r) => setTimeout(r, 0));
    expect(cache.get('ip:203.0.113.8')).toBeNull();
    expect(transport.requests).toHaveLength(1);
  });

  it('attaches sdk_validation metadata when the spec is loaded', async () => {
    const spec = specService(JSON.stringify({ paths: { '/api/todos': { post: {} } } }));
    await spec.initialize();
    const transport = new FakeTransport(() => jsonResponse({ event_id: 'e' }));
    const { usecase } = ingestUsecase({ transport, spec });

    await usecase.execute({
      event: { type: 'http_request', method: 'POST', path: '/api/todos' },
      actor: { ip: '203.0.113.5' },
      data: { headers: {}, query: {}, body: '{"a":1}' },
    });

    const meta = (transport.lastRequest!.body as { metadata: Record<string, string> }).metadata;
    expect(meta.sdk_validation).toBeDefined();
    expect(JSON.parse(meta.sdk_validation)).toMatchObject({ valid: true, route_matched: true });
  });

  it('skips spec validation when no route information is present', async () => {
    const transport = new FakeTransport(() => jsonResponse({ event_id: 'e' }));
    const { usecase } = ingestUsecase({ transport });
    await usecase.execute({ user_id: 'u' }, { client_ip: '203.0.113.5' });
    const meta = (transport.lastRequest!.body as { metadata: Record<string, string> }).metadata;
    expect(meta.sdk_validation).toBeUndefined();
  });
});

describe('IngestBatchUseCase', () => {
  it('POSTs every packet to /ingest/batch and maps responses to Events', async () => {
    const transport = new FakeTransport(() => jsonResponse({
      events: [{ event_id: 'e1' }, { event_id: 'e2', verdict: 'BLOCK' }],
    }));
    const config = mergeDefaults({ apiKey: 'k', environmentId: ENV });
    const usecase = new IngestBatchUseCase(
      config, transport, new BlockEntityUseCase(transport),
      new RecordingDiagnostics(), { get: () => ENV },
    );

    const events = await usecase.execute(
      [{ user_id: 'a' }, { user_id: 'b' }],
      [{ client_ip: '203.0.113.5' }, { client_ip: '203.0.113.6' }],
    );
    expect(events.map((e) => e.id)).toEqual(['e1', 'e2']);

    const body = transport.lastRequest!.body as { events: Array<{ payload: Record<string, unknown>; metadata: Record<string, string> }> };
    expect(body.events).toHaveLength(2);
    expect(body.events[0].payload).toMatchObject({
      schema_version: 2,
      event: { type: 'custom', method: 'POST', path: '/' },
      actor: { ip: '203.0.113.5', user_id: 'a' },
    });
    expect(body.events[0].metadata).toMatchObject({ env_id: ENV, externalID: 'a' });
  });

  it('validates every packet before sending', async () => {
    const transport = new FakeTransport(() => jsonResponse({ events: [] }));
    const usecase = new IngestBatchUseCase(
      mergeDefaults({ apiKey: 'k' }), transport, new BlockEntityUseCase(transport),
      new RecordingDiagnostics(), { get: () => ENV },
    );
    await expect(usecase.execute([{ user_id: 'a' }], [{ client_ip: 'nope' }]))
      .rejects.toThrow(ArgosValidationError);
    expect(transport.requests).toHaveLength(0);
  });
});

describe('CheckAccessUseCase', () => {
  function setup(handler?: ConstructorParameters<typeof FakeTransport>[0]) {
    const transport = new FakeTransport(handler);
    const clock = new FakeClock();
    const cache = new BlocklistCache(60_000, clock);
    const breaker = new CircuitBreaker({ threshold: 2, timeout: 5_000 }, clock);
    const usecase = new CheckAccessUseCase(transport, cache, breaker);
    return { transport, cache, breaker, usecase, clock };
  }

  it('returns the IP block decision and caches it', async () => {
    const { usecase, transport } = setup(() => jsonResponse({ blocked: true, reason: 'abuse' }));
    expect(await usecase.isIpBlocked('203.0.113.1')).toEqual({ blocked: true, reason: 'abuse' });
    expect(await usecase.isIpBlocked('203.0.113.1')).toEqual({ blocked: true, reason: 'abuse' });
    expect(transport.requests).toHaveLength(1);
  });

  it('uses the documented blocklist endpoints', async () => {
    const { usecase, transport } = setup(() => jsonResponse({ blocked: false }));
    await usecase.isIpBlocked('203.0.113.1');
    await usecase.isUserBlocked('user-1');
    expect(transport.requests[0]).toMatchObject({
      method: 'GET', endpoint: '/api/v1/admin/blocklist/ip/check', query: { ip: '203.0.113.1' },
    });
    expect(transport.requests[1]).toMatchObject({
      method: 'GET', endpoint: '/api/v1/admin/blocklist/user/check', query: { user_id: 'user-1' },
    });
  });

  it('combines IP and user reasons in checkAccess', async () => {
    const { usecase } = setup((req) => req.endpoint.endsWith('/ip/check')
      ? jsonResponse({ blocked: true, reason: 'ip-rule' })
      : jsonResponse({ blocked: true, reason: 'user-rule' }));
    const status = await usecase.checkAccess('203.0.113.1', 'u1');
    expect(status).toMatchObject({
      ip_blocked: true, user_blocked: true, blocked: true,
      block_reason: 'ip-rule; user-rule',
    });
  });

  it('fails open (not blocked) on transport errors and records a failure', async () => {
    const { usecase, breaker, cache } = setup(() => { throw new Error('offline'); });
    expect(await usecase.isIpBlocked('203.0.113.2')).toEqual({ blocked: false, reason: '' });
    expect(breaker.failureCountValue).toBe(1);
    expect(cache.get('ip:203.0.113.2')).toBeNull();
  });

  it('fails open without a request when the circuit is open', async () => {
    const { usecase, breaker, transport } = setup(() => jsonResponse({ blocked: true }));
    breaker.recordFailure();
    breaker.recordFailure();
    expect(await usecase.isIpBlocked('203.0.113.3')).toEqual({ blocked: false, reason: '' });
    expect(transport.requests).toHaveLength(0);
  });

  it('expires cached decisions after the TTL', async () => {
    const { usecase, transport, clock } = setup(() => jsonResponse({ blocked: true, reason: 'r' }));
    await usecase.isIpBlocked('203.0.113.4');
    clock.advance(60_001);
    await usecase.isIpBlocked('203.0.113.4');
    expect(transport.requests).toHaveLength(2);
  });
});

describe('BlockEntityUseCase', () => {
  it('blocks IPs and users with the documented payload', async () => {
    const transport = new FakeTransport(() => jsonResponse({ id: 'entry-1' }));
    const uc = new BlockEntityUseCase(transport);

    expect(await uc.blockIP('203.0.113.1', ENV, 'scanner')).toEqual({ id: 'entry-1' });
    expect(transport.lastRequest).toMatchObject({
      method: 'POST', endpoint: '/api/v1/admin/blocklist',
      body: { type: 'ip', value: '203.0.113.1', environment_id: ENV, reason: 'scanner' },
    });

    await uc.blockUser('user-1', ENV);
    expect(transport.lastRequest!.body).toMatchObject({ type: 'user', value: 'user-1' });
    expect((transport.lastRequest!.body as Record<string, unknown>).reason).toBeUndefined();
  });

  it('unblocks by id with URL-encoding and lists entries', async () => {
    const transport = new FakeTransport((req) => req.method === 'DELETE'
      ? jsonResponse({})
      : jsonResponse([{ id: 'a' }, { id: 'b' }]));
    const uc = new BlockEntityUseCase(transport);

    await uc.unblock('id/with space');
    expect(transport.lastRequest).toMatchObject({
      method: 'DELETE', endpoint: '/api/v1/admin/blocklist/id%2Fwith%20space',
    });
    expect(await uc.list()).toEqual([{ id: 'a' }, { id: 'b' }]);
  });

  it('returns [] when the API returns a non-array', async () => {
    const uc = new BlockEntityUseCase(new FakeTransport(() => jsonResponse({}))); 
    expect(await uc.list()).toEqual([]);
  });
});

describe('GetDecisionUseCase', () => {
  it('GETs the decision endpoint and defaults to pending', async () => {
    const transport = new FakeTransport(() => jsonResponse({ verdict: 'allow', reason: 'ok' }));
    const uc = new GetDecisionUseCase(transport);
    expect(await uc.execute('evt/1')).toEqual({ verdict: 'allow', reason: 'ok' });
    expect(transport.lastRequest).toMatchObject({
      method: 'GET', endpoint: '/api/v1/events/evt%2F1/decision',
    });

    transport.handler = () => jsonResponse({});
    expect(await uc.execute('evt-2')).toEqual({ verdict: 'pending', reason: '' });
  });
});

describe('HealthCheckUseCase', () => {
  it('returns the parsed body on 2xx and {} on failure without throwing', async () => {
    const transport = new FakeTransport(() => jsonResponse({ status: 'ok' }));
    const uc = new HealthCheckUseCase(transport);
    expect(await uc.execute()).toEqual({ status: 'ok' });

    transport.handler = () => ({ status: 503, body: '' });
    expect(await uc.execute()).toEqual({});

    transport.handler = () => { throw new Error('offline'); };
    expect(await uc.execute()).toEqual({});
  });
});

describe('DetectEnvironmentUseCase', () => {
  it('skips the API when an environment already exists', async () => {
    const transport = new FakeTransport();
    let env = 'existing';
    const uc = new DetectEnvironmentUseCase(transport, (id) => { env = id; }, () => env, new RecordingDiagnostics());
    await uc.execute();
    expect(transport.requests).toHaveLength(0);
  });

  it('stores a detected environment id', async () => {
    const transport = new FakeTransport(() => jsonResponse({ environment_id: 'detected' }));
    let env = '';
    const diag = new RecordingDiagnostics();
    const uc = new DetectEnvironmentUseCase(transport, (id) => { env = id; }, () => env, diag);
    await uc.execute();
    expect(env).toBe('detected');
    expect(diag.infoMessages.join(' ')).toContain('detected');
  });

  it('stays silent on failures and non-2xx', async () => {
    let env = '';
    const uc = new DetectEnvironmentUseCase(
      new FakeTransport(() => ({ status: 500, body: '' })),
      (id) => { env = id; }, () => env, new RecordingDiagnostics(),
    );
    await uc.execute();
    expect(env).toBe('');

    const throwing = new DetectEnvironmentUseCase(
      new FakeTransport(() => { throw new Error('offline'); }),
      (id) => { env = id; }, () => env, new RecordingDiagnostics(),
    );
    await expect(throwing.execute()).resolves.toBeUndefined();
    expect(env).toBe('');
  });
});

describe('EventQueueUseCase', () => {
  it('flushes queued events as one batch and empties the queue', async () => {
    const transport = new FakeTransport(() => jsonResponse({ events: [{ event_id: 'e1' }, { event_id: 'e2' }] }));
    const uc = new EventQueueUseCase(
      mergeDefaults({ apiKey: 'k', environmentId: ENV }),
      new IngestBatchUseCase(
        mergeDefaults({ apiKey: 'k', environmentId: ENV }), transport,
        new BlockEntityUseCase(transport), new RecordingDiagnostics(), { get: () => ENV },
      ),
      new RecordingDiagnostics(),
    );

    uc.enqueue({ user_id: 'a' }, { client_ip: '203.0.113.5' });
    uc.enqueue({ user_id: 'b' }, { client_ip: '203.0.113.6' });
    const events = await uc.flush();
    expect(events.map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(await uc.flush()).toEqual([]);
  });

  it('drops the oldest event when the queue is full', async () => {
    const transport = new FakeTransport(() => jsonResponse({ events: [] }));
    const config = mergeDefaults({ apiKey: 'k', queueSize: 2, environmentId: ENV });
    const diag = new RecordingDiagnostics();
    const uc = new EventQueueUseCase(
      config,
      new IngestBatchUseCase(config, transport, new BlockEntityUseCase(transport), diag, { get: () => ENV }),
      diag,
    );
    uc.enqueue({ user_id: 'first' }, { client_ip: '203.0.113.1' });
    uc.enqueue({ user_id: 'second' }, { client_ip: '203.0.113.2' });
    uc.enqueue({ user_id: 'third' }, { client_ip: '203.0.113.3' });
    await uc.flush();
    const body = transport.lastRequest!.body as { events: Array<{ payload: { actor: { user_id: string } } }> };
    expect(body.events.map((e) => e.payload.actor.user_id)).toEqual(['second', 'third']);
    expect(diag.warnMessages.join(' ')).toContain('queue full');
  });
});
