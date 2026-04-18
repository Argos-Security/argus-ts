/**
 * Jidar SDK - Koa Middleware
 */

import { Context, Next } from 'koa';
import { JidarClient } from '../client';
import { Decision } from '../types';
import { extractClientIp } from '../utils/ip';

export interface KoaMiddlewareOptions {
  client: JidarClient;
  mode?: 'sync' | 'async';
  includeHeaders?: boolean;
  excludePaths?: string[];
  identityHeader?: string;
}

const DEFAULT_EXCLUDE_PATHS = ['/health', '/metrics', '/_health'];

export function createKoaMiddleware(options: KoaMiddlewareOptions) {
  const {
    client,
    mode = 'async',
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = 'X-User-ID',
  } = options;

  return async (ctx: Context, next: Next) => {
    // Skip excluded paths
    if (excludePaths.some(path => ctx.path.startsWith(path))) {
      return next();
    }

    // Check if IP is blocked (fail-fast)
    const clientIp = getClientIp(ctx, client.getConfig().trustedProxies);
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
      } catch (error) {
        console.error('[Jidar] Error checking blocklist:', error);
      }
    }

    const payload: Record<string, unknown> = {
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
        
        // Use signal from ingest response directly
        const signal = event.verdict || event.signal || 'ALLOW';
        const verdict = signal.toLowerCase() === 'block' ? 'block' : 'allow';
        const reason = event.anomaly_score !== undefined 
          ? `anomaly_score=${event.anomaly_score}` 
          : 'ingest_response';
        
        const decision: Decision = { verdict, reason };
        (ctx as Context & { jidarDecision?: Decision }).jidarDecision = decision;

        if (verdict === 'block') {
          ctx.status = 403;
          ctx.body = { error: 'blocked', reason: reason };
          return;
        }
      } else {
        client.queueEvent(payload, { source: 'middleware-koa-async' });
      }
    } catch (error) {
      console.error('[Jidar] Error processing request:', error);
    }

    await next();

    // Add response headers
    const decision = (ctx as Context & { jidarDecision?: Decision }).jidarDecision;
    ctx.set('X-Jidar-Verdict', decision?.verdict || 'allow');
    ctx.set('X-Jidar-Reason', decision?.reason || (mode === 'async' ? 'async_pending' : 'sync_complete'));
  };
}

function getClientIp(ctx: Context, trustedProxies?: string[]): string {
  const directIp = ctx.ip || 'unknown';
  return extractClientIp(
    directIp,
    ctx.headers['x-forwarded-for'] as string | string[] | undefined,
    ctx.headers['x-real-ip'] as string | string[] | undefined,
    trustedProxies
  );
}

function getUserId(ctx: Context, header: string): string | undefined {
  const userId = ctx.headers[header.toLowerCase()];
  if (userId) return userId as string;
  return undefined;
}
