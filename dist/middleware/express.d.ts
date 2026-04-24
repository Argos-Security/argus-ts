/**
 * Argos SDK - Express Middleware
 */
import { RequestHandler } from 'express';
import { ArgosClient } from '../client';
export interface ExpressMiddlewareOptions {
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    includeBody?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
    checkBlocklist?: boolean;
    environmentId?: string;
}
export declare function createExpressMiddleware(client: ArgosClient, options?: ExpressMiddlewareOptions): RequestHandler;
