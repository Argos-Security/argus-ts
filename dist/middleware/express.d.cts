import { RequestHandler } from 'express';
import { c as ArgosClient } from '../client-DxKUPgUP.cjs';

/**
 * Argos SDK - Express Middleware
 */

interface ExpressMiddlewareOptions {
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    includeBody?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
}
declare function createExpressMiddleware(client: ArgosClient, options?: ExpressMiddlewareOptions): RequestHandler;

export { type ExpressMiddlewareOptions, createExpressMiddleware };
