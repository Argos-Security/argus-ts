import { FastifyPluginCallback } from 'fastify';
import { f as argosClient } from '../client-DXaAoTnA.cjs';

/**
 * argos SDK - Fastify Middleware
 */

interface FastifyMiddlewareOptions {
    client: argosClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
}
declare const argusFastify: FastifyPluginCallback<FastifyMiddlewareOptions>;

export { type FastifyMiddlewareOptions, argusFastify };
