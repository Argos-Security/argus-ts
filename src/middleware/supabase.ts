/**
 * Argos SDK - Supabase Edge Functions middleware
 *
 * Supabase Edge Functions run on Deno and use the Web standard Request/Response.
 * This middleware wraps a `Deno.serve` handler with Argos security inspection.
 *
 * Usage:
 *   import { ArgosClient, createSupabaseMiddleware } from "argos-sdk";
 *
 *   const argos = new ArgosClient({ apiKey: Deno.env.get("ARGOS_API_KEY")! });
 *
 *   Deno.serve(createSupabaseMiddleware(argos)(async (req) => {
 *     return new Response(JSON.stringify({ hello: "world" }), {
 *       headers: { "content-type": "application/json" },
 *     });
 *   }));
 */

import { ArgosClient } from '../composition/argos-client';
import type { DecisionData } from '../domain/models/decision';

export interface SupabaseMiddlewareOptions {
  mode?: 'sync' | 'async';
  includeHeaders?: boolean;
  includeBody?: boolean;
  excludePaths?: string[];
  identityHeader?: string;
  checkBlocklist?: boolean;
  environmentId?: string;
}

const DEFAULT_EXCLUDE_PATHS = ['/health', '/_health'];

type Handler = (req: Request) => Promise<Response> | Response;

export function createSupabaseMiddleware(
  client: ArgosClient,
  options: SupabaseMiddlewareOptions = {}
): (handler: Handler) => Handler {
  const {
    mode = 'async',
    includeHeaders = true,
    includeBody = false,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = 'X-User-ID',
    checkBlocklist = true,
  } = options;

  return (handler: Handler): Handler => {
    return async (req: Request): Promise<Response> => {
      const environmentId = options.environmentId || client.getEnvironmentId();
      const url = new URL(req.url);
      const path = url.pathname;

      if (excludePaths.some((p) => path.startsWith(p))) {
        return handler(req);
      }

      const clientIp = extractIp(req);
      const userId = extractUserId(req, identityHeader);

      // Blocklist fail-fast
      if (checkBlocklist && clientIp && clientIp !== 'unknown') {
        try {
          const result = await client.isBlocked(clientIp);
          if (result.blocked) {
            return blockedResponse(
              `IP blocked by Argos: ${result.reason}`,
              `ip_blocked:${result.reason}`
            );
          }
        } catch (error) {
          console.error('[Argos] Error checking blocklist:', error);
        }
      }

      // We need to read the body to inspect it, but req.body is a stream that
      // can only be consumed once. Clone first so the downstream handler can
      // still read it.
      let bodyStr = '';
      let requestForDownstream = req;
      if (includeBody) {
        try {
          const cloned = req.clone();
          bodyStr = await cloned.text();
        } catch (_) {
          // ignore body read errors
        }
      }

      const headers: Record<string, string> = {};
      if (includeHeaders) {
        req.headers.forEach((value, key) => {
          headers[key] = value;
        });
      }

      const payload: Record<string, unknown> = {
        event: {
          type: 'http_request',
          method: req.method,
          path,
          timestamp: new Date().toISOString(),
        },
        actor: {
          user_id: userId || 'anonymous',
          ip: clientIp,
          ua: req.headers.get('user-agent') || '',
        },
        data: {
          headers,
          query: Object.fromEntries(url.searchParams),
          body: bodyStr,
          content_length: parseInt(req.headers.get('content-length') || '0', 10),
          is_ajax:
            req.headers.get('x-requested-with') === 'XMLHttpRequest' ||
            (req.headers.get('accept') || '').includes('application/json'),
        },
      };

      let argosDecision: DecisionData | undefined;
      try {
        if (mode === 'sync') {
          const event = await client.ingest(payload, {
            source: 'middleware-supabase-sync',
            client_ip: clientIp,
            env_id: environmentId,
          });

          const signal = event.verdict || event.signal || 'ALLOW';
          const verdict =
            signal.toLowerCase() === 'block' ? 'block' : 'allow';
          const reason =
            event.anomalyScore != null
              ? `anomaly_score=${event.anomalyScore}`
              : 'ingest_response';

          argosDecision = { verdict, reason };

          if (verdict === 'block') {
            return blockedResponse(reason, reason);
          }
        } else {
          client
            .ingest(payload, {
              source: 'middleware-supabase-async',
              client_ip: clientIp,
              env_id: environmentId,
            })
            .catch((err: unknown) => {
              console.error('[Argos] Async ingest error:', err);
            });
        }
      } catch (error) {
        console.error('[Argos] Error processing request:', error);
      }

      // Call downstream handler with the (possibly cloned) request
      const response = await handler(requestForDownstream);

      // Add verdict headers
      const verdictHeaders = new Headers(response.headers);
      if (mode === 'sync' && argosDecision) {
        verdictHeaders.set('X-Argos-Verdict', argosDecision.verdict);
        verdictHeaders.set('X-Argos-Reason', argosDecision.reason ?? '');
      } else if (mode === 'async') {
        verdictHeaders.set('X-Argos-Verdict', 'allow');
        verdictHeaders.set('X-Argos-Reason', 'async_pending');
      }

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: verdictHeaders,
      });
    };
  };
}

function blockedResponse(reason: string, headerReason: string): Response {
  return new Response(
    JSON.stringify({ error: 'blocked', reason }),
    {
      status: 403,
      headers: {
        'content-type': 'application/json',
        'X-Argos-Verdict': 'block',
        'X-Argos-Reason': headerReason,
      },
    }
  );
}

function extractIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

function extractUserId(req: Request, identityHeader: string): string | undefined {
  const lower = identityHeader.toLowerCase();
  const direct = req.headers.get(lower);
  if (direct) return direct;
  for (const h of ['x-user-id', 'x-auth-user-id', 'remote-user']) {
    const v = req.headers.get(h);
    if (v) return v;
  }
  return undefined;
}
