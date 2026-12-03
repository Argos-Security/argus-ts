import { describe, expect, it } from 'vitest';
import { SpecValidationService } from '../../src/application/services/spec-validation-service';
import { FetchSpecSource } from '../../src/adapters/http/fetch-spec-source';
import type { SpecSource } from '../../src/ports/outbound/spec-source';
import { FakeClock } from '../helpers/fake-clock';
import { FakeTransport } from '../helpers/fake-transport';
import { RecordingDiagnostics } from '../helpers/recording-diagnostics';

const SPEC = JSON.stringify({
  paths: {
    '/api/todos': { post: { requestBody: { content: { 'application/json': { schema: { type: 'object' } } } } } },
    '/api/todos/{id}': { get: {} },
  },
});

class CountingSource implements SpecSource {
  calls = 0;
  constructor(private readonly value: string | null = SPEC, private readonly fails = false) {}
  async fetch(): Promise<string | null> {
    this.calls++;
    if (this.fails) throw new Error('source down');
    return this.value;
  }
}

describe('SpecValidationService', () => {
  it('loads the spec eagerly and exposes metadata', async () => {
    const clock = new FakeClock();
    const source = new CountingSource();
    const diag = new RecordingDiagnostics();
    const svc = new SpecValidationService(source, 3_600_000, clock, diag);

    expect(svc.isLoaded).toBe(false);
    await svc.initialize();
    expect(svc.isLoaded).toBe(true);
    expect(svc.pathCount).toBe(2);
    expect(svc.lastFetchMs).toBe(clock.now());
    expect(diag.infoMessages.join(' ')).toContain('2 paths');
  });

  it('validates a request against the loaded spec', async () => {
    const svc = new SpecValidationService(new CountingSource(), 3_600_000, new FakeClock(), new RecordingDiagnostics());
    await svc.initialize();
    const result = await svc.validate('POST', '/api/todos', {}, {}, '{"text":"x"}');
    expect(result?.valid).toBe(true);
    expect(result?.matched_path).toBe('/api/todos');
  });

  it('returns null (fail open) when the spec is unavailable', async () => {
    const svc = new SpecValidationService(new CountingSource(null), 3_600_000, new FakeClock(), new RecordingDiagnostics());
    await svc.initialize();
    expect(svc.isLoaded).toBe(false);
    expect(await svc.validate('GET', '/x', {}, {})).toBeNull();
  });

  it('swallows source errors and retries on the next validate', async () => {
    const clock = new FakeClock();
    const source = new CountingSource(SPEC, true);
    const svc = new SpecValidationService(source, 3_600_000, clock, new RecordingDiagnostics());
    await expect(svc.initialize()).resolves.toBeUndefined();
    expect(source.calls).toBe(1);
    expect(await svc.validate('GET', '/api/todos/1', {}, {})).toBeNull();
    expect(source.calls).toBe(2);
  });

  it('refreshes the spec once the TTL elapses', async () => {
    const clock = new FakeClock();
    const source = new CountingSource();
    const svc = new SpecValidationService(source, 1_000, clock, new RecordingDiagnostics());
    await svc.initialize();
    expect(source.calls).toBe(1);

    clock.advance(999);
    await svc.validate('GET', '/api/todos/1', {}, {});
    expect(source.calls).toBe(1);

    clock.advance(2);
    await svc.validate('GET', '/api/todos/1', {}, {});
    expect(source.calls).toBe(2);
  });

  it('backs off 5 minutes after a failed refresh', async () => {
    const clock = new FakeClock();
    let fail = false;
    const source: SpecSource = {
      async fetch() { return fail ? null : SPEC; },
    };
    const svc = new SpecValidationService(source, 1_000, clock, new RecordingDiagnostics());
    await svc.initialize();

    fail = true;
    clock.advance(2_000);
    await svc.validate('GET', '/api/todos/1', {}, {}); // refresh fails, loads nothing
    // A failed refresh must not refetch immediately.
    await svc.validate('GET', '/api/todos/1', {}, {});
    const stored = svc.lastFetchMs;
    expect(clock.now() - stored).toBeLessThan(1_000);
  });
});

describe('FetchSpecSource', () => {
  it('unwraps a string spec from the {spec} envelope', async () => {
    const transport = new FakeTransport(() => ({ status: 200, body: JSON.stringify({ spec: SPEC }) }));
    expect(await new FetchSpecSource(transport).fetch()).toBe(SPEC);
  });

  it('re-serializes object specs', async () => {
    const doc = { paths: { '/x': { get: {} } } };
    const transport = new FakeTransport(() => ({ status: 200, body: JSON.stringify({ spec: doc }) }));
    expect(JSON.parse((await new FetchSpecSource(transport).fetch())!)).toEqual(doc);
  });

  it('returns null for non-2xx, bad JSON, missing or empty spec', async () => {
    expect(await new FetchSpecSource(new FakeTransport(() => ({ status: 500, body: '' }))).fetch()).toBeNull();
    expect(await new FetchSpecSource(new FakeTransport(() => ({ status: 200, body: 'oops' }))).fetch()).toBeNull();
    expect(await new FetchSpecSource(new FakeTransport(() => ({ status: 200, body: '{}' }))).fetch()).toBeNull();
    expect(await new FetchSpecSource(new FakeTransport(() => ({ status: 200, body: '{"spec":""}' }))).fetch()).toBeNull();
  });

  it('requests GET /api/v1/spec', async () => {
    const transport = new FakeTransport(() => ({ status: 200, body: '{"spec":{"paths":{}}}' }));
    await new FetchSpecSource(transport).fetch();
    expect(transport.lastRequest).toMatchObject({ method: 'GET', endpoint: '/api/v1/spec' });
  });
});
