/**
 * Argos SDK - Middleware
 * 
 * Note: Install the corresponding framework before using:
 * npm install express fastify koa next
 */

export { createExpressMiddleware, ExpressMiddlewareOptions } from './express';
export { createFastifyMiddleware as argusFastify, FastifyMiddlewareOptions } from './fastify';
export { createKoaMiddleware, KoaMiddlewareOptions } from './koa';
export { createNextMiddleware, NextMiddlewareOptions } from './next';
