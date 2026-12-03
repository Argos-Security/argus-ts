import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { createNextMiddleware } from '../../src/middleware/next';
import { makeStubClient } from '../helpers/stub-client';

function makeRequest(path = '/api/todos', headers: Record<string, string> = { 'user-agent': 'vitest' }) {
  return new NextRequest(`http://localhost${path}`, { headers });
}

describe('createNextMiddleware', () => {
  it('allows a request in sync mode and annotates the response', async () => {
    const { client, calls } = makeStubClient();
    const mw = createNextMiddleware({ client, mode: 'sync' });

    const res = await mw(makeRequest('/api/todos?x=1', { 'user-agent': 'vitest', 'x-user-id': 'u-1' }));

    expect(calls.ingest).toHaveLength(1);
    expect(calls.ingest[0]).toMatchObject({
      event: { method: 'GET', path: '/api/todos' },
      actor: { user_id: 'u-1' },
      data: { query: { x: '1' } },
    });
    expect(res.headers.get('x-argos-verdict')).toBe('allow');
    expect(res.headers.get('x-argos-reason')).toBe('ingest_response');
  });

  it('returns 403 with verdict headers when the verdict is BLOCK', async () => {
    const { client } = makeStubClient({ verdict: 'BLOCK', anomalyScore: 0.66 });
    const mw = createNextMiddleware({ client, mode: 'sync' });

    const res = await mw(makeRequest());

    expect(res.status).toBe(403);
    expect(res.headers.get('x-argos-verdict')).toBe('block');
    expect(res.headers.get('x-argos-reason')).toBe('anomaly_score=0.66');
    await expect(res.json()).resolves.toMatchObject({ error: 'blocked' });
  });

  it('bypasses Next internals and the configured excludes', async () => {
    const { client, calls } = makeStubClient();
    const mw = createNextMiddleware({ client, mode: 'sync' });

    const res = await mw(makeRequest('/_next/static/chunk.js'));
    expect(res.status).toBe(200);
    expect(calls.ingest).toHaveLength(0);

    const custom = createNextMiddleware({ client, mode: 'sync', excludePaths: ['/public'] });
    await custom(makeRequest('/public/data'));
    expect(calls.ingest).toHaveLength(0);
  });

  it('queues in async mode and marks async_pending', async () => {
    const { client, calls } = makeStubClient({ verdict: 'BLOCK' });
    const mw = createNextMiddleware({ client, mode: 'async' });

    const res = await mw(makeRequest());
    expect(calls.queueEvent).toHaveLength(1);
    expect(calls.ingest).toHaveLength(0);
    expect(res.headers.get('x-argos-verdict')).toBe('allow');
    expect(res.headers.get('x-argos-reason')).toBe('async_pending');
  });

  it('skips the blocklist when the runtime exposes no IP (documented Edge limit)', async () => {
    const { client, calls } = makeStubClient({ blockedIp: '127.0.0.1' });
    const mw = createNextMiddleware({ client, mode: 'sync' });

    await mw(makeRequest());
    expect(calls.isBlocked).toHaveLength(0);
    expect(calls.ingest).toHaveLength(1);
  });

  it('fails open when ingest throws', async () => {
    const { client } = makeStubClient({ ingestError: new Error('offline') });
    const mw = createNextMiddleware({ client, mode: 'sync' });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await mw(makeRequest());
    spy.mockRestore();
    expect(res.status).toBe(200);
  });
});
