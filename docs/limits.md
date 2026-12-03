# Limits

Honest boundaries of this SDK. Each item is either a deliberate trade-off or a
known gap; none of them are hidden behind a passing mock.

## Event contract

- Flat events are normalised with defaults: `type = custom`, `method = POST`,
  `path = /`, `timestamp = now`. If the gateway ever starts validating HTTP
  method/path semantics per event type, those defaults will need caller input.
- **`actor.ip` is mandatory.** A flat event with no `actor.ip`, `ip_address`,
  `ip` or `metadata.client_ip` is rejected with `ArgosValidationError`. This
  mirrors the parser (`event.go` requires it); it is not an SDK limitation we can
  paper over.
- Unmapped flat fields are preserved as JSON inside `data.body`, not as
  top-level v2 fields. A server that expects typed `data.custom.*` fields will
  not see them.
- Batching assumes the gateway answers `{ events: [...] }`; a scalar/associative
  body yields an empty event list rather than an error.

## Middleware

- **Next.js Edge**: there is no reliable peer IP (`request.ip` is `undefined` in
  Edge). `getClientIp` returns `unknown`, so the IP blocklist check is skipped
  and `actor.ip` is the literal string `unknown`. Body inspection is also
  disabled (streaming body).
- **Supabase**: `includeBody` defaults to `false` because reading the body
  consumes the stream; the handler clones the request when enabled. IP comes
  from `X-Forwarded-For` / `X-Real-IP` only.
- Async mode still performs the fail-fast blocklist lookup synchronously (one
  cached lookup, or one network call on a miss). Only the event ingest is
  deferred. If you need zero synchronous I/O, disable `checkBlocklist` and rely
  on the local verdict path.
- Middlewares fail open on any SDK error, by design. A broken Argos deployment
  cannot take the host service down.

## OpenAPI validation

- Advisory only: results go into `metadata.sdk_validation` and never block.
- Request-only. Response schemas are not checked.
- Path-level `parameters` arrays are ignored; operation-level parameters are
  validated. `allOf` / `oneOf` / `anyOf` / `not` are not evaluated.
- Validation errors inside the validator are returned as an `UNKNOWN_ROUTE`
  violation rather than thrown (fail open).
- The spec is fetched once per process and refreshed lazily after
  `specCacheTtl`; after a failed refresh the next attempt is deferred 5 minutes.

## Resilience and caching

- The blocklist cache is per-process and in-memory. There is no cross-process
  invalidation and no negative distributed cache. Restarting loses it.
- `autoBlockTTL` is accepted for backwards compatibility but is not sent to the
  gateway. The local cache uses `blocklistCacheTtl`; server-side expiry is
  authoritative.
- Retries apply to 5xx and network errors only. 4xx (including 429) are returned
  immediately; a 429 surfaces as `ArgosRateLimitError` with `retryAfter`.
- The circuit breaker counts consecutive failures. Success resets it. There is
  no half-open probe limit beyond the timeout reset.
- The event queue is bounded; when full it drops the **oldest** event and logs a
  warning. A process crash loses unflushed events — there is no disk spool.
- `flushInterval` is a timer, not a guarantee: a busy event loop delays it.

## Packaging

- The package is private. It is not published to npm and no release workflow
  publishes it. `npm install @argossecops/argos-sdk` from the public registry is not a
  supported install path.
- `next` is an optional peer; the Next middleware entry is only importable inside
  a Next.js build, not from plain Node.
- Minimum Node version is 18 (global `fetch`, `AbortSignal.timeout`).
