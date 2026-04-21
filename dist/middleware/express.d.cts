import { RequestHandler } from 'express';
import { c as ArgusClient } from '../client-Dq8W6glX.cjs';

/**
 * Argus SDK - Express Middleware
 */

interface ExpressMiddlewareOptions {
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    includeBody?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
}
declare function createExpressMiddleware(client: ArgusClient, options?: ExpressMiddlewareOptions): RequestHandler;

export { type ExpressMiddlewareOptions, createExpressMiddleware };
