/**
 * Argos SDK - Middleware
 *
 * Note: Install the corresponding framework before using:
 * npm install express fastify koa next
 *
 * Supabase Edge Functions run on Deno — no install needed, just import from JSR/URL.
 */

export { createExpressMiddleware, ExpressMiddlewareOptions } from './express';
export { createFastifyMiddleware as argusFastify, FastifyMiddlewareOptions } from './fastify';
export { createKoaMiddleware, KoaMiddlewareOptions } from './koa';
export { createNextMiddleware, NextMiddlewareOptions } from './next';
export { createSupabaseMiddleware, SupabaseMiddlewareOptions } from './supabase';
