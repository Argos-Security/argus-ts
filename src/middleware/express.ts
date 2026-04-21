/**
 * argos SDK - Express Middleware
 */

import { Request, Response, NextFunction, RequestHandler } from 'express';
import { argosClient } from '../client';
import { Decision } from '../types';
import { extractClientIp } from '../utils/ip';

export interface ExpressMiddlewareOptions {
  mode?: 'sync' | 'async';
  includeHeaders?: boolean;
  includeBody?: boolean;
  excludePaths?: string[];
  identityHeader?: string;
}

const DEFAULT_EXCLUDE_PATHS = ['/health', '/metrics', '/_health'];

export function createExpressMiddleware(
  client: argosClient,
  options: ExpressMiddlewareOptions = {}
): RequestHandler {
  const {
    mode = 'async',
    includeHeaders = true,
    includeBody = false,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = 'X-User-ID',
  } = options;

  return async (req: Request, res: Response, next: NextFunction) => {
    // Skip excluded paths
    if (excludePaths.some(path => req.path.startsWith(path))) {
      return next();
    }

    // Check if IP is blocked (fail-fast)
    const clientIp = getClientIp(req, client.getConfig().trustedProxies);
    if (clientIp && clientIp !== 'unknown') {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          res.setHeader('X-argos-Verdict', 'block');
          res.setHeader('X-argos-Reason', 'ip_blocked:' + result.reason);
          return res.status(403).json({
            error: 'blocked',
            reason: 'IP blocked by argos: ' + result.reason,
          });
        }
      } catch (error) {
        console.error('[argos] Error checking blocklist:', error);
      }
    }

    // Build payload
    const payload: Record<string, unknown> = {
      event_type: req.method.toLowerCase(),
      path: req.path,
      user_id: getUserId(req, identityHeader) || 'anonymous',
      ip_address: clientIp,
      status: 'success',
    };

    if (includeHeaders) {
      payload.headers = req.headers as Record<string, unknown>;
    }

    if (includeBody && req.body) {
      payload.body = req.body;
    }

    try {
      if (mode === 'sync') {
        // Wait for decision
        const event = await client.ingest(payload, { source: 'middleware-express-sync' });
        
        // Use signal from ingest response directly
        const signal = event.verdict || event.signal || 'ALLOW';
        const verdict = signal.toLowerCase() === 'block' ? 'block' : 'allow';
        const reason = event.anomaly_score !== undefined 
          ? `anomaly_score=${event.anomaly_score}` 
          : 'ingest_response';

        // Add decision to request
        const decision: Decision = { verdict, reason };
        (req as Request & { argusDecision?: Decision }).argusDecision = decision;

        if (verdict === 'block') {
          return res.status(403).json({
            error: 'blocked',
            reason: reason,
          });
        }
      } else {
        // Queue and continue
        client.queueEvent(payload, { source: 'middleware-express-async' });
      }
    } catch (error) {
      console.error('[argos] Error processing request:', error);
    }

    // Add response headers
    const originalJson = res.json.bind(res);
    res.json = (body: unknown) => {
      res.setHeader('X-argos-Verdict', mode === 'sync' ? 
        ((req as Request & { argusDecision?: Decision }).argusDecision?.verdict || 'allow') : 
        'allow');
      res.setHeader('X-argos-Reason', mode === 'sync' ? 
        ((req as Request & { argusDecision?: Decision }).argusDecision?.reason || 'sync_complete') : 
        'async_pending');
      return originalJson(body);
    };

    next();
  };
}

function getClientIp(req: Request, trustedProxies?: string[]): string {
  const directIp = req.ip || req.socket.remoteAddress || 'unknown';
  return extractClientIp(
    directIp,
    req.headers['x-forwarded-for'],
    req.headers['x-real-ip'],
    trustedProxies
  );
}

function getUserId(req: Request, header: string): string | undefined {
  const userId = req.headers[header.toLowerCase()];
  if (userId) return userId as string;
  
  // Check common auth headers
  for (const h of ['x-user-id', 'x-auth-user-id', 'remote-user']) {
    const value = req.headers[h];
    if (value) return value as string;
  }
  
  return undefined;
}
