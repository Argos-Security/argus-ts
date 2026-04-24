/**
 * Argos SDK - Fastify Middleware
 */
import { FastifyPluginCallback } from 'fastify';
import { ArgosClient } from '../client';
export interface FastifyMiddlewareOptions {
    client: ArgosClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
    checkBlocklist?: boolean;
    environmentId?: string;
}
export declare const createFastifyMiddleware: FastifyPluginCallback<FastifyMiddlewareOptions>;
