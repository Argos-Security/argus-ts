# Argos Security SDK for TypeScript and JavaScript

[![CI](https://github.com/Argos-Security/argus-ts/actions/workflows/ci.yml/badge.svg)](https://github.com/Argos-Security/argus-ts/actions/workflows/ci.yml)

Real-time threat detection and fraud prevention for Node services. The SDK
sends HTTP request events to the Argos gateway, returns the ML verdict, and can
block traffic locally from a TTL blocklist cache. Framework middleware is
provided for Express, Fastify, Koa, Next.js and Supabase Edge Functions.

> **Published package.** Install it with `npm install @argossecops/argos-sdk`.
> Documentation lives at [argossecops.com/docs](https://www.argossecops.com/docs).
> The published tarball contains the built `dist`, the changelog, and these
> documents.

[![npm](https://img.shields.io/npm/v/@argossecops/argos-sdk.svg)](https://www.npmjs.com/package/@argossecops/argos-sdk)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

## Install

```bash
npm install @argossecops/argos-sdk
```

Requires Node **18+**. Framework packages are optional peer dependencies.

### Working on the SDK

```bash
npm ci                 # installs dependencies
npm run build          # CJS + ESM + .d.ts
npm test               # unit + contract tests
```

Consume a local checkout from another package with a path dependency:

```json
{ "dependencies": { "@argossecops/argos-sdk": "file:../argus-ts" } }
```

## Quick start

Runs against the bundled mock gateway (`scripts/mock-argos.mjs`), so it is
reproducible without credentials:

```bash
node scripts/mock-argos.mjs 19000 &
node examples/quickstart.mjs
```

```ts
import { ArgosClient } from '@argossecops/argos-sdk';

const client = new ArgosClient({
  apiKey: process.env.ARGOS_API_KEY!,
  baseURL: 'https://api.argossecops.com', // or your local/mock gateway
  autoBlockOnBlock: true,
});

await client.initialize(); // resolves environmentId from GET /api/v1/me

const event = await client.ingest(
  { event_type: 'login', user_id: 'user_123', status: 'success' },
  { client_ip: '203.0.113.10' },   // required for flat events
);
console.log(event.verdict);
```

Real output of `node examples/quickstart.mjs` on this revision:

```text
[Argos-SDK] Auto-detected environmentId: f5256970-7c07-78c5-3a85-203022e59a95
[Argos-SDK] OpenAPI spec loaded (2 paths)
environmentId: f5256970-7c07-78c5-3a85-203022e59a95
benign verdict: ALLOW anomaly: 0.01
malicious verdict: BLOCK anomaly: 0.99
isBlocked(198.51.100.77): true Auto-blocked: BLOCK verdict
health: { status: 'ok' }
```

### Express

```ts
import express from 'express';
import { ArgosClient, createExpressMiddleware } from '@argossecops/argos-sdk';

const app = express();
app.use(express.json());

const client = new ArgosClient({ apiKey: process.env.ARGOS_API_KEY! });
app.use(createExpressMiddleware(client, {
  mode: 'sync',         // 'sync' blocks; 'async' only reports
  checkBlocklist: true, // cached IP lookup before ingest
}));

app.post('/api/todos', (req, res) => res.json({ ok: true }));
app.listen(3000);
```

## Event contract

The gateway parses a strict v2 event:

```json
{
  "payload": {
    "schema_version": 2,
    "event":   { "type": "http_request", "method": "GET", "path": "/api/todos", "timestamp": "2026-01-01T00:00:00.000Z" },
    "actor":   { "ip": "203.0.113.10", "user_id": "user_123", "ua": "curl/8" },
    "data":    { "query": {}, "headers": {}, "body": "", "body_encoding": "json" }
  },
  "metadata": { "env_id": "<uuid>", "externalID": "user_123", "schema_version": "2" }
}
```

`POST /api/v1/ingest` with `X-API-Key` and `X-Environment-ID` (never
`Authorization`). `403` + `verdict: "BLOCK"` is a normal block, not an error.

**Flat events are normalised in-process.** `{ event_type, user_id, … }` becomes
the v2 shape with these defaults:

| Field | Source / default |
| --- | --- |
| `event.type` | `event_type` / `type` / `name` → `custom` |
| `event.method` | `method` → `POST` |
| `event.path` | `path` → `/` |
| `event.timestamp` | `timestamp` → now (ISO 8601) |
| `actor.ip` | `actor.ip` / `ip_address` / `ip` / `metadata.client_ip` — **required** |
| `actor.user_id` | `user_id` / `actor.user_id` / `metadata.externalID` → `anonymous` |
| `actor.ua` | `user_agent` / `ua` / `actor.ua` → `""` |
| `data.body` | `data.body` / `body`, otherwise JSON of unmapped flat fields |
| `data.query` / `data.headers` | when they are objects |

A caller that sends neither an IP nor v2 fields gets an `ArgosValidationError`
naming the missing field (`actor.ip`, `event.method`, …) **before** any request
is sent. This matches the real parser, which rejects the same input with 400.

## Capability table

Every row is proven by a test in this repository.

| Capability | Implementation | Proof |
| --- | --- | --- |
| Zero-config env auto-detection (`GET /api/v1/me`) | `src/composition/argos-client.ts`, `src/application/use-cases/detect-environment.ts` | `test/composition/client.test.ts`, `test/application/use-cases.test.ts` |
| `POST /api/v1/ingest` envelope + headers, no `Authorization` | `src/adapters/http/fetch-transport.ts`, `src/application/use-cases/ingest-event.ts` | `test/contract/ingest-contract.test.ts` |
| Flat event → v2 normalisation / client-side rejection | `src/domain/events/event-normalizer.ts` | `test/domain/event-normalizer.test.ts`, `test/contract/ingest-contract.test.ts` |
| `403 BLOCK` surfaced as a block | `src/application/services/response-interpreter.ts` | `test/contract/ingest-contract.test.ts` |
| Auto-block on BLOCK verdict | `ingest-event.ts`, `ingest-batch.ts` | `test/contract/ingest-contract.test.ts`, `test/application/use-cases.test.ts` |
| Background batching + flush timer | `event-queue.ts` | `test/application/use-cases.test.ts`, `test/composition/client.test.ts` |
| Express middleware (sync block, async queue, excludes, trusted proxies) | `src/middleware/express.ts` | `test/middleware/express.test.ts` |
| Fastify plugin (preHandler/onSend, block headers) | `src/middleware/fastify.ts` | `test/middleware/fastify.test.ts` |
| Koa middleware | `src/middleware/koa.ts` | `test/middleware/koa.test.ts` |
| Next.js Edge middleware | `src/middleware/next.ts` | `test/middleware/next.test.ts` |
| Supabase Edge handler (body clone, sync/async) | `src/middleware/supabase.ts` | `test/middleware/supabase.test.ts` |
| Circuit breaker (open, fail-open, auto-reset) | `src/domain/resilience/circuit-breaker.ts` | `test/domain/resilience.test.ts`, `test/adapters/fetch-transport.test.ts` |
| Retry with exponential/linear/none + jitter + cap | `src/domain/resilience/retry.ts`, `fetch-transport.ts` | `test/domain/resilience.test.ts`, `test/adapters/fetch-transport.test.ts` |
| TTL blocklist cache | `src/domain/caching/blocklist-cache.ts` | `test/domain/resilience.test.ts`, `test/application/use-cases.test.ts` |
| Blocklist API (`check`, `blockIP`, `blockUser`, `unblock`, `list`) | `src/application/use-cases/{check-access,block-entity}.ts` | `test/application/use-cases.test.ts`, `test/composition/client.test.ts` |
| Decision + health lookup | `get-decision.ts`, `health-check.ts` | `test/application/use-cases.test.ts` |
| OpenAPI validation (cached 1 h, fail-open, 4 violation types) | `src/application/services/spec-validation-service.ts`, `src/domain/validation/*` | `test/domain/openapi.test.ts`, `test/application/spec-validation-service.test.ts` |
| Metadata validation (UUID/IP/RFC3339/lengths) | `src/domain/validation/metadata-validator.ts` | `test/domain/metadata-validator.test.ts` |
| Trusted-proxy IP extraction (XFF, X-Real-IP) | `src/utils/ip.ts` | `test/utils/ip.test.ts` |
| Error taxonomy (401/429/5xx/timeout/circuit) | `src/domain/errors`, `response-interpreter.ts` | `test/domain/errors.test.ts`, `test/application/response-interpreter.test.ts` |
| Version metadata matches `package.json` | `src/version.ts` | `test/version.test.ts` |

Run everything:

```bash
npm run verify   # typecheck → lint → test → build
node scripts/check-dist.mjs   # ESM/CJS/types surface after build
cat docs/verification.md      # full inventory + measured counts
```

## Configuration

| Option | Default | Description |
| --- | --- | --- |
| `apiKey` | required | Sent as `X-API-Key` |
| `baseURL` | `https://api.argossecops.com` | Gateway base URL |
| `environmentId` | auto | Sent as `X-Environment-ID`; detected via `/api/v1/me` |
| `timeout` | `30000` | Per-request timeout (ms) |
| `maxRetries` | `3` | Retries for 5xx and network errors |
| `retryStrategy` | `exponential` | `none` / `linear` / `exponential` |
| `retryBaseDelay` | `500` | Base backoff (ms) |
| `retryMaxDelay` | `30000` | Backoff cap (ms) |
| `retryJitter` | `true` | 50–100 % jitter |
| `circuitBreakerThreshold` | `5` | Consecutive failures before opening |
| `circuitBreakerTimeout` | `60000` | Open duration before a probe (ms) |
| `queueSize` | `1000` | Async queue bound; oldest is dropped when full |
| `flushInterval` | `5000` | Auto-flush interval (ms); `0` disables the timer |
| `autoBlockOnBlock` | `false` | Block the event IP locally + via API on BLOCK |
| `autoBlockTTL` | `3600000` | Accepted for compatibility; see limits |
| `blocklistCacheTtl` | `60000` | Blocklist decision cache TTL (ms) |
| `specCacheTtl` | `3600000` | OpenAPI document cache TTL (ms) |
| `trustedProxies` | `[]` | CIDRs allowed to supply `X-Forwarded-For` |

## OpenAPI validation

The SDK fetches `/api/v1/spec` on startup, caches it for one hour, and validates
every outbound ingest that carries `event.method` + `event.path`. The result is
attached to `metadata.sdk_validation`. Validation **never blocks ingestion**.

| `type` | Severity | When |
| --- | --- | --- |
| `UNKNOWN_ROUTE` | 80 | No path/method match in the spec |
| `MISSING_PARAM` | 60 | Required query/header parameter missing |
| `INVALID_BODY` | 50 | Body is not JSON, or a required body field is missing |
| `TYPE_MISMATCH` | 30 | Path/query/body value has the wrong type |

## Framework support

| Framework | Import | Signature |
| --- | --- | --- |
| Express | `@argossecops/argos-sdk` | `createExpressMiddleware(client, options?)` |
| Fastify | `@argossecops/argos-sdk` | `createFastifyMiddleware` / `argusFastify` plugin options `{ client, … }` |
| Koa | `@argossecops/argos-sdk` | `createKoaMiddleware({ client, … })` |
| Next.js | `@argossecops/argos-sdk/middleware/next` | `createNextMiddleware({ client, … })` |
| Supabase | `@argossecops/argos-sdk/middleware/supabase` | `createSupabaseMiddleware(client, options?)(handler)` |

## Limits

See [docs/limits.md](docs/limits.md) for the full list. Notable ones:

- Next.js Edge has no reliable peer IP; the blocklist check is skipped there and
  `actor.ip` falls back to `unknown`.
- Supabase body inspection is opt-in (`includeBody: true`) because it consumes
  the request stream.
- OpenAPI validation is advisory, local and request-only; it does not block.
- The queue is per-process and in memory; a crash drops unflushed events.
- `autoBlockTTL` is not transmitted to the gateway — server-side expiry is
  authoritative.

## Documentation

- [docs/architecture.md](docs/architecture.md) — ports, adapters, data flow
- [docs/verification.md](docs/verification.md) — claim → test inventory
- [docs/benchmarks.md](docs/benchmarks.md) — measured overhead
- [docs/limits.md](docs/limits.md) — what the SDK does not do

## Release

Releases are
GitHub Releases created by `.github/workflows/release.yml`, which runs only on
`v*` tags (never on pull requests) and refuses a tag that does not match
`package.json`:

```bash
git tag -a v1.2.0 -m "v1.2.0" && git push origin v1.2.0
```

## License

MIT. See [LICENSE](LICENSE). Copyright (C) 2026 Argos-Security <contact@argossecops.com>.
