import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FetchArgosTransport } from '../../src/adapters/http/fetch-transport';
import { CircuitBreaker } from '../../src/domain/resilience';
import { ArgosCircuitOpenError, ArgosError, ArgosTimeoutError } from '../../src/domain/errors';
import { DEFAULTS, mergeDefaults } from '../../src/domain/configuration';
import { FakeClock } from '../helpers/fake-clock';
import { RecordingDiagnostics } from '../helpers/recording-diagnostics';

function makeTransport(overrides: Partial<Parameters<typeof mergeDefaults>[0]> = {}) {
  const clock = new FakeClock();
  const breaker = new CircuitBreaker({ threshold: 5, timeout: 60_000 }, clock);
  const diag = new RecordingDiagnostics();
  const config = mergeDefaults({
    apiKey: 'test-key',
    baseURL: 'https://api.example.test',
    retryBaseDelay: 1,
    retryJitter: false,
    maxRetries: 2,
    ...overrides,
  });
  const transport = new FetchArgosTransport(config, breaker, { get: () => 'env-1' }, diag);
  return { transport, breaker, diag, clock, config };
}

function jsonFetch(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status, headers }));
}

describe('FetchArgosTransport', () => {
  beforeEach(() => { vi.unstubAllGlobals(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('sends SDK headers, JSON body and query string', async () => {
    const fetchMock = jsonFetch({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const { transport } = makeTransport();

    await transport.send({
      method: 'POST', endpoint: '/api/v1/ingest',
      body: { payload: { a: 1 } }, query: { q: 'a b' },
    });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.example.test/api/v1/ingest?q=a+b');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"payload":{"a":1}}');
    const headers = init.headers as Record<string, string>;
    expect(headers['X-API-Key']).toBe('test-key');
    expect(headers['X-Environment-ID']).toBe('env-1');
    expect(headers['X-Argos-Schema-Version']).toBe('2');
    expect(headers['User-Agent']).toMatch(/^Argos-TypeScript-SDK\/\d+\.\d+\.\d+$/);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('omits X-Environment-ID when the environment is unknown', async () => {
    const fetchMock = jsonFetch({});
    vi.stubGlobal('fetch', fetchMock);
    const transport = new FetchArgosTransport(
      mergeDefaults({ apiKey: 'k', baseURL: 'https://x.test', maxRetries: 0 }),
      new CircuitBreaker(),
      { get: () => '' },
      new RecordingDiagnostics(),
    );
    await transport.send({ method: 'GET', endpoint: '/health' });
    const headers = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>;
    expect(headers['X-Environment-ID']).toBeUndefined();
  });

  it('allows extra headers to override defaults', async () => {
    const fetchMock = jsonFetch({});
    vi.stubGlobal('fetch', fetchMock);
    const { transport } = makeTransport();
    await transport.send({ method: 'GET', endpoint: '/x', extraHeaders: { 'X-API-Key': 'override' } });
    const headers = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>;
    expect(headers['X-API-Key']).toBe('override');
  });

  it('retries 5xx responses and returns the eventual success', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('boom', { status: 500 }))
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const { transport, breaker } = makeTransport();

    const res = await transport.send({ method: 'GET', endpoint: '/x' });
    expect(res).toEqual({ status: 200, body: '{"ok":true}' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(breaker.isOpen()).toBe(false);
  });

  it('returns the final 5xx after exhausting retries and records a failure', async () => {
    const fetchMock = vi.fn(async () => new Response('down', { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);
    const { transport, breaker } = makeTransport({ maxRetries: 1 });

    const res = await transport.send({ method: 'GET', endpoint: '/x' });
    expect(res).toEqual({ status: 503, body: 'down' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(breaker.failureCountValue).toBe(1);
  });

  it('does not retry 4xx responses', async () => {
    const fetchMock = jsonFetch({ error: 'bad' }, 401);
    vi.stubGlobal('fetch', fetchMock);
    const { transport } = makeTransport();
    const res = await transport.send({ method: 'GET', endpoint: '/x' });
    expect(res.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('parses Retry-After on 429', async () => {
    vi.stubGlobal('fetch', jsonFetch({ error: 'slow' }, 429, { 'Retry-After': '7' }));
    const { transport } = makeTransport({ maxRetries: 0 });
    const res = await transport.send({ method: 'GET', endpoint: '/x' });
    expect(res.status).toBe(429);
    expect(res.retryAfterSecs).toBe(7);
  });

  it('defaults Retry-After to 60 when the header is missing', async () => {
    vi.stubGlobal('fetch', jsonFetch({ error: 'slow' }, 429));
    const { transport } = makeTransport({ maxRetries: 0 });
    expect((await transport.send({ method: 'GET', endpoint: '/x' })).retryAfterSecs).toBe(60);
  });

  it('retries Node-style network failures, then throws ArgosError', async () => {
    const fetchMock = vi.fn(async () => {
      const err = new TypeError('fetch failed') as TypeError & { cause?: { code: string } };
      err.cause = { code: 'ECONNREFUSED' };
      throw err;
    });
    vi.stubGlobal('fetch', fetchMock);
    const { transport, breaker, diag } = makeTransport({ maxRetries: 1 });

    await expect(transport.send({ method: 'GET', endpoint: '/x' })).rejects.toThrow(ArgosError);
    await expect(transport.send({ method: 'GET', endpoint: '/x' })).rejects.toThrow(/Connection error.*ECONNREFUSED/);
    expect(fetchMock).toHaveBeenCalledTimes(4); // 2 attempts × 2 calls
    expect(diag.warnMessages.length).toBeGreaterThan(0);
    expect(breaker.isOpen()).toBe(false); // 2 failures, threshold is 5
  });

  it('maps timeouts to ArgosTimeoutError', async () => {
    const fetchMock = vi.fn(async () => {
      throw new DOMException('The operation timed out.', 'TimeoutError');
    });
    vi.stubGlobal('fetch', fetchMock);
    const { transport } = makeTransport({ maxRetries: 0 });
    await expect(transport.send({ method: 'GET', endpoint: '/x' })).rejects.toThrow(ArgosTimeoutError);
  });

  it('opens the circuit after repeated failures and short-circuits', async () => {
    const failing = vi.fn(async () => new Response('down', { status: 500 }));
    vi.stubGlobal('fetch', failing);
    const clock = new FakeClock();
    const breaker = new CircuitBreaker({ threshold: 2, timeout: 1_000 }, clock);
    const transport = new FetchArgosTransport(
      mergeDefaults({ apiKey: 'k', baseURL: 'https://x.test', maxRetries: 0 }),
      breaker, { get: () => '' }, new RecordingDiagnostics(),
    );

    await transport.send({ method: 'GET', endpoint: '/x' });
    await transport.send({ method: 'GET', endpoint: '/x' });
    expect(breaker.isOpen()).toBe(true);

    const callsBefore = failing.mock.calls.length;
    await expect(transport.send({ method: 'GET', endpoint: '/x' })).rejects.toThrow(ArgosCircuitOpenError);
    expect(failing.mock.calls.length).toBe(callsBefore);

    clock.advance(1_001);
    await transport.send({ method: 'GET', endpoint: '/x' });
    expect(failing.mock.calls.length).toBe(callsBefore + 1);
  });

  it('defaults to the documented base URL', () => {
    expect(DEFAULTS.baseURL).toBe('https://api.argossecops.com');
  });
});
