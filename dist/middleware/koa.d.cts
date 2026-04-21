import { Context, Next } from 'koa';
import { c as ArgusClient } from '../client-Dq8W6glX.cjs';

/**
 * Argus SDK - Koa Middleware
 */

interface KoaMiddlewareOptions {
    client: ArgusClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
}
declare function createKoaMiddleware(options: KoaMiddlewareOptions): (ctx: Context, next: Next) => Promise<any>;

export { type KoaMiddlewareOptions, createKoaMiddleware };
