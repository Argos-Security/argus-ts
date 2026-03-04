# Jidar Security SDK

A production-grade TypeScript/JavaScript SDK for integrating Jidar security services.

## Features

- **Security at AI Speed**: Modern threat prevention for high-performance TS/JS apps.
- **Zero Latency**: Blazing fast async ingestion using native fetch and non-blocking queues.
- **Hybrid Security Model**: Switch between async visibility and sync enforcement.
- **Framework First**: Native middleware for Express, Fastify, Koa, and Next.js.
- **Production Grade**: Battle-tested circuit breaker and exponential backoff patterns.

## Installation

```bash
npm install jidar-sdk
# or
yarn add jidar-sdk
# or
pnpm add jidar-sdk
```

## Quick Start

### Manual Integration

```typescript
import { createClient } from 'jidar-sdk';

// Initialize client
const client = createClient({
  apiKey: 'jidar_env_your_api_key',
  baseURL: 'http://localhost:7656'  // or your production URL
});

// Ingest an event
const event = await client.ingest({
  event_type: 'login',
  user_id: 'user123',
  ip_address: '192.168.1.1',
  status: 'success'
});

// Get decision
const decision = await client.getDecision(event.ID);

if (decision.verdict === 'block') {
  console.log('Blocked:', decision.reason);
}
```

### Express Middleware

```typescript
import express from 'express';
import { createClient, createExpressMiddleware } from 'jidar-sdk';

const app = express();
const client = createClient({ apiKey: 'jidar_env_...' });

// Add middleware (async mode - non-blocking)
app.use(createExpressMiddleware(client, { mode: 'async' }));

// Or sync mode (waits for decision)
app.use(createExpressMiddleware(client, { mode: 'sync' }));

app.get('/protected', (req, res) => {
  // Access decision from request
  const decision = (req as Request).jidarDecision;
  res.json({ verdict: decision?.verdict });
});
```

### Fastify Plugin

```typescript
import Fastify from 'fastify';
import { createClient, jidarFastify } from 'jidar-sdk';

const fastify = Fastify();
const client = createClient({ apiKey: 'jidar_env_...' });

await fastify.register(jidarFastify, {
  client,
  mode: 'async'
});
```

### Koa Middleware

```typescript
import Koa from 'koa';
import { createClient, createKoaMiddleware } from 'jidar-sdk';

const app = new Koa();
const client = createClient({ apiKey: 'jidar_env_...' });

app.use(createKoaMiddleware({ client, mode: 'async' }));
```

### Next.js Middleware

```typescript
// middleware.ts
import { createClient, createNextMiddleware } from 'jidar-sdk';

const client = createClient({ apiKey: process.env.JIDAR_API_KEY! });

export default createNextMiddleware({
  client,
  mode: 'async'
});
```

## Configuration

```typescript
const client = createClient({
  apiKey: 'jidar_env_...',
  baseURL: 'http://localhost:7656',
  timeout: 30000,              // Request timeout (ms)
  maxRetries: 3,               // Max retry attempts
  retryStrategy: 'exponential', // 'linear' | 'exponential'
  retryBaseDelay: 500,         // Base delay (ms)
  retryMaxDelay: 30000,        // Max delay cap (ms)
  retryJitter: true,           // Add randomness
  circuitBreakerThreshold: 5,  // Failures before circuit opens
  circuitBreakerTimeout: 60000,// Circuit reset timeout (ms)
  queueSize: 1000,             // Event queue size
});
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `apiKey` | string | (required) | Your Jidar API Key |
| `baseURL` | string | `http://localhost:7656` | Jidar API base URL |
| `timeout` | number | `30000` | Request timeout (ms) |
| `maxRetries` | number | `3` | Maximum retry attempts |
| `retryStrategy` | string | `'exponential'` | `'linear'` or `'exponential'` |
| `retryBaseDelay` | number | `500` | Base delay (ms) |
| `retryMaxDelay` | number | `30000` | Max delay cap (ms) |
| `retryJitter` | boolean | `true` | Add randomness |
| `circuitBreakerThreshold` | number | `5` | Failures before circuit opens |
| `circuitBreakerTimeout` | number | `60000` | Circuit reset timeout (ms) |
| `queueSize` | number | `1000` | Event queue size |

## Middleware Options

```typescript
// Express
createExpressMiddleware(client, {
  mode: 'async',               // 'sync' or 'async'
  includeHeaders: true,        // Include request headers
  includeBody: false,          // Include request body
  excludePaths: ['/health'],  // Paths to skip
  identityHeader: 'X-User-ID', // Header for user ID
});

// Fastify
jidarFastify(client, {
  mode: 'async',
  excludePaths: ['/health'],
});

// Koa
createKoaMiddleware({
  client,
  mode: 'async',
  excludePaths: ['/health'],
});

// Next.js
createNextMiddleware({
  client,
  mode: 'async',
  excludePaths: ['/_next', '/static'],
});
```

## Error Handling

```typescript
import {
  JidarError,
  JidarAuthenticationError,
  JidarRateLimitError,
  JidarCircuitOpenError,
  isBlocked,
  isAllowed
} from 'jidar-sdk';

try {
  const event = await client.ingest({...});
  const decision = await client.getDecision(event.ID);
  
  if (isBlocked(decision)) {
    // Handle blocked request
  }
} catch (error) {
  if (error instanceof JidarAuthenticationError) {
    console.error('Invalid API key');
  } else if (error instanceof JidarRateLimitError) {
    console.error('Rate limited, retry after', error.retryAfter);
  } else if (error instanceof JidarCircuitOpenError) {
    console.error('Service unavailable');
  }
}
```

## High Throughput

Use the event queue for high-throughput scenarios:

```typescript
// Queue events (non-blocking)
for (const request of incomingRequests) {
  client.queueEvent({
    event_type: 'request',
    path: request.url,
  });
}

// Flush when convenient
const events = await client.flushQueue();
```

## License

MIT
