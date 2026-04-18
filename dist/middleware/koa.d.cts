import { Context, Next } from 'koa';
import { c as JidarClient } from '../client-BF-sUbZt.cjs';

/**
 * Jidar SDK - Koa Middleware
 */

interface KoaMiddlewareOptions {
    client: JidarClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
}
declare function createKoaMiddleware(options: KoaMiddlewareOptions): (ctx: Context, next: Next) => Promise<any>;

export { type KoaMiddlewareOptions, createKoaMiddleware };
