"use strict";
/**
 * Jidar SDK - Koa Middleware
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.createKoaMiddleware = createKoaMiddleware;
const DEFAULT_EXCLUDE_PATHS = ['/health', '/metrics', '/_health'];
function createKoaMiddleware(options) {
    const { client, mode = 'async', includeHeaders = true, excludePaths = DEFAULT_EXCLUDE_PATHS, identityHeader = 'X-User-ID', } = options;
    return async (ctx, next) => {
        // Skip excluded paths
        if (excludePaths.some(path => ctx.path.startsWith(path))) {
            return next();
        }
        // Check if IP is blocked (fail-fast)
        const clientIp = getClientIp(ctx);
        if (clientIp && clientIp !== 'unknown') {
            try {
                const result = await client.isBlocked(clientIp);
                if (result.blocked) {
                    ctx.set('X-Jidar-Verdict', 'block');
                    ctx.set('X-Jidar-Reason', 'ip_blocked:' + result.reason);
                    ctx.status = 403;
                    ctx.body = { error: 'blocked', reason: 'IP blocked by Jidar: ' + result.reason };
                    return;
                }
            }
            catch (error) {
                console.error('[Jidar] Error checking blocklist:', error);
            }
        }
        const payload = {
            event_type: ctx.method.toLowerCase(),
            path: ctx.path,
            user_id: getUserId(ctx, identityHeader) || 'anonymous',
            ip_address: clientIp,
            status: 'success',
        };
        if (includeHeaders) {
            payload.headers = ctx.headers;
        }
        try {
            if (mode === 'sync') {
                const event = await client.ingest(payload, { source: 'middleware-koa-sync' });
                const decision = await client.getDecision(event.ID);
                ctx.jidarDecision = decision;
                if (decision.verdict.toLowerCase() === 'block') {
                    ctx.status = 403;
                    ctx.body = { error: 'blocked', reason: decision.reason };
                    return;
                }
            }
            else {
                client.queueEvent(payload, { source: 'middleware-koa-async' });
            }
        }
        catch (error) {
            console.error('[Jidar] Error processing request:', error);
        }
        await next();
        // Add response headers
        const decision = ctx.jidarDecision;
        ctx.set('X-Jidar-Verdict', decision?.verdict || 'allow');
        ctx.set('X-Jidar-Reason', decision?.reason || (mode === 'async' ? 'async_pending' : 'sync_complete'));
    };
}
function getClientIp(ctx) {
    const forwarded = ctx.headers['x-forwarded-for'];
    if (forwarded)
        return forwarded.split(',')[0].trim();
    return ctx.ip || 'unknown';
}
function getUserId(ctx, header) {
    const userId = ctx.headers[header.toLowerCase()];
    if (userId)
        return userId;
    return undefined;
}
