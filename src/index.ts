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

export { ArgosClient, createClient, createClientSync } from './client';
export {
  ArgosOptions,
  ArgosConfig,
  Event,
  Decision,
  Investigation,
  Session,
  ArgosError,
  ArgosAPIError,
  ArgosAuthenticationError,
  ArgosRateLimitError,
  ArgosTimeoutError,
  ArgosCircuitOpenError,
  ArgosValidationError,
  isAllowed,
  isBlocked,
  isPending,
  ProxyOptions,
  ProxyResponse,
  ProxySecurityResult,
} from './types';

export { createExpressMiddleware, ExpressMiddlewareOptions } from './middleware/express';
export { createFastifyMiddleware as argusFastify, FastifyMiddlewareOptions } from './middleware/fastify';
export { createKoaMiddleware, KoaMiddlewareOptions } from './middleware/koa';
// export { createNextMiddleware, NextMiddlewareOptions } from './middleware/next';
// Skip Next.js export to avoid peer dependency issues when not installed

export const version = '1.0.0';

// Legacy aliases
export { argosClient } from './client';