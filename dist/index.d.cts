export { D as Decision, E as Event, I as Investigation, J as JidarAPIError, a as JidarAuthenticationError, b as JidarCircuitOpenError, c as JidarClient, d as JidarError, e as JidarOptions, f as JidarRateLimitError, g as JidarTimeoutError, h as JidarValidationError, P as ProxyOptions, i as ProxyResponse, j as ProxySecurityResult, S as Session, k as createClient, l as isAllowed, m as isBlocked, n as isPending } from './client-BF-sUbZt.cjs';
export { ExpressMiddlewareOptions, createExpressMiddleware } from './middleware/express.cjs';
export { FastifyMiddlewareOptions, jidarFastify } from './middleware/fastify.cjs';
export { KoaMiddlewareOptions, createKoaMiddleware } from './middleware/koa.cjs';
export { NextMiddlewareOptions, createNextMiddleware } from './middleware/next.cjs';
import 'express';
import 'fastify';
import 'koa';
import 'next/server';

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

declare const version = "1.0.0";

export { version };
