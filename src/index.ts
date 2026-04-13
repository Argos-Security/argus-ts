/**
 * Jidar Security SDK
 * 
 * A production-grade TypeScript/JavaScript SDK for Jidar security services.
 * 
 * Features:
 * - Production Ready: Circuit breaker, retry with exponential backoff
 * - Framework Middleware: Express, Fastify, Koa, Next.js
 * - Offline Resilience: Local event queue
 * - Full TypeScript support
 * 
 * @example
 * import { createClient } from 'jidar-sdk';
 * 
 * const client = createClient({
 *   apiKey: 'jidar_env_...',
 *   baseURL: 'https://api.jidar.io'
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
 * const decision = await client.getDecision(event.ID);
 * if (decision.verdict === 'block') {
 *   console.log('Blocked:', decision.reason);
 * }
 */

export { JidarClient, createClient } from './client';
export {
  JidarOptions,
  Event,
  Decision,
  Investigation,
  Session,
  JidarError,
  JidarAPIError,
  JidarAuthenticationError,
  JidarRateLimitError,
  JidarTimeoutError,
  JidarCircuitOpenError,
  JidarValidationError,
  isAllowed,
  isBlocked,
  isPending,
  ProxyOptions,
  ProxyResponse,
  ProxySecurityResult,
} from './types';

export * from './middleware';

export const version = '1.0.0';
