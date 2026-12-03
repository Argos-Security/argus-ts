# Verification

Claim → implementation → test. Counts and timings below are from this revision
on the machine described in [benchmarks.md](benchmarks.md).

Run it yourself:

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
node scripts/check-dist.mjs
```

## Suite

| Suite | Files | Tests |
| --- | ---: | ---: |
| Unit (domain, adapters, use cases, composition) | 14 | 155 |
| Framework middleware | 5 | 37 |
| Contract (strict gateway parser) | 1 | 14 |
| **Total** | **20** | **206** |

`npm test` result on this revision: **20 files, 206 tests, 0 failed**.

## Claim inventory

| # | Claim (README / docs) | Implementation | Test(s) that fail if removed |
| --- | --- | --- | --- |
| 1 | Zero-config env auto-detection via `GET /api/v1/me` | `composition/argos-client.ts`, `application/use-cases/detect-environment.ts` | `composition/client.test.ts` › auto-detects…; `application/use-cases.test.ts` › DetectEnvironmentUseCase (3) |
| 2 | `POST /api/v1/ingest` with `{payload, metadata}` | `application/use-cases/ingest-event.ts` | `contract/ingest-contract.test.ts` › turns a flat event…; `application/use-cases.test.ts` › POSTs /api/v1/ingest |
| 3 | Uses `X-API-Key` + `X-Environment-ID`, never `Authorization` | `adapters/http/fetch-transport.ts` | `contract/ingest-contract.test.ts` › headers; `adapters/fetch-transport.test.ts` › sends SDK headers |
| 4 | Flat event → v2 normalisation with defaults | `domain/events/event-normalizer.ts` | `domain/event-normalizer.test.ts` (7 new cases); `contract/ingest-contract.test.ts` (2) |
| 5 | Invalid event rejected client-side with a named field | `domain/events/event-normalizer.ts` | `contract/ingest-contract.test.ts` › rejects a flat event…, › rejects a v2 event… |
| 6 | 403 `BLOCK` surfaces as a block, not an error | `application/services/response-interpreter.ts` | `contract/ingest-contract.test.ts` › surfaces a 403 BLOCK; `response-interpreter.test.ts` › 403 |
| 7 | Strict parser 400 is surfaced as `ArgosAPIError(400)` | `response-interpreter.ts` | `contract/ingest-contract.test.ts` › strict mock returns 400, › maps a strict 400 |
| 8 | Auto-block on BLOCK (cache + API) | `ingest-event.ts`, `ingest-batch.ts` | `contract/ingest-contract.test.ts` › auto-block writes…; `use-cases.test.ts` › auto-blocks… |
| 9 | Blocklist check short-circuits blocked IPs | `middleware/*`, `use-cases/check-access.ts` | `middleware/express|fastify|koa|supabase|next.test.ts`; `use-cases.test.ts` › CheckAccess (6) |
| 10 | Background batching + auto-flush timer | `use-cases/event-queue.ts`, `composition/argos-client.ts` | `use-cases.test.ts` › EventQueue (2); `client.test.ts` › starts/stops timer |
| 11 | Express middleware: sync/async, excludes, headers, body, identity, proxies | `middleware/express.ts` | `middleware/express.test.ts` (10) |
| 12 | Fastify plugin: preHandler/onSend, 403, excludes, fail-open | `middleware/fastify.ts` | `middleware/fastify.test.ts` (7) |
| 13 | Koa middleware | `middleware/koa.ts` | `middleware/koa.test.ts` (7) |
| 14 | Next.js Edge middleware | `middleware/next.ts` | `middleware/next.test.ts` (6) |
| 15 | Supabase Edge handler (body clone, sync/async) | `middleware/supabase.ts` | `middleware/supabase.test.ts` (7) |
| 16 | Circuit breaker opens/resets/fails open | `domain/resilience/circuit-breaker.ts` | `domain/resilience.test.ts` (4); `adapters/fetch-transport.test.ts`; `use-cases.test.ts` › fails open… |
| 17 | Exponential/linear/none retry, cap, jitter | `domain/resilience/retry.ts` | `domain/resilience.test.ts` (6); `fetch-transport.test.ts` › retries 5xx |
| 18 | TTL blocklist cache | `domain/caching/blocklist-cache.ts` | `domain/resilience.test.ts` (3); `use-cases.test.ts` › expires cached… |
| 19 | Blocklist CRUD/check endpoints | `use-cases/block-entity.ts`, `check-access.ts` | `use-cases.test.ts` (5); `client.test.ts` › manages the blocklist |
| 20 | Decision + health endpoints | `get-decision.ts`, `health-check.ts` | `use-cases.test.ts` (3) |
| 21 | OpenAPI cache TTL, fail-open, 5-minute retry backoff | `services/spec-validation-service.ts` | `spec-validation-service.test.ts` (10) |
| 22 | Four violation types + `$ref` | `domain/validation/openapi-validator.ts` | `domain/openapi.test.ts` (16) |
| 23 | Metadata rules (externalID/UUID/IP/RFC3339/length) | `domain/validation/metadata-validator.ts` | `metadata-validator.test.ts` (11) |
| 24 | Trusted-proxy extraction | `utils/ip.ts` | `utils/ip.test.ts` (12); `express.test.ts` › trusts XFF… |
| 25 | 401/429/5xx/timeout typed errors | `domain/errors`, `response-interpreter.ts` | `errors.test.ts` (4); `response-interpreter.test.ts` (7); `fetch-transport.test.ts` (5) |
| 26 | Declarations + ESM/CJS entry points | `package.json`, `tsup`, `scripts/check-dist.mjs` | `check-dist.mjs` in CI; `version.test.ts` |
| 27 | Version matches `package.json` | `src/version.ts` | `version.test.ts` (3) |
| 28 | Low overhead (see benchmarks) | design | `docs/benchmarks.md` + `bench/run.ts` |

## Integration

Five framework apps run against the hermetic mock gateway
(`scripts/mock-argos.mjs`) in CI; each must answer `/`, `/api/todos` and
`POST /api/todos` with 2xx, then block an XSS payload with 403 +
`X-Argos-Verdict: block`:

| App | Smoke | Block |
| --- | --- | --- |
| typescript/express | ✓ 200/200/200 | ✓ 403 block |
| typescript/fastify | ✓ 200/200/200 | ✓ 403 block |
| typescript/koa | ✓ 200/200/200 | ✓ 403 block |
| javascript/express | ✓ 200/200/200 | ✓ 403 block |
| javascript/fastify | ✓ 200/200/200 | ✓ 403 block |

The mock enforces the same required v2 fields as the Go parser and answers 400
on violations, so a regression in normalisation fails integration as well as the
unit contract tests.

## Not covered

- Real gateway credentials / live ML scoring (no secrets are available here).
- Deno runtime execution of the Supabase entry (only TypeScript/unit coverage).
- An actual Next.js server build (handler is unit-tested with `NextRequest`).
- Windows/macOS path and timer behaviour.
