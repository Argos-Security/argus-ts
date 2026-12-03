import { Context, Next } from 'koa';
import { A as ArgosClient } from './argos-client-BYwYEa8_.cjs';

/**
 * Argos SDK - Koa Middleware
 */

interface KoaMiddlewareOptions {
    client: ArgosClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    includeBody?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
    checkBlocklist?: boolean;
    environmentId?: string;
}
declare function createKoaMiddleware(options: KoaMiddlewareOptions): (ctx: Context, next: Next) => Promise<any>;

export { type KoaMiddlewareOptions, createKoaMiddleware };
