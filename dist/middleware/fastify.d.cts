import { FastifyPluginCallback } from 'fastify';
import { c as JidarClient } from '../client-BF-sUbZt.cjs';

/**
 * Jidar SDK - Fastify Middleware
 */

interface FastifyMiddlewareOptions {
    client: JidarClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
}
declare const jidarFastify: FastifyPluginCallback<FastifyMiddlewareOptions>;

export { type FastifyMiddlewareOptions, jidarFastify };
