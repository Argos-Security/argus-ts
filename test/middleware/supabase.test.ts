import { describe, expect, it, vi } from 'vitest';
import { createSupabaseMiddleware } from '../../src/middleware/supabase';
import { makeStubClient } from '../helpers/stub-client';

function request(path = '/', init: RequestInit = {}) {
  return new Request(`http://localhost${path}`, init);
}

const okHandler = () => new Response(JSON.stringify({ ok: true }), {
  headers: { 'content-type': 'application/json' },
});

describe('createSupabaseMiddleware', () => {
  it('wraps a handler and adds allow verdict headers', async () => {
    const { client, calls } = makeStubClient();
    const handler = createSupabaseMiddleware(client, { mode: 'sync' })(okHandler);

    const res = await handler(request('/', {
      headers: { 'x-forwarded-for': '203.0.113.10', 'user-agent': 'vitest' },
    }));

    expect(res.status).toBe(200);
    expect(calls.ingest).toHaveLength(1);
    expect(calls.ingest[0]).toMatchObject({
      event: { method: 'GET', path: '/' },
      actor: { ip: '203.0.113.10' },
    });
    expect(res.headers.get('x-argos-verdict')).toBe('allow');
    expect(res.headers.get('x-argos-reason')).toBe('ingest_response');
    await expect(res.json()).resolves.toEqual({ ok: true });
  });

  it('returns 403 when the verdict is BLOCK', async () => {
    const { client } = makeStubClient({ verdict: 'BLOCK', anomalyScore: 0.9 });
    const handler = createSupabaseMiddleware(client, { mode: 'sync' })(okHandler);

    const res = await handler(request());
    expect(res.status).toBe(403);
    expect(res.headers.get('x-argos-verdict')).toBe('block');
    await expect(res.json()).resolves.toMatchObject({ error: 'blocked' });
  });

  it('blocks a blocklisted IP before the handler runs', async () => {
    const { client, calls } = makeStubClient({ blockedIp: '198.51.100.4' });
    const downstream = vi.fn(okHandler);
    const handler = createSupabaseMiddleware(client, { mode: 'sync' })(downstream);

    const res = await handler(request('/', { headers: { 'x-forwarded-for': '198.51.100.4' } }));
    expect(res.status).toBe(403);
    expect(downstream).not.toHaveBeenCalled();
    expect(calls.ingest).toHaveLength(0);
  });

  it('skips excluded paths entirely', async () => {
    const { client, calls } = makeStubClient();
    const handler = createSupabaseMiddleware(client, { mode: 'sync' })(okHandler);

    const res = await handler(request('/health'));
    expect(res.status).toBe(200);
    expect(calls.isBlocked).toHaveLength(0);
    expect(calls.ingest).toHaveLength(0);
  });

  it('queues in async mode without awaiting the network', async () => {
    const { client, calls } = makeStubClient({ verdict: 'BLOCK' });
    const handler = createSupabaseMiddleware(client, { mode: 'async' })(okHandler);

    const res = await handler(request());
    expect(calls.queueEvent).toHaveLength(1);
    expect(calls.ingest).toHaveLength(0);
    expect(res.headers.get('x-argos-reason')).toBe('async_pending');
  });

  it('clones the body so the downstream handler can still read it', async () => {
    const { client, calls } = makeStubClient();
    const downstream = (req: Request) => req.text().then((text) => new Response(text));
    const handler = createSupabaseMiddleware(client, { mode: 'sync', includeBody: true })(downstream);

    const res = await handler(request('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"text":"hello"}',
    }));

    await expect(res.text()).resolves.toBe('{"text":"hello"}');
    expect((calls.ingest[0].data as Record<string, unknown>).body).toBe('{"text":"hello"}');
  });

  it('fails open when ingest throws', async () => {
    const { client } = makeStubClient({ ingestError: new Error('offline') });
    const handler = createSupabaseMiddleware(client, { mode: 'sync' })(okHandler);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await handler(request());
    spy.mockRestore();
    expect(res.status).toBe(200);
  });
});
