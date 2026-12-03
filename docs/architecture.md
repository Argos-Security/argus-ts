# Architecture

## Shape

The SDK is a hexagonal (ports & adapters) package. Nothing in `domain/` does
I/O; every side effect goes through an injected port. That is what makes the
tests fast and the mocks strict.

```
src/
├── domain/            pure logic — no fetch, no timers, no env
│   ├── configuration/  defaults + merge
│   ├── models/         Event, Decision, Verdict, BlocklistEntry
│   ├── events/         metadata + payload normalisation (v2 contract)
│   ├── validation/     metadata rules, OpenAPI parser + validator
│   ├── resilience/     CircuitBreaker, RetryCalculator
│   └── caching/        TTL blocklist cache
├── ports/
│   ├── inbound/        IArgosClient (what middlewares call)
│   └── outbound/       Transport, SpecSource, Clock, Diagnostics
├── application/
│   ├── use-cases/      ingest, batch, queue, access, blocklist, decision, health
│   └── services/       response interpretation, OpenAPI cache/validation
├── adapters/http/      fetch transport, spec source
├── composition/        ArgosClient facade (wires everything)
└── middleware/         express, fastify, koa, next, supabase
```

`ArgosClient` is the composition root. It merges config, builds one
`CircuitBreaker`, one `BlocklistCache`, one transport and one use-case per
operation, then exposes promises. Middlewares are thin adapters: they extract
request facts, build a v2 payload, call the client, and translate a verdict into
an HTTP response.

## Ingest flow

```
middleware / caller
   │  flat event + metadata
   ▼
normalizeMetadata        env_id, client_ip, externalID, schema_version
   │
   ▼
validateMetadata         UUID / IP / RFC3339 / length rules  ──► ArgosValidationError
   │
   ▼
normalizeEventPayload    flat → v2 (or validate a v2 payload)  ──► ArgosValidationError
   │
   ▼
SpecValidationService    cached OpenAPI check → metadata.sdk_validation (advisory)
   │
   ▼
CircuitBreaker + FetchArgosTransport
   │  POST /api/v1/ingest  { payload, metadata }
   │  X-API-Key, X-Environment-ID
   ▼
ResponseInterpreter      2xx or 403 → JSON; 401/429/5xx → typed errors
   │
   ▼
Event (verdict, anomalyScore, signal)  ──► optional auto-block (cache + API)
```

Key decisions:

- **403 is a verdict, not an error.** The gateway answers `403` for `BLOCK`; the
  interpreter parses it into an `Event`, so callers branch on `verdict`.
- **Fail open by default.** Transport errors, spec failures and middleware errors
  never take the host request down. The only hard failures are local input
  validation and an open circuit (both explicit, typed errors).
- **Batching is opt-in per framework.** `mode: 'async'` enqueues; the queue
  flushes on `flushInterval` or `flushQueue()`. `mode: 'sync'` awaits one ingest
  because blocking requires the verdict.
- **Headers over query strings.** API key and environment travel in
  `X-API-Key` / `X-Environment-ID`; no `Authorization` header is ever set.

## Concurrency and lifetime

- One timer per client when `queueSize > 0` and `flushInterval > 0`.
  `client.close()` is idempotent and clears it.
- The blocklist cache is per-process, TTL-based, with a `Clock` port so tests
  can advance time without sleeping.
- The circuit breaker counts consecutive failures (5xx, network, timeouts, block
  list lookup errors) and auto-resets after `circuitBreakerTimeout`.

## Build outputs

`tsup` emits CJS + ESM + `.d.ts` for the root, `client`, `types`, and each
middleware entry. `scripts/check-dist.mjs` loads every documented subpath in
both module systems and checks the version constant against `package.json`.
Next.js is only loadable inside a Next build, so its runtime load is covered by
the Next middleware test rather than the plain-Node checker.
