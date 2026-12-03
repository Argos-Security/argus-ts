/**
 * Argos SDK - Next.js Middleware
 * 
 * Note: Next.js middleware runs on Edge Runtime with limitations.
 * Use this for request-level security checks.
 */

import { NextRequest, NextResponse } from 'next/server';
import { ArgosClient } from '../composition/argos-client';
import { extractClientIp } from '../utils/ip';
import type { DecisionData } from '../domain/models/decision';

export interface NextMiddlewareOptions {
  client: ArgosClient;
  mode?: 'sync' | 'async';
  excludePaths?: string[];
  environmentId?: string;
}

const DEFAULT_EXCLUDE_PATHS = ['/_next', '/static', '/api/_health', '/favicon.ico'];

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
export function createNextMiddleware(options: NextMiddlewareOptions) {
  const {
    client,
    mode = 'async',
    excludePaths = DEFAULT_EXCLUDE_PATHS,
  } = options;

  return async (request: NextRequest) => {
    // Get environmentId at request time (lazy) - ensures it's available if initialized
    const environmentId = options.environmentId || client.getEnvironmentId();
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
            { error: 'blocked', reason: 'IP blocked by Argos: ' + result.reason },
            { status: 403 }
          );
          response.headers.set('X-Argos-Verdict', 'block');
          response.headers.set('X-Argos-Reason', 'ip_blocked:' + result.reason);
          return response;
        }
      } catch (error) {
        console.error('[Argos] Error checking blocklist:', error);
      }
    }

    const payload: Record<string, unknown> = {
      event: {
        type: 'http_request',
        method: request.method,
        path: request.nextUrl.pathname,
        timestamp: new Date().toISOString(),
      },
      actor: {
        user_id: getUserId(request) || 'anonymous',
        ip: clientIp,
        ua: request.headers.get('user-agent') || '',
      },
      data: {
        headers: headersToObject(request.headers),
        query: Object.fromEntries(request.nextUrl.searchParams.entries()),
        body: '', // Body access in Edge Middleware is limited/streaming
        content_length: parseInt(request.headers.get('content-length') || '0'),
        is_ajax: request.headers.get('x-requested-with') === 'XMLHttpRequest' || request.headers.get('accept')?.includes('application/json'),
      },
    };

    let argosDecision: DecisionData | undefined;
    try {
      if (mode === 'sync') {
        const event = await client.ingest(payload, { 
          source: 'middleware-next-sync',
          client_ip: clientIp,
          env_id: environmentId,
        });
        
        // Use signal from ingest response directly
        const signal = event.verdict || event.signal || 'ALLOW';
        const verdict = signal.toLowerCase() === 'block' ? 'block' : 'allow';
        const reason = event.anomalyScore !== null
          ? `anomaly_score=${event.anomalyScore}`
          : 'ingest_response';
        argosDecision = { verdict, reason };

        if (verdict === 'block') {
          return NextResponse.json(
            { error: 'blocked', reason: reason },
            {
              status: 403,
              headers: {
                'X-Argos-Verdict': 'block',
                'X-Argos-Reason': reason,
              },
            },
          );
        }
      } else {
        client.queueEvent(payload, { 
          source: 'middleware-next-async',
          client_ip: clientIp,
          env_id: environmentId,
        });
      }
    } catch (error) {
      console.error('[Argos] Error processing request:', error);
    }

    const response = NextResponse.next();
    response.headers.set('X-Argos-Verdict', argosDecision?.verdict ?? 'allow');
    response.headers.set(
      'X-Argos-Reason',
      argosDecision?.reason ?? (mode === 'async' ? 'async_pending' : 'sync_complete'),
    );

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
  for (const header of ['x-user-id', 'x-auth-user-id', 'remote-user']) {
    const value = request.headers.get(header);
    if (value) return value;
  }
  return undefined;
}

/** Headers.entries() is available in Edge runtimes but not in every DOM lib
 *  typings set; forEach is universally typed. */
function headersToObject(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, key) => { out[key] = value; });
  return out;
}
