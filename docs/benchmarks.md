# Benchmarks

All numbers are **measured**, not estimated. Reproduce with:

```bash
npm ci && npm run build && npm run bench
```

Raw harness: [`bench/run.ts`](../bench/run.ts). It uses in-memory ports (no
network, no timers), warms up each case, takes 5 samples, and reports the
median.

## Machine

| | |
| --- | --- |
| CPU | AMD Ryzen 7 7435HS (16 threads) |
| OS | Linux 7.3.6-zen1-1-zen |
| Runtime | Node v26.13.1 |
| Build | `tsup` ESM, `--dts` |
| Date | 2026-12-03 |

## Results

| Benchmark | Iterations | µs/op | ops/sec |
| --- | ---: | ---: | ---: |
| `BlocklistCache.get()` cache hit | 2,000,000 | 0.0636 | 15,700,000 |
| `CheckAccess.isIpBlocked()` cached decision | 200,000 | 0.0667 | 15,000,000 |
| `ArgosClient.ingest()` end-to-end, in-memory transport | 50,000 | 2.1345 | 468,000 |
| `normalizeMetadata()` + `validateMetadata()` | 500,000 | 0.2622 | 3,810,000 |
| `OpenApiValidator.validate()` · 51 paths | 200,000 | 1.797 | 556,000 |
| Express middleware · sync allow path | 100,000 | 1.4626 | 684,000 |
| Express middleware · async allow path | 100,000 | 1.3772 | 726,000 |
| Express middleware · sync, blocklist check off | 100,000 | 1.4114 | 709,000 |

## How to read this

- **Cache hit** is the `Map` lookup plus TTL check — the claim is
  sub-millisecond, and the measured cost is ~0.06 µs (three orders of magnitude
  below 1 ms). The TTL expiry path is covered by
  `test/domain/resilience.test.ts`.
- **Cached access decision** includes the `async` function and promise
  resolution, because that is how middleware consumes it. It is still ~0.07 µs.
- **End-to-end ingest** includes metadata normalisation, validation, v2 payload
  normalisation, the response interpreter and `Event` construction. It excludes
  real network latency and spec validation (spec source returns `null`, i.e.
  the validator is inactive).
- **Middleware overhead** includes request extraction, blocklist cache check,
  payload construction, the client call and header writing with a stub client
  and a fake `req`/`res`. Real Express/Fastify add their own per-request cost;
  the integration suite verifies functional behaviour, not throughput.

## Caveats

- These are micro-benchmarks on an idle developer machine. They bound **SDK
  overhead**, not gateway RTT, TLS, or ML scoring.
- Network latency dominates every real deployment: one ingest round trip is
  typically 1–50 ms, 500–20,000× the SDK overhead measured here.
- Numbers move with Node version and CPU. Re-run `npm run bench` before making a
  performance claim; do not copy these figures to a different host.
