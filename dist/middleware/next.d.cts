import { NextRequest, NextResponse } from 'next/server';
import { A as ArgosClient } from './argos-client-BYwYEa8_.cjs';

/**
 * Argos SDK - Next.js Middleware
 *
 * Note: Next.js middleware runs on Edge Runtime with limitations.
 * Use this for request-level security checks.
 */

interface NextMiddlewareOptions {
    client: ArgosClient;
    mode?: 'sync' | 'async';
    excludePaths?: string[];
    environmentId?: string;
}
/**
 * Create Next.js middleware handler.
 *
 * @example
 * // middleware.ts
 * import { createNextMiddleware } from '@argos.dev/sdk';
 * import { createClient } from '@argos.dev/sdk';
 *
 * const client = createClient({ apiKey: process.env.ARGOS_API_KEY! });
 *
 * export default createNextMiddleware({
 *   client,
 *   mode: 'async',
 * });
 */
declare function createNextMiddleware(options: NextMiddlewareOptions): (request: NextRequest) => Promise<NextResponse<unknown>>;

export { type NextMiddlewareOptions, createNextMiddleware };
