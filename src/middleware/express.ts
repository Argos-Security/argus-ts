/**
 * Argos SDK - Express Middleware
 */

import { Request, Response, NextFunction, RequestHandler } from 'express';
import { ArgosClient } from '../composition/argos-client';
import type { Decision } from '../domain/models/decision';
import { extractClientIp } from '../utils/ip';

export interface ExpressMiddlewareOptions {
  mode?: 'sync' | 'async';
  includeHeaders?: boolean;
  includeBody?: boolean;
  excludePaths?: string[];
  identityHeader?: string;
  checkBlocklist?: boolean;
  environmentId?: string;  // Optional now - auto-detected if not provided
}

const DEFAULT_EXCLUDE_PATHS = ['/health', '/metrics', '/_health'];

export function createExpressMiddleware(
  client: ArgosClient,
  options: ExpressMiddlewareOptions = {}
): RequestHandler {
  const clientConfig = client.getConfig();
  const {
    mode = 'async',
    includeHeaders = true,
    includeBody = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = 'X-User-ID',
    checkBlocklist = true,
  } = options;

  return async (req: Request, res: Response, next: NextFunction) => {
    // Get environmentId at request time (lazy) - ensures it's available if initialized
    const environmentId = options.environmentId || client.getEnvironmentId();
    if (excludePaths.some(path => req.path.startsWith(path))) {
      return next();
    }

    const clientIp = getClientIp(req, client.getConfig().trustedProxies);

    // Check if client IP is blocked FIRST (fail-fast) - like Python does in base.py
    if (checkBlocklist && clientIp && clientIp !== 'unknown') {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          res.setHeader('X-Argos-Verdict', 'block');
          res.setHeader('X-Argos-Reason', 'ip_blocked:' + result.reason);
          return res.status(403).json({
            error: 'blocked',
            reason: 'IP blocked by Argos: ' + result.reason,
          });
        }
      } catch (error) {
        console.error('[Argos] Error checking blocklist:', error);
      }
    }

    let requestBody: string | null = null;
    if (includeBody && req.body) {
      requestBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    }

    const payload: Record<string, unknown> = {
      event: {
        type: 'http_request',
        method: req.method,
        path: req.path,
        timestamp: new Date().toISOString(),
      },
      actor: {
        user_id: getUserId(req, identityHeader) || 'anonymous',
        ip: clientIp,
        ua: req.headers['user-agent'] || '',
      },
      data: {
        headers: includeHeaders ? req.headers : {},
        query: req.query || {},
        body: requestBody || '',
        content_length: req.get('content-length') ? parseInt(req.get('content-length')!) : 0,
        is_ajax: req.xhr || (req.headers['accept'] && req.headers['accept'].includes('application/json')),
      },
    };

    try {
      if (mode === 'sync') {
        const event = await client.ingest(payload, {
          source: 'middleware-express-sync',
          client_ip: clientIp,
          env_id: environmentId,
        });

        const signal = event.verdict || event.signal || 'ALLOW';
        const verdict = signal.toLowerCase() === 'block' ? 'block' : 'allow';
        const reason = event.anomaly_score !== undefined 
          ? `anomaly_score=${event.anomaly_score}` 
          : 'ingest_response';

        const decision: Decision = { verdict, reason };
        (req as Request & { argosDecision?: Decision }).argosDecision = decision;

        if (verdict === 'block') {
          res.setHeader('X-Argos-Verdict', 'block');
          res.setHeader('X-Argos-Reason', reason);
          return res.status(403).json({
            error: 'blocked',
            reason: reason,
          });
        }
      } else {
        client.ingest(payload, { 
          source: 'middleware-express-async',
          client_ip: clientIp,
          env_id: environmentId,
        }).catch(err => {
          console.error('[Argos] Async ingest error:', err);
        });
      }
    } catch (error) {
      console.error('[Argos] Error processing request:', error);
    }

    const originalJson = res.json.bind(res);
    res.json = (body: unknown) => {
      res.setHeader('X-Argos-Verdict', mode === 'sync' ? 
        ((req as Request & { argosDecision?: Decision }).argosDecision?.verdict || 'allow') : 
        'allow');
      res.setHeader('X-Argos-Reason', mode === 'sync' ? 
        ((req as Request & { argosDecision?: Decision }).argosDecision?.reason || 'sync_complete') : 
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
  
  for (const h of ['x-user-id', 'x-auth-user-id', 'remote-user']) {
    const value = req.headers[h];
    if (value) return value as string;
  }
  
  return undefined;
}