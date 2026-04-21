export { D as Decision, E as Event, I as Investigation, P as ProxyOptions, a as ProxyResponse, b as ProxySecurityResult, S as Session, c as argosAPIError, d as argosAuthenticationError, e as argosCircuitOpenError, f as argosClient, g as argosError, h as argosOptions, i as argosRateLimitError, j as argosTimeoutError, k as argosValidationError, l as createClient, m as isAllowed, n as isBlocked, o as isPending } from './client-DXaAoTnA.cjs';
export { ExpressMiddlewareOptions, createExpressMiddleware } from './middleware/express.cjs';
export { FastifyMiddlewareOptions, argusFastify } from './middleware/fastify.cjs';
export { KoaMiddlewareOptions, createKoaMiddleware } from './middleware/koa.cjs';
export { NextMiddlewareOptions, createNextMiddleware } from './middleware/next.cjs';
import 'express';
import 'fastify';
import 'koa';
import 'next/server';

/**
 * argos Security SDK
 *
 * A production-grade TypeScript/JavaScript SDK for argos security services.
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
