import { FastifyPluginCallback } from 'fastify';
import { c as ArgusClient } from '../client-BZZBeYnD.cjs';

/**
 * Argus SDK - Fastify Middleware
 */

interface FastifyMiddlewareOptions {
    client: ArgusClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
}
declare const argusFastify: FastifyPluginCallback<FastifyMiddlewareOptions>;

export { type FastifyMiddlewareOptions, argusFastify };
