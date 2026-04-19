/**
 * Argus SDK - Next.js Middleware
 * 
 * Note: Next.js middleware runs on Edge Runtime with limitations.
 * Use this for request-level security checks.
 */

import { NextRequest, NextResponse } from 'next/server';
import { ArgusClient } from '../client';
import { Decision } from '../types';
import { extractClientIp } from '../utils/ip';

export interface NextMiddlewareOptions {
  client: ArgusClient;
  mode?: 'sync' | 'async';
  excludePaths?: string[];
}

const DEFAULT_EXCLUDE_PATHS = ['/_next', '/static', '/api/_health', '/favicon.ico'];

/**
 * Create Next.js middleware handler.
 * 
 * @example
 * // middleware.ts
 * import { createNextMiddleware } from 'argus-sdk';
 * import { createClient } from 'argus-sdk';
 * 
 * const client = createClient({ apiKey: process.env.JIDAR_API_KEY! });
 * 
 * export default createNextMiddleware({
 *   client,
 *   mode: 'async',
 * });
 */
export function createNextMiddleware(options: NextMiddlewareOptions) {
  const {
    client,
    mode = 'async',
    excludePaths = DEFAULT_EXCLUDE_PATHS,
  } = options;

  return async (request: NextRequest) => {
    // Skip excluded paths
    if (excludePaths.some(path => request.nextUrl.pathname.startsWith(path))) {
      return NextResponse.next();
    }

    // Check if IP is blocked (fail-fast)
    const clientIp = getClientIp(request, client.getConfig().trustedProxies);
    if (clientIp && clientIp !== 'unknown') {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          const response = NextResponse.json(
            { error: 'blocked', reason: 'IP blocked by Argus: ' + result.reason },
            { status: 403 }
          );
          response.headers.set('X-Argus-Verdict', 'block');
          response.headers.set('X-Argus-Reason', 'ip_blocked:' + result.reason);
          return response;
        }
      } catch (error) {
        console.error('[Argus] Error checking blocklist:', error);
      }
    }

    const payload: Record<string, unknown> = {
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
        
        // Use signal from ingest response directly
        const signal = event.verdict || event.signal || 'ALLOW';
        const verdict = signal.toLowerCase() === 'block' ? 'block' : 'allow';
        const reason = event.anomaly_score !== undefined 
          ? `anomaly_score=${event.anomaly_score}` 
          : 'ingest_response';

        if (verdict === 'block') {
          return NextResponse.json(
            { error: 'blocked', reason: reason },
            { status: 403 }
          );
        }
      } else {
        client.queueEvent(payload, { source: 'middleware-next-async' });
      }
    } catch (error) {
      console.error('[Argus] Error processing request:', error);
    }

    const response = NextResponse.next();
    response.headers.set('X-Argus-Verdict', 'allow');
    response.headers.set('X-Argus-Reason', mode === 'async' ? 'async_pending' : 'sync_complete');
    
    return response;
  };
}

function getClientIp(request: NextRequest, trustedProxies?: string[]): string {
  const directIp = request.ip || 'unknown';
  return extractClientIp(
    directIp,
    request.headers.get('x-forwarded-for') || undefined,
    request.headers.get('x-real-ip') || undefined,
    trustedProxies
  );
}

function getUserId(request: NextRequest): string | undefined {
  for (const header of ['x-user-id', 'x-auth-user-id', 'x-user-id']) {
    const value = request.headers.get(header);
    if (value) return value;
  }
  return undefined;
}
