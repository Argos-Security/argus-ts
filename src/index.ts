/**
 * Argos Security SDK
 * 
 * A production-grade TypeScript/JavaScript SDK for Argos security services.
 * 
 * Features:
 * - Production Ready: Circuit breaker, retry with exponential backoff
 * - Framework Middleware: Express, Fastify, Koa, Next.js
 * - Offline Resilience: Local event queue
 * - Full TypeScript support
 * 
 * @example
 * import { createClient } from '@argos.dev/sdk';
 * 
 * const client = createClient({
 *   apiKey: 'argos_env_...',
 *   baseURL: 'https://api.your-argos-deployment.com'
 * });
 * 
 * // Ingest event
 * const event = await client.ingest({
 *   event_type: 'login',
 *   user_id: 'user123',
 *   status: 'success'
 * });
 * 
 * // Get decision
 * const decision = await client.getDecision(event.id);
 * if (decision.verdict === 'block') {
 *   console.log('Blocked:', decision.reason);
 * }
 */

export { ArgosClient, createClient, createClientSync, argosClient } from './argos/client';

export type { 
  ArgosOptions,
  ArgosConfig,
  ProxyOptions,
  ProxyResponse,
  ProxySecurityResult,
} from './argos/types';

export { 
  isAllowed,
  isBlocked,
  isPending,
} from './argos/models/decision';

export { Event, normalizeEventResponse } from './argos/models/event';

export type { BlockStatus, BlocklistEntry } from './argos/models/event';

export { 
  ArgosError,
  ArgosAPIError,
  ArgosAuthenticationError,
  ArgosRateLimitError,
  ArgosTimeoutError,
  ArgosCircuitOpenError,
  ArgosValidationError,
} from './argos/utils/errors';

export { CircuitBreaker, CircuitOpenError } from './argos/core/circuit';

export { RetryStrategy, RetryCalculator, calculateDelay } from './argos/core/retry';

export { HTTPTransport, TransportError } from './argos/core/transport';

export { BlocklistManager } from './argos/core/blocklist';

export { createExpressMiddleware, type ExpressMiddlewareOptions } from './argos/middleware/express';

export { createFastifyMiddleware as argusFastify, type FastifyMiddlewareOptions } from './argos/middleware/fastify';

export { createKoaMiddleware, type KoaMiddlewareOptions } from './argos/middleware/koa';

export const version = '1.0.0';