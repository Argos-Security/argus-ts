# argos Security SDK

A production-grade TypeScript/JavaScript SDK for integrating argos security services.

## Features

- **Security at AI Speed**: Modern threat prevention for high-performance TS/JS apps.
- **Zero Latency**: Blazing fast async ingestion using native fetch and non-blocking queues.
- **Hybrid Security Model**: Switch between async visibility and sync enforcement.
- **Framework First**: Native middleware for Express, Fastify, Koa, and Next.js.
- **Production Grade**: Battle-tested circuit breaker and exponential backoff patterns.

## Installation

```bash
npm install argus-sdk
# or
yarn add argus-sdk
# or
pnpm add argus-sdk
```

## Quick Start

### Manual Integration

```typescript
import { createClient } from 'argus-sdk';

// Initialize client
const client = createClient({
  apiKey: 'your-api-key',
});

// Ingest an event
const event = await client.ingest({
  event_type: 'login',
  user_id: 'user123',
  ip_address: '192.168.1.1',
  status: 'success'
});

// Get decision
const decision = await client.getDecision(event.id);

if (decision.verdict === 'block') {
  console.log('Blocked:', decision.reason);
}
```

### Express Middleware

```typescript
import express from 'express';
import { createClient, createExpressMiddleware } from 'argus-sdk';

const app = express();
const client = createClient({ apiKey: 'your-api-key' });

app.use(createExpressMiddleware(client, { mode: 'async' }));

app.get('/protected', (req, res) => {
  const decision = (req as Request).argusDecision;
  res.json({ verdict: decision?.verdict });
});
```

### Fastify

```typescript
import Fastify from 'fastify';
import { createClient, argusFastify } from 'argus-sdk';

const client = createClient({ apiKey: 'your-api-key' });
const fastify = Fastify({ logger: true });

await fastify.register(argusFastify, {
  client,
  mode: 'async',
  excludePaths: ['/health']
});
```

### Koa

```typescript
import Koa from 'koa';
import { createClient, createKoaMiddleware } from 'argus-sdk';

const app = new Koa();
const client = createClient({ apiKey: 'your-api-key' });

app.use(createKoaMiddleware({ client, mode: 'async' }));

app.use(ctx => {
  const decision = ctx.argusDecision;
  ctx.body = { verdict: decision?.verdict };
});
```

### Next.js

```typescript
import { createClient, createNextMiddleware } from 'argus-sdk';

export default createNextMiddleware({
  client: createClient({ apiKey: 'your-api-key' }),
  mode: 'async',
  excludePaths: ['/api/health'],
});

// In API route
export const config = {
  api: {
    externalResolver: true,
  },
};
```

## Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `apiKey` | string | (required) | Your argos API Key |
| `timeout` | number | `30000` | Request timeout in ms |
| `maxRetries` | number | `3` | Maximum retry attempts |
| `circuitBreakerThreshold` | number | `5` | Failures before circuit opens |
| `circuitBreakerTimeout` | number | `60000` | Circuit reset timeout in ms |

### Middleware Options

```typescript
// Express
createExpressMiddleware(client, {
  mode: 'async',           // 'sync' or 'async'
  includeHeaders: true,    // Include request headers
  includeBody: false,     // Include request body
  excludePaths: ['/health'],
  identityHeader: 'X-User-ID'
});
```

## Error Handling

```typescript
import { 
  argosError, 
  argosAuthenticationError,
  argosRateLimitError,
  argosTimeoutError,
  argosCircuitOpenError
} from 'argus-sdk';

try {
  const event = await client.ingest({...});
} catch (e) {
  if (e instanceof argosAuthenticationError) {
    console.log('Invalid API key');
  } else if (e instanceof argosRateLimitError) {
    console.log('Rate limited, retry after', e.retryAfter);
  } else if (e instanceof argosCircuitOpenError) {
    console.log('Service unavailable');
  }
}
```

## License

MIT
