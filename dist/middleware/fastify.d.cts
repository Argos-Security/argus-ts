import { FastifyPluginCallback } from 'fastify';
import { c as ArgosClient } from '../client-DxKUPgUP.cjs';

/**
 * Argos SDK - Fastify Middleware
 */

interface FastifyMiddlewareOptions {
    client: ArgosClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
}
declare const createFastifyMiddleware: FastifyPluginCallback<FastifyMiddlewareOptions>;

export { type FastifyMiddlewareOptions, createFastifyMiddleware };
