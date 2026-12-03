import { describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import { createFastifyMiddleware } from '../../src/middleware/fastify';
import { makeStubClient } from '../helpers/stub-client';

async function buildApp(overrides: Parameters<typeof makeStubClient>[0] = {}, mwOptions: Record<string, unknown> = {}) {
  const { client, calls } = makeStubClient(overrides);
  const app = Fastify({ logger: false });
  await app.register(createFastifyMiddleware as never, {
    client, mode: 'sync', ...mwOptions,
  } as never);
  app.get('/', async () => ({ ok: true }));
  app.post('/', async () => ({ created: true }));
  return { app, calls };
}

describe('createFastifyMiddleware', () => {
  it('hooks into preHandler and adds allow headers', async () => {
    const { app, calls } = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/', headers: { 'user-agent': 'vitest' } });
    expect(res.statusCode).toBe(200);
    expect(calls.ingest).toHaveLength(1);
    expect(calls.ingest[0]).toMatchObject({ event: { method: 'GET', path: '/' } });
    expect(res.headers['x-argos-verdict']).toBe('allow');
    expect(res.headers['x-argos-reason']).toBe('ingest_response');

    await app.close();
  });

  it('blocks in sync mode with 403', async () => {
    const { app, calls } = await buildApp({ verdict: 'BLOCK', anomalyScore: 0.5 });

    const res = await app.inject({ method: 'POST', url: '/', payload: { text: 'x' } });
    expect(res.statusCode).toBe(403);
    expect(JSON.parse(res.body)).toMatchObject({ error: 'blocked' });
    expect(calls.ingest[0]).toMatchObject({ data: { body: '{"text":"x"}' } });

    await app.close();
  });

  it('short-circuits a blocklisted IP', async () => {
    const { app, calls } = await buildApp({ blockedIp: '127.0.0.1' });

    const res = await app.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(403);
    expect(calls.isBlocked).toContain('127.0.0.1');
    expect(calls.ingest).toHaveLength(0);

    await app.close();
  });

  it('bypasses excluded paths (using request.url)', async () => {
    const { app, calls } = await buildApp({}, {});
    app.get('/health', async () => ({ ok: true }));

    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(calls.ingest).toHaveLength(0);
    await app.close();
  });

  it('queues in async mode and marks headers async_pending', async () => {
    const { app, calls } = await buildApp({ verdict: 'BLOCK' }, { mode: 'async' });

    const res = await app.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(200);
    expect(calls.queueEvent).toHaveLength(1);
    expect(calls.ingest).toHaveLength(0);
    expect(res.headers['x-argos-verdict']).toBe('allow');
    expect(res.headers['x-argos-reason']).toBe('async_pending');

    await app.close();
  });

  it('does not swallow downstream 4xx responses', async () => {
    const { app } = await buildApp();
    app.get('/missing', async (_req, reply) => reply.status(404).send({ error: 'not found' }));

    const res = await app.inject({ method: 'GET', url: '/missing' });
    expect(res.statusCode).toBe(404);
    await app.close();
  });

  it('fails open when ingest throws', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app } = await buildApp({ ingestError: new Error('offline') });

    const res = await app.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(200);
    spy.mockRestore();
    await app.close();
  });
});
