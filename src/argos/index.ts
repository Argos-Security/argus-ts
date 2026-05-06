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

export { ArgosClient, createClient, createClientSync, argosClient } from './client';

export type { ArgosOptions, ArgosConfig, ProxyOptions, ProxyResponse, ProxySecurityResult } from './types';

export {
  isAllowed,
  isBlocked,
  isPending,
} from './models/decision';

export { Event, normalizeEventResponse, Session, Investigation, BlockStatus, BlocklistEntry } from './models/event';

export { ArgosError, ArgosAPIError, ArgosAuthenticationError, ArgosRateLimitError, ArgosTimeoutError, ArgosCircuitOpenError, ArgosValidationError } from './utils/errors';

export { CircuitBreaker, CircuitOpenError } from './core/circuit';
export { RetryStrategy, RetryCalculator, calculateDelay } from './core/retry';
export { HTTPTransport, TransportError } from './core/transport';
export { BlocklistManager } from './core/blocklist';

export const version = '1.0.0';