export { A as ArgosAPIError, a as ArgosAuthenticationError, b as ArgosCircuitOpenError, c as ArgosClient, d as ArgosConfig, e as ArgosError, f as ArgosOptions, g as ArgosRateLimitError, h as ArgosTimeoutError, i as ArgosValidationError, D as Decision, E as Event, I as Investigation, P as ProxyOptions, j as ProxyResponse, k as ProxySecurityResult, S as Session, l as argosClient, m as createClient, n as isAllowed, o as isBlocked, p as isPending } from './client-DxKUPgUP.cjs';
export { ExpressMiddlewareOptions, createExpressMiddleware } from './middleware/express.cjs';
export { FastifyMiddlewareOptions, createFastifyMiddleware as argusFastify } from './middleware/fastify.cjs';
export { KoaMiddlewareOptions, createKoaMiddleware } from './middleware/koa.cjs';
export { NextMiddlewareOptions, createNextMiddleware } from './middleware/next.cjs';
import 'express';
import 'fastify';
import 'koa';
import 'next/server';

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

declare const version = "1.0.0";

export { version };
