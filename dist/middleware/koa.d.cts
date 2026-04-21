import { Context, Next } from 'koa';
import { f as argosClient } from '../client-DXaAoTnA.cjs';

/**
 * argos SDK - Koa Middleware
 */

interface KoaMiddlewareOptions {
    client: argosClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
}
declare function createKoaMiddleware(options: KoaMiddlewareOptions): (ctx: Context, next: Next) => Promise<any>;

export { type KoaMiddlewareOptions, createKoaMiddleware };
