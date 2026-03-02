"use strict";
/**
 * Jidar SDK - Express Middleware
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.createExpressMiddleware = createExpressMiddleware;
const DEFAULT_EXCLUDE_PATHS = ['/health', '/metrics', '/_health'];
function createExpressMiddleware(client, options = {}) {
    const { mode = 'async', includeHeaders = true, includeBody = false, excludePaths = DEFAULT_EXCLUDE_PATHS, identityHeader = 'X-User-ID', } = options;
    return async (req, res, next) => {
        // Skip excluded paths
        if (excludePaths.some(path => req.path.startsWith(path))) {
            return next();
        }
        // Check if IP is blocked (fail-fast)
        const clientIp = getClientIp(req);
        if (clientIp && clientIp !== 'unknown') {
            try {
                const result = await client.isBlocked(clientIp);
                if (result.blocked) {
                    res.setHeader('X-Jidar-Verdict', 'block');
                    res.setHeader('X-Jidar-Reason', 'ip_blocked:' + result.reason);
                    return res.status(403).json({
                        error: 'blocked',
                        reason: 'IP blocked by Jidar: ' + result.reason,
                    });
                }
            }
            catch (error) {
                console.error('[Jidar] Error checking blocklist:', error);
            }
        }
        // Build payload
        const payload = {
            event_type: req.method.toLowerCase(),
            path: req.path,
            user_id: getUserId(req, identityHeader) || 'anonymous',
            ip_address: clientIp,
            status: 'success',
        };
        if (includeHeaders) {
            payload.headers = req.headers;
        }
        if (includeBody && req.body) {
            payload.body = req.body;
        }
        try {
            if (mode === 'sync') {
                // Wait for decision
                const event = await client.ingest(payload, { source: 'middleware-express-sync' });
                const decision = await client.getDecision(event.ID);
                // Add decision to request
                req.jidarDecision = decision;
                if (decision.verdict.toLowerCase() === 'block') {
                    return res.status(403).json({
                        error: 'blocked',
                        reason: decision.reason,
                    });
                }
            }
            else {
                // Queue and continue
                client.queueEvent(payload, { source: 'middleware-express-async' });
            }
        }
        catch (error) {
            console.error('[Jidar] Error processing request:', error);
        }
        // Add response headers
        const originalJson = res.json.bind(res);
        res.json = (body) => {
            res.setHeader('X-Jidar-Verdict', mode === 'sync' ?
                (req.jidarDecision?.verdict || 'allow') :
                'allow');
            res.setHeader('X-Jidar-Reason', mode === 'sync' ?
                (req.jidarDecision?.reason || 'sync_complete') :
                'async_pending');
            return originalJson(body);
        };
        next();
    };
}
function getClientIp(req) {
    const forwarded = req.headers['x-forwarded-for'];
    if (forwarded) {
        return forwarded.split(',')[0].trim();
    }
    const realIp = req.headers['x-real-ip'];
    if (realIp) {
        return realIp;
    }
    return req.ip || req.socket.remoteAddress || 'unknown';
}
function getUserId(req, header) {
    const userId = req.headers[header.toLowerCase()];
    if (userId)
        return userId;
    // Check common auth headers
    for (const h of ['x-user-id', 'x-auth-user-id', 'remote-user']) {
        const value = req.headers[h];
        if (value)
            return value;
    }
    return undefined;
}
