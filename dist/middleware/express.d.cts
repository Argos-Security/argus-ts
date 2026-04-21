import { RequestHandler } from 'express';
import { f as argosClient } from '../client-DXaAoTnA.cjs';

/**
 * argos SDK - Express Middleware
 */

interface ExpressMiddlewareOptions {
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    includeBody?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
}
declare function createExpressMiddleware(client: argosClient, options?: ExpressMiddlewareOptions): RequestHandler;

export { type ExpressMiddlewareOptions, createExpressMiddleware };
