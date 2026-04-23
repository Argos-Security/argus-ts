# Argos Security SDK

<p align="center">
  <a href="https://www.npmjs.com/package/@argos.dev/sdk">
    <img src="https://img.shields.io/npm/v/@argos.dev/sdk.svg" alt="npm Version">
  </a>
  <a href="https://www.npmjs.com/package/@argos.dev/sdk">
    <img src="https://img.shields.io/npm/dm/@argos.dev/sdk.svg" alt="npm Downloads">
  </a>
  <a href="https://opensource.org/licenses/MIT">
    <img src="https://img.shields.io/npm/l/@argos.dev/sdk.svg" alt="License: MIT">
  </a>
</p>

A production-grade TypeScript/JavaScript SDK for real-time threat detection and fraud prevention. Argos monitors every request, scores risk using ML models, and lets you block threats instantly or asynchronously.

## Features

- **AI-Powered Detection**: ML models analyze requests in real-time and return risk scores
- **Zero Latency Option**: Async mode queues events without blocking your application
- **Sync Enforcement**: Block malicious requests before they reach your business logic
- **Framework Middleware**: Drop-in middleware for Express, Fastify, Koa, and Next.js
- **Circuit Breaker**: Built-in resilience with automatic recovery
- **Retry Logic**: Exponential backoff with jitter for failed requests
- **Blocklist Management**: Programmatic IP and user blocking
- **High Throughput**: Event queuing for peak traffic scenarios

## Installation

```bash
npm install @argos.dev/sdk

# With framework support
npm install @argos.dev/sdk express   # Express
npm install @argos.dev/sdk fastify  # Fastify
npm install @argos.dev/sdk koa      # Koa
npm install @argos.dev/sdk next     # Next.js
```

## Quick Start

```typescript
import { createClient } from '@argos.dev/sdk';

const client = createClient({
  apiKey: 'your-api-key',
});

const event = await client.ingest({
  event_type: 'login',
  user_id: 'user123',
  ip_address: '192.168.1.1',
  status: 'success'
});

if (event.signal === 'BLOCK') {
  console.log('Threat detected! Block this request.');
} else {
  console.log('Request allowed.');
}
```

## Configuration

```typescript
import { createClient, ArgosClient, ArgosOptions } from '@argos.dev/sdk';

const client = createClient({
  apiKey: 'your-api-key',
  timeout: 30000,
  maxRetries: 3,
  retryStrategy: 'exponential',
  retryBaseDelay: 500,
  retryMaxDelay: 30000,
  retryJitter: true,
  circuitBreakerThreshold: 5,
  circuitBreakerTimeout: 60000,
  queueSize: 1000,
  autoBlockOnBlock: false,
  autoBlockTTL: 3600000,
  trustedProxies: ['10.0.0.0/8'],
});
```

### Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `apiKey` | `string` | Required | Your Argos API key |
| `timeout` | `number` | `30000` | Request timeout in ms |
| `maxRetries` | `number` | `3` | Maximum retry attempts |
| `retryStrategy` | `string` | `"exponential"` | Retry strategy: `exponential`, `linear`, or `none` |
| `retryBaseDelay` | `number` | `500` | Base delay in ms |
| `retryMaxDelay` | `number` | `30000` | Maximum delay cap in ms |
| `retryJitter` | `boolean` | `true` | Add random jitter to delays |
| `circuitBreakerThreshold` | `number` | `5` | Failures before opening circuit |
| `circuitBreakerTimeout` | `number` | `60000` | ms before attempting recovery |
| `queueSize` | `number` | `1000` | Maximum queued events |
| `autoBlockOnBlock` | `boolean` | `false` | Auto-block IP on BLOCK verdict |
| `autoBlockTTL` | `number` | `3600000` | TTL for auto-blocked IPs (ms) |
| `trustedProxies` | `string[]` | `[]` | Trusted proxy CIDRs |

## Core API

### Ingesting Events

```typescript
const event = await client.ingest(
  {
    event_type: 'login',
    user_id: 'user123',
    ip_address: '192.168.1.1',
    status: 'success',
  },
  {
    externalID: 'req_123',
    sessionID: 'sess_456',
    environment_id: 'env_789',
  }
);

console.log(event.id);
console.log(event.signal);
console.log(event.anomaly_score);
```

### Batch Ingestion

```typescript
const events = await client.ingestBatch(
  [
    { event_type: 'login', user_id: 'user1' },
    { event_type: 'login', user_id: 'user2' },
    { event_type: 'login', user_id: 'user3' },
  ],
  [
    { externalID: 'req_1', environment_id: 'env_1' },
    { externalID: 'req_2', environment_id: 'env_1' },
    { externalID: 'req_3', environment_id: 'env_1' },
  ]
);
```

### Getting Decisions

```typescript
const decision = await client.getDecision(eventId);

console.log(decision.verdict);
console.log(decision.reason);

if (decision.verdict === 'block') {
  console.log('Request blocked!');
}
```

## Blocklist Management

```typescript
const [blocked, reason] = await client.isBlocked('192.168.1.1');
if (blocked) {
  console.log(`IP blocked: ${reason}`);
}

const [userBlocked, userReason] = await client.isUserBlocked('user123');
if (userBlocked) {
  console.log(`User blocked: ${userReason}`);
}

const status = await client.checkAccess(ip, userId);

const entry = await client.blockIP('192.168.1.1', 'env_123', 'Malicious activity');
await client.unblock(entry.id);
```

## Event Queuing

```typescript
for (const request of requests) {
  client.queueEvent(
    { event_type: 'request', path: request.url },
    { externalID: request.id, environment_id: 'env_123' }
  );
}

const events = await client.flushQueue();
```

## Framework Middleware

### Express

```typescript
import express from 'express';
import { createClient, createExpressMiddleware } from '@argos.dev/sdk';

const app = express();
const client = createClient({ apiKey: 'your-api-key' });

app.use(createExpressMiddleware(client, { mode: 'async' }));

app.get('/protected', (req, res) => {
  res.json({ message: 'Protected by Argos!' });
});
```

### Fastify

```typescript
import Fastify from 'fastify';
import { createClient, createFastifyMiddleware } from '@argos.dev/sdk';

const app = Fastify();
const client = createClient({ apiKey: 'your-api-key' });

await app.register(createFastifyMiddleware, { client, mode: 'async' });
```

### Koa

```typescript
import Koa from 'koa';
import { createClient, createKoaMiddleware } from '@argos.dev/sdk';

const app = new Koa();
const client = createClient({ apiKey: 'your-api-key' });

app.use(createKoaMiddleware({ client, mode: 'async' }));
```

### Next.js

```typescript
// middleware.ts
import { createClient, createNextMiddleware } from '@argos.dev/sdk';

const client = createClient({ apiKey: process.env.ARGOS_API_KEY! });

export default createNextMiddleware({ client, mode: 'async' });
```

### Middleware Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `mode` | `string` | `"async"` | `"sync"` waits for decision, `"async"` queues |
| `includeHeaders` | `boolean` | `true` | Include request headers |
| `includeBody` | `boolean` | `false` | Include request body |
| `excludePaths` | `string[]` | `["/health", "/metrics"]` | Paths to skip |
| `identityHeader` | `string` | `"X-User-ID"` | Header for user ID |

## Error Handling

```typescript
import {
  ArgosError,
  ArgosAPIError,
  ArgosAuthenticationError,
  ArgosRateLimitError,
  ArgosTimeoutError,
  ArgosCircuitOpenError,
} from '@argos.dev/sdk';

try {
  const event = await client.ingest({...});
} catch (e) {
  if (e instanceof ArgosAuthenticationError) {
    console.log('Invalid API key');
  } else if (e instanceof ArgosRateLimitError) {
    console.log(`Rate limited. Retry after ${e.retryAfter}s`);
  } else if (e instanceof ArgosCircuitOpenError) {
    console.log('Argos unavailable (circuit open)');
  }
}
```

### Error Types

| Error | Description |
|-------|-------------|
| `ArgosError` | Base exception for all Argos errors |
| `ArgosAPIError` | Non-2xx API responses |
| `ArgosAuthenticationError` | Invalid API key (401) |
| `ArgosRateLimitError` | Rate limit exceeded (429), includes `retryAfter` |
| `ArgosTimeoutError` | Request timeout |
| `ArgosCircuitOpenError` | Circuit breaker is open |
| `ArgosValidationError` | Invalid request data |

## Advanced Features

### Circuit Breaker

```typescript
const client = createClient({
  apiKey: 'your-api-key',
  circuitBreakerThreshold: 5,
  circuitBreakerTimeout: 60000,
});

try {
  const event = await client.ingest({...});
} catch (e) {
  if (e instanceof ArgosCircuitOpenError) {
    console.log('Argos temporarily unavailable');
  }
}
```

### Auto-Block

```typescript
const client = createClient({
  apiKey: 'your-api-key',
  autoBlockOnBlock: true,
  autoBlockTTL: 3600000,
});

await client.ingest(
  { event_type: 'login', ip_address: '192.168.1.1' },
  { client_ip: '192.168.1.1', env_id: 'env_123' }
);
```

### Trusted Proxies

```typescript
const client = createClient({
  apiKey: 'your-api-key',
  trustedProxies: ['10.0.0.0/8', '172.16.0.0/12'],
});
```

### Proxy Mode

```typescript
const response = await client.proxy({
  url: 'https://api.example.com/data',
  method: 'GET',
  headers: { 'Authorization': 'Bearer token' },
});

if (response.argos.blocked) {
  console.log('Blocked by Argos');
}
```

## Response Headers

When using middleware, responses include Argos headers:

```
X-Argos-Verdict: block
X-Argos-Reason: anomaly_score=0.85
```

## TypeScript / JavaScript

This SDK is written in TypeScript and provides full type definitions out of the box.

## License

MIT License - see [LICENSE](LICENSE) for details.

## Support

- Documentation: https://docs.argos.dev
- Issues: https://github.com/argosdev/argos-ts/issues
- Email: team@tachynoix.net
