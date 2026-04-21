export { A as ArgusAPIError, a as ArgusAuthenticationError, b as ArgusCircuitOpenError, c as ArgusClient, d as ArgusError, e as ArgusOptions, f as ArgusRateLimitError, g as ArgusTimeoutError, h as ArgusValidationError, D as Decision, E as Event, I as Investigation, P as ProxyOptions, i as ProxyResponse, j as ProxySecurityResult, S as Session, k as createClient, l as isAllowed, m as isBlocked, n as isPending } from './client-Dq8W6glX.js';
export { ExpressMiddlewareOptions, createExpressMiddleware } from './middleware/express.js';
export { FastifyMiddlewareOptions, argusFastify } from './middleware/fastify.js';
export { KoaMiddlewareOptions, createKoaMiddleware } from './middleware/koa.js';
export { NextMiddlewareOptions, createNextMiddleware } from './middleware/next.js';
import 'express';
import 'fastify';
import 'koa';
import 'next/server';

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

declare const version = "1.0.0";

export { version };
