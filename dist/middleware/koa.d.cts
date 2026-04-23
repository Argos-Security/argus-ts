import { Context, Next } from 'koa';
import { c as ArgosClient } from '../client-DxKUPgUP.cjs';

/**
 * Argos SDK - Koa Middleware
 */

interface KoaMiddlewareOptions {
    client: ArgosClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
}
declare function createKoaMiddleware(options: KoaMiddlewareOptions): (ctx: Context, next: Next) => Promise<any>;

export { type KoaMiddlewareOptions, createKoaMiddleware };
