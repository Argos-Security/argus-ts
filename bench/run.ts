/**
 * Micro-benchmarks for the documented performance claims.
 *
 *   npm run build && npm run bench
 *
 * Numbers are machine-dependent; docs/benchmarks.md records the run that
 * shipped with this revision. Every benchmark uses in-memory ports — no
 * network, no timers — so the measured cost is SDK overhead only.
 */

import { performance } from 'node:perf_hooks';
import { ArgosClient } from '../src/composition/argos-client';
import { BlocklistCache } from '../src/domain/caching/blocklist-cache';
import { normalizeMetadata } from '../src/domain/events/event-normalizer';
import { validateMetadata } from '../src/domain/validation/metadata-validator';
import { OpenApiSpec } from '../src/domain/validation/openapi-spec';
import { OpenApiValidator } from '../src/domain/validation/openapi-validator';
import { mergeDefaults } from '../src/domain/configuration';
import { CheckAccessUseCase } from '../src/application/use-cases/check-access';
import { CircuitBreaker } from '../src/domain/resilience/circuit-breaker';
import { Event } from '../src/domain/models/event';
import { createExpressMiddleware } from '../src/middleware/express';
import { NullDiagnostics } from '../src/ports/outbound/diagnostics';
import type { ArgosTransport, TransportRequest, TransportResponse } from '../src/ports/outbound/transport';
import type { Clock } from '../src/ports/outbound/clock';
import type { ArgosClient as ArgosClientType } from '../src/composition/argos-client';
import type { NextFunction, Request, Response } from 'express';

const ENV = 'f5256970-7c07-78c5-3a85-203022e59a95';

class BenchClock implements Clock {
  now(): number { return 1_700_000_000_000; }
}

class InMemoryTransport implements ArgosTransport {
  constructor(private readonly handler: (req: TransportRequest) => TransportResponse) {}
  async send(req: TransportRequest): Promise<TransportResponse> {
    return this.handler(req);
  }
}

interface Result {
  name: string;
  iterations: number;
  msPerRun: number[];
  usPerOp: number;
  opsPerSec: number;
}

function stats(name: string, iterations: number, samples: number[]): Result {
  const sorted = [...samples].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const usPerOp = (median * 1000) / iterations;
  return {
    name,
    iterations,
    msPerRun: samples.map((s) => Number(s.toFixed(3))),
    usPerOp: Number(usPerOp.toFixed(4)),
    opsPerSec: Math.round(1_000_000 / usPerOp),
  };
}

async function run(name: string, iterations: number, fn: (i: number) => unknown, samples = 5): Promise<Result> {
  // Warm-up: let JIT settle before measuring.
  for (let i = 0; i < Math.min(iterations, 5_000); i++) await fn(i);

  const times: number[] = [];
  for (let s = 0; s < samples; s++) {
    const start = performance.now();
    for (let i = 0; i < iterations; i++) await fn(i);
    times.push(performance.now() - start);
  }
  return stats(name, iterations, times);
}

function fakeExpress() {
  const config = mergeDefaults({ apiKey: 'bench', environmentId: ENV });
  const client = {
    getConfig: () => config,
    getEnvironmentId: () => ENV,
    async isBlocked() { return { blocked: false, reason: '' }; },
    async ingest() { return new Event({ event_id: 'e', signal: 'ALLOW' }); },
    queueEvent() {},
  } as unknown as ArgosClientType;

  const req = {
    method: 'GET', path: '/api/todos', url: '/api/todos', ip: '203.0.113.9',
    headers: { 'user-agent': 'bench', accept: 'application/json' },
    query: {}, body: undefined, xhr: false,
    socket: { remoteAddress: '203.0.113.9' },
    get() { return undefined; },
  } as unknown as Request;

  const res = {
    headers: {} as Record<string, string>,
    status() { return res; },
    json() { return res; },
    setHeader(key: string, value: string) { res.headers[key] = value; },
  } as unknown as Response & { headers: Record<string, string> };

  return { client, req, res };
}

function bigSpec() {
  const paths: Record<string, unknown> = {};
  for (let i = 0; i < 50; i++) {
    paths[`/api/resource${i}/{id}`] = {
      get: {
        parameters: [{ in: 'query', name: 'cursor', required: true }],
        responses: {},
      },
      post: {
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: { name: { type: 'string' }, count: { type: 'integer' } },
              },
            },
          },
        },
      },
    };
  }
  paths['/api/todos'] = {
    post: {
      requestBody: {
        content: { 'application/json': { schema: { type: 'object', required: ['text'] } } },
      },
    },
  };
  return OpenApiSpec.parse(JSON.stringify({ paths }))!;
}

async function main() {
  const results: Result[] = [];

  const cache = new BlocklistCache(60_000, new BenchClock());
  cache.set('ip:203.0.113.9', false, null);
  results.push(await run('BlocklistCache.get() cache hit', 2_000_000, () => cache.get('ip:203.0.113.9')));

  const accessTransport = new InMemoryTransport(() => ({
    status: 200, body: '{"blocked":false,"reason":""}',
  }));
  const accessCache = new BlocklistCache(60_000, new BenchClock());
  accessCache.set('ip:203.0.113.9', false, null);
  const access = new CheckAccessUseCase(
    accessTransport, accessCache,
    new CircuitBreaker({ threshold: 5, timeout: 60_000 }, new BenchClock()),
  );
  results.push(await run('CheckAccess.isIpBlocked() cached decision', 200_000, () => access.isIpBlocked('203.0.113.9')));

  const transport = new InMemoryTransport(() => ({
    status: 200,
    body: '{"event_id":"e","verdict":"ALLOW","anomaly_score":0.01}',
  }));
  const client = new ArgosClient(
    { apiKey: 'bench', environmentId: ENV, queueSize: 0 },
    { transport, specSource: { fetch: async () => null }, clock: new BenchClock(), diagnostics: new NullDiagnostics() },
  );
  results.push(await run('ArgosClient.ingest() end-to-end (in-memory transport)', 50_000, (i) =>
    client.ingest({ event_type: 'login', user_id: `u${i}` }, { client_ip: '203.0.113.9' })));

  results.push(await run('normalizeMetadata() + validateMetadata()', 500_000, () => {
    const meta = normalizeMetadata({ actor: { ip: '203.0.113.9', user_id: 'u1', ua: 'ua' } }, undefined, ENV);
    return validateMetadata(meta);
  }));

  const spec = bigSpec();
  results.push(await run('OpenApiValidator.validate() · 51 paths', 200_000, () =>
    OpenApiValidator.validate(spec, 'POST', '/api/todos', {}, {}, '{"text":"hi"}')));

  const { client: mwClient, req, res } = fakeExpress();
  const next = (() => {}) as unknown as NextFunction;
  const mw = createExpressMiddleware(mwClient, { mode: 'sync', checkBlocklist: true });
  results.push(await run('Express middleware · sync allow path', 100_000, () => mw(req, res, next)));

  const asyncMw = createExpressMiddleware(mwClient, { mode: 'async', checkBlocklist: true });
  results.push(await run('Express middleware · async allow path', 100_000, () => asyncMw(req, res, next)));

  const activeMw = createExpressMiddleware(mwClient, { mode: 'sync', checkBlocklist: false });
  results.push(await run('Express middleware · sync, blocklist check off', 100_000, () => activeMw(req, res, next)));

  console.log(`\nArgos TypeScript SDK benchmarks — Node ${process.version}\n`);
  console.log('| Benchmark | Iterations | µs/op | ops/sec |');
  console.log('| --- | ---: | ---: | ---: |');
  for (const r of results) {
    console.log(`| ${r.name} | ${r.iterations.toLocaleString('en-US')} | ${r.usPerOp} | ${r.opsPerSec.toLocaleString('en-US')} |`);
  }
  console.log('\nRaw samples (ms per run):');
  for (const r of results) {
    console.log(`- ${r.name}: ${r.msPerRun.join(', ')}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
