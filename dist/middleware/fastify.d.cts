import * as fastify from 'fastify';
import { A as ArgosClient } from './argos-client-BYwYEa8_.cjs';

interface FastifyMiddlewareOptions {
    client: ArgosClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    includeBody?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
    checkBlocklist?: boolean;
    environmentId?: string;
}
declare const createFastifyMiddleware: fastify.FastifyPluginCallback<FastifyMiddlewareOptions, fastify.RawServerDefault, fastify.FastifyTypeProviderDefault, fastify.FastifyBaseLogger>;

export { type FastifyMiddlewareOptions, createFastifyMiddleware };
