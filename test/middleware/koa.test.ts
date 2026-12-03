import { describe, expect, it, vi } from 'vitest';
import type { Context, Next } from 'koa';
import { createKoaMiddleware } from '../../src/middleware/koa';
import { makeStubClient } from '../helpers/stub-client';

interface FakeCtx {
  method: string;
  path: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  ip: string;
  status: number;
  body: unknown;
  request: { body: unknown };
  responseHeaders: Record<string, string>;
  set: (key: string, value: string) => void;
}

function makeCtx(overrides: Partial<FakeCtx> = {}): FakeCtx {
  const ctx: FakeCtx = {
    method: 'GET',
    path: '/',
    query: {},
    headers: { 'user-agent': 'vitest' },
    ip: '203.0.113.10',
    status: 404,
    body: undefined,
    request: { body: undefined },
    responseHeaders: {},
    set(key, value) { ctx.responseHeaders[key.toLowerCase()] = value; },
    ...overrides,
  };
  return ctx;
}

describe('createKoaMiddleware', () => {
  it('ingests in sync mode, calls next and sets verdict headers after it', async () => {
    const { client, calls } = makeStubClient();
    const mw = createKoaMiddleware({ client, mode: 'sync' });
    const ctx = makeCtx();
    const next = vi.fn(async () => {}) as unknown as Next;

    await mw(ctx as unknown as Context, next);

    expect(calls.ingest).toHaveLength(1);
    expect(calls.ingest[0]).toMatchObject({ event: { method: 'GET', path: '/' } });
    expect(next).toHaveBeenCalledOnce();
    expect(ctx.responseHeaders['x-argos-verdict']).toBe('allow');
    expect(ctx.responseHeaders['x-argos-reason']).toBe('ingest_response');
  });

  it('blocks in sync mode without calling downstream', async () => {
    const { client } = makeStubClient({ verdict: 'BLOCK', anomalyScore: 0.7 });
    const mw = createKoaMiddleware({ client, mode: 'sync' });
    const ctx = makeCtx();
    const next = vi.fn(async () => {}) as unknown as Next;

    await mw(ctx as unknown as Context, next);

    expect(ctx.status).toBe(403);
    expect(ctx.responseHeaders['x-argos-verdict']).toBe('block');
    expect(ctx.responseHeaders['x-argos-reason']).toBe('anomaly_score=0.7');
    expect(ctx.body).toMatchObject({ error: 'blocked' });
    expect(next).not.toHaveBeenCalled();
  });

  it('blocks listed IPs before ingest', async () => {
    const { client, calls } = makeStubClient({ blockedIp: '203.0.113.10' });
    const mw = createKoaMiddleware({ client, mode: 'sync' });
    const ctx = makeCtx();

    await mw(ctx as unknown as Context, vi.fn() as unknown as Next);
    expect(ctx.status).toBe(403);
    expect(calls.ingest).toHaveLength(0);
  });

  it('skips excluded paths', async () => {
    const { client, calls } = makeStubClient();
    const mw = createKoaMiddleware({ client });
    const ctx = makeCtx({ path: '/metrics' });
    const next = vi.fn(async () => {}) as unknown as Next;

    await mw(ctx as unknown as Context, next);
    expect(next).toHaveBeenCalledOnce();
    expect(calls.ingest).toHaveLength(0);
  });

  it('queues in async mode and labels headers async_pending', async () => {
    const { client, calls } = makeStubClient({ verdict: 'BLOCK' });
    const mw = createKoaMiddleware({ client, mode: 'async' });
    const ctx = makeCtx();
    const next = vi.fn(async () => {}) as unknown as Next;

    await mw(ctx as unknown as Context, next);
    expect(calls.queueEvent).toHaveLength(1);
    expect(calls.ingest).toHaveLength(0);
    expect(ctx.responseHeaders['x-argos-verdict']).toBe('allow');
    expect(ctx.responseHeaders['x-argos-reason']).toBe('async_pending');
  });

  it('fails open when ingest throws', async () => {
    const { client } = makeStubClient({ ingestError: new Error('offline') });
    const mw = createKoaMiddleware({ client, mode: 'sync' });
    const ctx = makeCtx();
    const next = vi.fn(async () => {}) as unknown as Next;
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await mw(ctx as unknown as Context, next);
    spy.mockRestore();
    expect(next).toHaveBeenCalledOnce();
  });

  it('serializes request bodies when includeBody is on', async () => {
    const { client, calls } = makeStubClient();
    const mw = createKoaMiddleware({ client, mode: 'sync' });
    const ctx = makeCtx({ method: 'POST', request: { body: { text: 'hi' } } });

    await mw(ctx as unknown as Context, vi.fn() as unknown as Next);
    expect((calls.ingest[0].data as Record<string, unknown>).body).toBe('{"text":"hi"}');
  });
});
