import { RequestHandler } from 'express';
import { A as ArgosClient } from './argos-client-BYwYEa8_.cjs';

/**
 * Argos SDK - Express Middleware
 */

interface ExpressMiddlewareOptions {
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    includeBody?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
    checkBlocklist?: boolean;
    environmentId?: string;
}
declare function createExpressMiddleware(client: ArgosClient, options?: ExpressMiddlewareOptions): RequestHandler;

export { type ExpressMiddlewareOptions, createExpressMiddleware };
