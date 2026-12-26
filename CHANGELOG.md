# Changelog

All notable changes to `@argossecops/argos-sdk` (TypeScript) are documented here.
This project follows [Semantic Versioning](https://semver.org/).

## [1.2.1] - 2026-12-03

### Changed

- npm metadata no longer points `repository` or `bugs` at the private source
  repository, which returned 404 for every public visitor. The homepage now
  points at the public documentation.
- The package author is now `Mohamed Abdullah Salahi <salahi@argossecops.com>`.
- The README no longer carries the private-repository CI badge, which was
  broken on npm. Naming is consistent: Argos, argossecops and argus-ts.
- CI compatibility matrix now tests Node 18, 20 and 26; typecheck, lint,
  build and the hermetic integration jobs stay on Node 26.

## [1.2.0] - 2026-12-03

### Added

- **Contract normalisation**: flat events (`{ event_type, user_id, … }`) are
  converted into the strict v2 payload required by the ingestion parser
  (`event.type/method/path`, `actor.ip`). Impossible payloads are rejected
  client-side with `ArgosValidationError` naming the missing field.
- OpenAPI validation now covers all four documented violation types:
  `UNKNOWN_ROUTE`, `MISSING_PARAM`, `INVALID_BODY`, `TYPE_MISMATCH`, including
  local `$ref` resolution.
- TypeScript declarations are emitted for every entry point (`tsup --dts`), and
  `scripts/check-dist.mjs` verifies the ESM/CJS/types surface.
- Unit + contract test suite (Vitest), including a strict mock of the real
  ingestion parser.
- Micro-benchmarks for cache hits, client ingest, and middleware overhead.
- Hermetic mock gateway (`scripts/mock-argos.mjs`) and a runnable quick start.
- `docs/architecture.md`, `docs/verification.md`, `docs/benchmarks.md`,
  `docs/limits.md`.
- `tsconfig.json`, ESLint config, `LICENSE`, `CHANGELOG.md`.

### Fixed

- Express and Supabase async middleware now use the background queue instead of
  fire-and-forget `ingest()`, matching the batching claim.
- Fastify `onSend` no longer overwrites a real `BLOCK` verdict header with
  `allow` on blocklist responses.
- `healthCheck()` never throws on network errors (returns `{}`).
- Blocklist access checks now feed the circuit breaker, so outages can open it.
- Constructing a client and calling `initialize()` no longer fires two
  concurrent `/api/v1/me` requests.
- Node `TypeError: fetch failed` (DNS/connection refused) is classified as a
  retryable network error instead of an "unexpected error".
- Next.js middleware returns the real sync verdict reason instead of a hardcoded
  `sync_complete`.
- `package.json` exports: added `./types`, removed the broken `./middleware`
  barrel, fixed repository URL and engine metadata.

### Changed

- Version bumped to `1.2.0`; `src/index.ts` version is generated from a single
  `src/version.ts` constant checked against `package.json`.
- CI runs typecheck, lint, tests, build and artifact checks on Node 18/20/22,
  plus hermetic framework integration tests.
- Release workflow runs on tags only and creates a GitHub Release. The package
  is private and is not published to a registry.

## [1.1.6] - 2026-05-20

- Previous published state (supabase middleware, spec validation, retries,
  circuit breaker, blocklist cache).
