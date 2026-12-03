import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { createExpressMiddleware } from '../../src/middleware/express';
import { makeStubClient } from '../helpers/stub-client';

interface FakeRes {
  statusCode: number;
  headers: Record<string, string>;
  payload: unknown;
  status: (code: number) => FakeRes;
  json: (body: unknown) => FakeRes;
  setHeader: (key: string, value: string) => void;
}

function makeRes(): FakeRes & Response {
  const res = {} as FakeRes;
  res.statusCode = 200;
  res.headers = {};
  res.payload = undefined;
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.payload = body; return res; };
  res.setHeader = (key, value) => { res.headers[key.toLowerCase()] = value; };
  return res as unknown as FakeRes & Response;
}

function makeReq(overrides: Partial<Record<string, unknown>> = {}) {
  const headers = (overrides.headers as Record<string, string>) ?? { 'user-agent': 'vitest' };
  const req = {
    method: 'GET',
    path: '/',
    url: '/',
    ip: '203.0.113.10',
    headers,
    query: {},
    body: undefined as unknown,
    xhr: false,
    socket: { remoteAddress: '203.0.113.10' },
    get(name: string) { return headers[name.toLowerCase()]; },
    ...overrides,
  };
  return req as unknown as Request;
}

describe('createExpressMiddleware', () => {
  it('ingests in sync mode and adds allow verdict headers', async () => {
    const { client, calls } = makeStubClient();
    const mw = createExpressMiddleware(client, { mode: 'sync' });
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn() as unknown as NextFunction;

    await mw(req, res, next as never);

    expect(calls.ingest).toHaveLength(1);
    expect(calls.ingest[0]).toMatchObject({
      event: { type: 'http_request', method: 'GET', path: '/' },
      actor: { ip: '203.0.113.10', user_id: 'anonymous' },
    });
    expect(calls.ingestMetadata[0]).toMatchObject({
      source: 'middleware-express-sync', client_ip: '203.0.113.10',
    });
    expect(next).toHaveBeenCalledOnce();

    res.json({ ok: true });
    expect(res.headers['x-argos-verdict']).toBe('allow');
    expect(res.headers['x-argos-reason']).toBe('ingest_response');
  });

  it('blocks in sync mode with 403 + verdict headers and without calling next', async () => {
    const { client } = makeStubClient({ verdict: 'BLOCK', anomalyScore: 0.98 });
    const mw = createExpressMiddleware(client, { mode: 'sync' });
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn() as unknown as NextFunction;

    await mw(req, res, next as never);

    expect(res.statusCode).toBe(403);
    expect(res.headers['x-argos-verdict']).toBe('block');
    expect(res.headers['x-argos-reason']).toBe('anomaly_score=0.98');
    expect(res.payload).toMatchObject({ error: 'blocked' });
    expect(next).not.toHaveBeenCalled();
  });

  it('short-circuits blocked IPs before ingest', async () => {
    const { client, calls } = makeStubClient({ blockedIp: '203.0.113.10' });
    const mw = createExpressMiddleware(client, { mode: 'sync' });
    const req = makeReq();
    const res = makeRes();

    await mw(req, res, vi.fn() as never);

    expect(calls.isBlocked).toEqual(['203.0.113.10']);
    expect(calls.ingest).toHaveLength(0);
    expect(res.statusCode).toBe(403);
    expect(res.headers['x-argos-reason']).toBe('ip_blocked:test-block');
  });

  it('skips blocklist checks when disabled', async () => {
    const { client, calls } = makeStubClient({ blockedIp: '203.0.113.10' });
    const mw = createExpressMiddleware(client, { mode: 'sync', checkBlocklist: false });
    const req = makeReq();
    const res = makeRes();

    await mw(req, res, vi.fn() as never);
    expect(calls.isBlocked).toHaveLength(0);
    expect(calls.ingest).toHaveLength(1);
  });

  it('bypasses excluded paths entirely', async () => {
    const { client, calls } = makeStubClient();
    const mw = createExpressMiddleware(client, { mode: 'sync' });
    const req = makeReq({ path: '/health' });
    const next = vi.fn() as unknown as NextFunction;

    await mw(req, makeRes(), next as never);
    expect(next).toHaveBeenCalledOnce();
    expect(calls.ingest).toHaveLength(0);
    expect(calls.isBlocked).toHaveLength(0);
  });

  it('queues events instead of calling the network in async mode', async () => {
    const { client, calls } = makeStubClient({ verdict: 'BLOCK' });
    const mw = createExpressMiddleware(client, { mode: 'async' });
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn() as unknown as NextFunction;

    await mw(req, res, next as never);

    expect(calls.queueEvent).toHaveLength(1);
    expect(calls.ingest).toHaveLength(0);
    expect(next).toHaveBeenCalledOnce();
    res.json({});
    expect(res.headers['x-argos-verdict']).toBe('allow');
    expect(res.headers['x-argos-reason']).toBe('async_pending');
  });

  it('omits headers/body when disabled and reads identity from X-User-ID', async () => {
    const { client, calls } = makeStubClient();
    const mw = createExpressMiddleware(client, {
      mode: 'sync', includeHeaders: false, includeBody: false, identityHeader: 'X-User-ID',
    });
    const req = makeReq({
      method: 'POST',
      path: '/api/todos',
      body: { text: 'secret' },
      headers: { 'user-agent': 'vitest', 'x-user-id': 'user-42', 'content-length': '10' },
    });

    await mw(req, makeRes(), vi.fn() as never);
    const payload = calls.ingest[0] as { actor: Record<string, unknown>; data: Record<string, unknown> };
    expect(payload.actor.user_id).toBe('user-42');
    expect(payload.data.headers).toEqual({});
    expect(payload.data.body).toBe('');
  });

  it('serializes a parsed body and forwards user agent', async () => {
    const { client, calls } = makeStubClient();
    const mw = createExpressMiddleware(client, { mode: 'sync' });
    const req = makeReq({ body: { text: 'hi' }, headers: { 'user-agent': 'ua-test' } });

    await mw(req, makeRes(), vi.fn() as never);
    const payload = calls.ingest[0] as { actor: Record<string, unknown>; data: Record<string, unknown> };
    expect(payload.data.body).toBe('{"text":"hi"}');
    expect(payload.actor.ua).toBe('ua-test');
  });

  it('fails open when ingest throws', async () => {
    const { client } = makeStubClient({ ingestError: new Error('offline') });
    const mw = createExpressMiddleware(client, { mode: 'sync' });
    const res = makeRes();
    const next = vi.fn() as unknown as NextFunction;

    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await mw(makeReq(), res, next as never);
    spy.mockRestore();

    expect(next).toHaveBeenCalledOnce();
    expect(res.statusCode).toBe(200);
  });

  it('trusts X-Forwarded-For only from configured proxies', async () => {
    const { client, calls } = makeStubClient({ config: { trustedProxies: ['10.0.0.0/8'] } });
    const mw = createExpressMiddleware(client, { mode: 'sync' });
    const req = makeReq({
      ip: '10.1.2.3',
      headers: { 'user-agent': 'ua', 'x-forwarded-for': '198.51.100.9' },
      socket: { remoteAddress: '10.1.2.3' },
    });

    await mw(req, makeRes(), vi.fn() as never);
    expect(calls.isBlocked).toEqual(['198.51.100.9']);
  });
});
