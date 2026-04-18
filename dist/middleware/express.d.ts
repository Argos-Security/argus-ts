import { RequestHandler } from 'express';
import { c as JidarClient } from '../client-BF-sUbZt.js';

/**
 * Jidar SDK - Express Middleware
 */

interface ExpressMiddlewareOptions {
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    includeBody?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
}
declare function createExpressMiddleware(client: JidarClient, options?: ExpressMiddlewareOptions): RequestHandler;

export { type ExpressMiddlewareOptions, createExpressMiddleware };
