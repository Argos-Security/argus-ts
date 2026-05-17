# 🛡️ Argos Security SDK for TypeScript

<p align="center">
  <a href="https://www.npmjs.com/package/argos-sdk">
    <img src="https://img.shields.io/npm/v/argos-sdk.svg" alt="npm Version">
  </a>
  <a href="https://www.npmjs.com/package/argos-sdk">
    <img src="https://img.shields.io/npm/dm/argos-sdk.svg" alt="npm Downloads">
  </a>
  <a href="https://opensource.org/licenses/MIT">
    <img src="https://img.shields.io/npm/l/argos-sdk.svg" alt="License: MIT">
  </a>
</p>

**Argos** is a production-grade TypeScript/JavaScript SDK for real-time threat detection and fraud prevention. It monitors every request, scores risk using advanced ML models, and enables you to block malicious traffic automatically.

---

## ✨ Key Features

- **🚀 High Leverage**: Zero-config initialization with auto-environment detection from your API key.
- **⚡ Background Processing**: High-performance event batching and flushing to minimize impact on request latency.
- **🛡️ Multi-Framework Support**: First-class middleware for **Express, Fastify, Koa, Next.js**, and **Supabase Edge Functions**.
- **🔄 Resilience Built-in**: Circuit breakers, exponential backoff, and robust error handling.
- **🧩 Deep Locality**: Local blocklist caching ensures sub-millisecond response times for known threats.

---

## 📦 Installation

```bash
# Install the core SDK
npm install argos-sdk

# Optional: Framework-specific types/peer dependencies
npm install express # or fastify, koa, next
# Supabase Edge Functions run on Deno — no install needed
```

---

## 🚀 Quick Start

### 1. Basic Client Setup
The SDK auto-detects your `environmentId` from the API key.

```typescript
import { ArgosClient } from 'argos-sdk';

const client = new ArgosClient({
  apiKey: process.env.ARGOS_API_KEY!,
});
```

### 2. Using Middleware (Recommended)
Drop Argos into your application for instant protection.

#### Express Example
```typescript
import express from 'express';
import { ArgosClient, createExpressMiddleware } from 'argos-sdk';

const app = express();
const client = new ArgosClient({ apiKey: 'your-api-key' });

app.use(createExpressMiddleware(client, {
  mode: 'sync',          // 'sync' blocks malicious requests, 'async' monitors
  checkBlocklist: true,  // Check local cache BEFORE processing
}));

app.get('/', (req, res) => res.json({ message: 'Secure!' }));
app.listen(3000);
```

#### Supabase Edge Functions Example
```typescript
// supabase/functions/hello/index.ts
import { ArgosClient, createSupabaseMiddleware } from 'argos-sdk/middleware/supabase';

const argos = new ArgosClient({ apiKey: Deno.env.get('ARGOS_API_KEY')! });

Deno.serve(createSupabaseMiddleware(argos, { mode: 'sync' })(async (req) => {
  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'content-type': 'application/json' },
  });
}));
```

---

## ⚙️ Configuration Options

| Option | Default | Description |
|--------|---------|-------------|
| `apiKey` | Required | Your Argos API key |
| `baseURL` | `https://api.argossecops.com` | API endpoint |
| `timeout` | `30000` | Request timeout in ms |
| `maxRetries` | `3` | Maximum retry attempts |
| `autoBlockOnBlock` | `false` | Auto-block IP when ML returns BLOCK verdict |
| `autoBlockTTL` | `3600000` | Duration (ms) for auto-blocked IPs |
| `environmentId` | Auto-detected | Your environment ID |

---

## 🧩 Framework Support

| Framework | Middleware Function |
|-----------|---------------------|
| **Express** | `createExpressMiddleware(client, config)` |
| **Fastify** | `createFastifyMiddleware(client, config)` |
| **Koa** | `createKoaMiddleware(client, config)` |
| **Next.js** | `createNextMiddleware(client, config)` |
| **Supabase Edge Functions** | `createSupabaseMiddleware(client, config)` |

---

## 🎮 Demo: Todo app

A working Express-based demo lives in [`todo/`](todo/) — protected by Argos middleware in **sync mode**.

```bash
cd todo
npm install
ARGOS_API_KEY=your_key npm run dev
```

Then open [http://localhost:3001](http://localhost:3001) and try:

| Input | Expected |
|---|---|
| `Buy milk` | ✅ Saved |
| `<script>alert('xss')</script>` | 🚫 Blocked with `403` and `X-Argos-Verdict: block` |
| `'; DROP TABLE users; --` | 🚫 Blocked |

### Argos admin endpoints (dev only)

```bash
# OpenAPI spec validator status
curl http://localhost:3001/api/argos/spec-status

# Manually run a spec validation
curl -X POST http://localhost:3001/api/argos/validate \
  -H "content-type: application/json" \
  -d '{"method":"POST","path":"/api/todos","body":"{\"text\":\"hi\"}"}'
```

### 🧠 OpenAPI Spec Validation

The SDK fetches your OpenAPI document from `/api/v1/spec` on startup and
caches it for 1 hour. Every outbound `ingest()` call is validated locally
against the spec; the result is attached to the event's metadata under
`sdk_validation`.

Violation taxonomy (matches all other Argos SDKs):

| `type` | Severity | When |
|---|---|---|
| `UNKNOWN_ROUTE` | 80 | No path in the spec matches `method + path` |
| `MISSING_PARAM` | 60 | Required parameter missing |
| `INVALID_BODY` | 50 | Body fails JSON schema |
| `TYPE_MISMATCH` | 30 | Path/query param type check fails |

Validation **never blocks** ingestion — any error during fetch/parse/validate
is logged and the event is sent unmodified.

---

## 🤝 Contributing

We welcome contributions! Please see our [CONTRIBUTORS.md](./CONTRIBUTORS.md) for our coding philosophy and standards.

To run the test suite:
```bash
npm install
npm test
npm run lint
```

---

## 📄 License

MIT License - see [LICENSE](LICENSE) for details.

*Copyright © 2026 Argos Security. All rights reserved.*
