/**
 * Argos SDK - Koa Middleware
 */
import { Context, Next } from 'koa';
import { ArgosClient } from '../client';
export interface KoaMiddlewareOptions {
    client: ArgosClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
    checkBlocklist?: boolean;
    environmentId?: string;
}
export declare function createKoaMiddleware(options: KoaMiddlewareOptions): (ctx: Context, next: Next) => Promise<any>;
