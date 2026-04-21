/**
 * Argus Security SDK
 * 
 * A production-grade TypeScript/JavaScript SDK for Argus security services.
 * 
 * Features:
 * - Production Ready: Circuit breaker, retry with exponential backoff
 * - Framework Middleware: Express, Fastify, Koa, Next.js
 * - Offline Resilience: Local event queue
 * - Full TypeScript support
 * 
 * @example
 * import { createClient } from 'argus-sdk';
 * 
 * const client = createClient({
 *   apiKey: 'argus_env_...',
 *   baseURL: 'https://argos-api.tachynoix.net'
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

export { ArgusClient, createClient } from './client';
export {
  ArgusOptions,
  Event,
  Decision,
  Investigation,
  Session,
  ArgusError,
  ArgusAPIError,
  ArgusAuthenticationError,
  ArgusRateLimitError,
  ArgusTimeoutError,
  ArgusCircuitOpenError,
  ArgusValidationError,
  isAllowed,
  isBlocked,
  isPending,
  ProxyOptions,
  ProxyResponse,
  ProxySecurityResult,
} from './types';

export * from './middleware';

export const version = '1.0.0';