import { FastifyPluginCallback } from 'fastify';
import { c as ArgusClient } from '../client-Dq8W6glX.cjs';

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
