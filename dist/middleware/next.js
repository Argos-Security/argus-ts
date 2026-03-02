"use strict";
/**
 * Jidar SDK - Next.js Middleware
 *
 * Note: Next.js middleware runs on Edge Runtime with limitations.
 * Use this for request-level security checks.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.createNextMiddleware = createNextMiddleware;
const server_1 = require("next/server");
const DEFAULT_EXCLUDE_PATHS = ['/_next', '/static', '/api/_health', '/favicon.ico'];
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
function createNextMiddleware(options) {
    const { client, mode = 'async', excludePaths = DEFAULT_EXCLUDE_PATHS, } = options;
    return async (request) => {
        // Skip excluded paths
        if (excludePaths.some(path => request.nextUrl.pathname.startsWith(path))) {
            return server_1.NextResponse.next();
        }
        // Check if IP is blocked (fail-fast)
        const clientIp = getClientIp(request);
        if (clientIp && clientIp !== 'unknown') {
            try {
                const result = await client.isBlocked(clientIp);
                if (result.blocked) {
                    const response = server_1.NextResponse.json({ error: 'blocked', reason: 'IP blocked by Jidar: ' + result.reason }, { status: 403 });
                    response.headers.set('X-Jidar-Verdict', 'block');
                    response.headers.set('X-Jidar-Reason', 'ip_blocked:' + result.reason);
                    return response;
                }
            }
            catch (error) {
                console.error('[Jidar] Error checking blocklist:', error);
            }
        }
        const payload = {
            event_type: request.method.toLowerCase(),
            path: request.nextUrl.pathname,
            user_id: getUserId(request) || 'anonymous',
            ip_address: clientIp,
            status: 'success',
            headers: Object.fromEntries(request.headers.entries()),
        };
        try {
            if (mode === 'sync') {
                const event = await client.ingest(payload, { source: 'middleware-next-sync' });
                const decision = await client.getDecision(event.ID);
                if (decision.verdict.toLowerCase() === 'block') {
                    return server_1.NextResponse.json({ error: 'blocked', reason: decision.reason }, { status: 403 });
                }
            }
            else {
                client.queueEvent(payload, { source: 'middleware-next-async' });
            }
        }
        catch (error) {
            console.error('[Jidar] Error processing request:', error);
        }
        const response = server_1.NextResponse.next();
        response.headers.set('X-Jidar-Verdict', 'allow');
        response.headers.set('X-Jidar-Reason', mode === 'async' ? 'async_pending' : 'sync_complete');
        return response;
    };
}
function getClientIp(request) {
    const forwarded = request.headers.get('x-forwarded-for');
    if (forwarded)
        return forwarded.split(',')[0].trim();
    const realIp = request.headers.get('x-real-ip');
    if (realIp)
        return realIp;
    return 'unknown';
}
function getUserId(request) {
    for (const header of ['x-user-id', 'x-auth-user-id', 'x-user-id']) {
        const value = request.headers.get(header);
        if (value)
            return value;
    }
    return undefined;
}
