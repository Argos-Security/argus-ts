/**
 * Argos SDK - Koa Middleware
 */

import { Context, Next } from 'koa';
import { ArgosClient } from '../composition/argos-client';
import { Decision } from '../domain/models/decision';
import { extractClientIp } from '../utils/ip';

export interface KoaMiddlewareOptions {
  client: ArgosClient;
  mode?: 'sync' | 'async';
  includeHeaders?: boolean;
  excludePaths?: string[];
  identityHeader?: string;
  checkBlocklist?: boolean;
  environmentId?: string;
}

const DEFAULT_EXCLUDE_PATHS = ['/health', '/metrics', '/_health'];

export function createKoaMiddleware(options: KoaMiddlewareOptions) {
  const clientConfig = options.client.getConfig();
  const {
    client,
    mode = 'async',
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = 'X-User-ID',
    checkBlocklist = true,
  } = options;

  return async (ctx: Context, next: Next) => {
    // Get environmentId at request time (lazy) - ensures it's available if initialized
    const environmentId = options.environmentId || client.getEnvironmentId();
    // Skip excluded paths
    if (excludePaths.some(path => ctx.path.startsWith(path))) {
      return next();
    }

    // Check if IP is blocked (fail-fast)
    const clientIp = getClientIp(ctx, client.getConfig().trustedProxies);
    if (checkBlocklist && clientIp && clientIp !== 'unknown') {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          ctx.set('X-Argos-Verdict', 'block');
          ctx.set('X-Argos-Reason', 'ip_blocked:' + result.reason);
          ctx.status = 403;
          ctx.body = { error: 'blocked', reason: 'IP blocked by Argos: ' + result.reason };
          return;
        }
      } catch (error) {
        console.error('[Argos] Error checking blocklist:', error);
      }
    }

    let requestBody: string | null = null;
    if (((options as any).includeBody !== false) && (ctx.request as any).body) {
      requestBody = typeof (ctx.request as any).body === 'string' ? (ctx.request as any).body : JSON.stringify((ctx.request as any).body);
    }

    const payload: Record<string, unknown> = {
      event: {
        type: 'http_request',
        method: ctx.method,
        path: ctx.path,
        timestamp: new Date().toISOString(),
      },
      actor: {
        user_id: getUserId(ctx, identityHeader) || 'anonymous',
        ip: clientIp,
        ua: ctx.headers['user-agent'] || '',
      },
      data: {
        headers: includeHeaders ? ctx.headers : {},
        query: ctx.query || {},
        body: requestBody || '',
        content_length: ctx.headers['content-length'] ? parseInt(ctx.headers['content-length'] as string) : 0,
        is_ajax: (ctx.headers['x-requested-with'] === 'XMLHttpRequest') || (ctx.headers['accept'] && ctx.headers['accept'].includes('application/json')),
      },
    };

    try {
      if (mode === 'sync') {
        const event = await client.ingest(payload, { 
          source: 'middleware-koa-sync',
          client_ip: clientIp,
          env_id: environmentId,
        });
        
        // Use signal from ingest response directly
        const signal = event.verdict || event.signal || 'ALLOW';
        const verdict = signal.toLowerCase() === 'block' ? 'block' : 'allow';
        const reason = event.anomaly_score !== undefined 
          ? `anomaly_score=${event.anomaly_score}` 
          : 'ingest_response';
        
        const decision: Decision = { verdict, reason };
        (ctx as Context & { argosDecision?: Decision }).argosDecision = decision;

        if (verdict === 'block') {
          ctx.set('X-Argos-Verdict', 'block');
          ctx.set('X-Argos-Reason', reason);
          ctx.status = 403;
          ctx.body = { error: 'blocked', reason: reason };
          return;
        }
      } else {
        client.queueEvent(payload, { 
          source: 'middleware-koa-async',
          client_ip: clientIp,
          env_id: environmentId,
        });
      }
    } catch (error) {
      console.error('[Argos] Error processing request:', error);
    }

    await next();

    // Add response headers
    const decision = (ctx as Context & { argosDecision?: Decision }).argosDecision;
    ctx.set('X-Argos-Verdict', decision?.verdict || 'allow');
    ctx.set('X-Argos-Reason', decision?.reason || (mode === 'async' ? 'async_pending' : 'sync_complete'));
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
