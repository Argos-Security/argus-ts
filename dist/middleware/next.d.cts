import { NextRequest, NextResponse } from 'next/server';
import { c as JidarClient } from '../client-BF-sUbZt.cjs';

/**
 * Jidar SDK - Next.js Middleware
 *
 * Note: Next.js middleware runs on Edge Runtime with limitations.
 * Use this for request-level security checks.
 */

interface NextMiddlewareOptions {
    client: JidarClient;
    mode?: 'sync' | 'async';
    excludePaths?: string[];
}
/**
 * Create Next.js middleware handler.
 *
 * @example
 * // middleware.ts
 * import { createNextMiddleware } from 'jidar-sdk';
 * import { createClient } from 'jidar-sdk';
 *
 * const client = createClient({ apiKey: process.env.JIDAR_API_KEY! });
 *
 * export default createNextMiddleware({
 *   client,
 *   mode: 'async',
 * });
 */
declare function createNextMiddleware(options: NextMiddlewareOptions): (request: NextRequest) => Promise<NextResponse<unknown>>;

export { type NextMiddlewareOptions, createNextMiddleware };
