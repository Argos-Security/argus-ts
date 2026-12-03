/**
 * Argos SDK - Fastify Middleware
 */

import { FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';
import { ArgosClient } from '../composition/argos-client';
import type { DecisionData } from '../domain/models/decision';
import { extractClientIp } from '../utils/ip';

export interface FastifyMiddlewareOptions {
  client: ArgosClient;
  mode?: 'sync' | 'async';
  includeHeaders?: boolean;
  includeBody?: boolean;
  excludePaths?: string[];
  identityHeader?: string;
  checkBlocklist?: boolean;
  environmentId?: string;
}

const DEFAULT_EXCLUDE_PATHS = ['/health', '/metrics', '/_health'];

// Wrapped in fastify-plugin so the preHandler hook bubbles up to the parent
// Fastify instance — otherwise Fastify's encapsulation would silently hide it.
export const createFastifyMiddleware = fp<FastifyMiddlewareOptions>(async (
  fastify,
  options
) => {
  const {
    client,
    mode = 'async',
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = 'X-User-ID',
    checkBlocklist = true,
  } = options;

  fastify.addHook('preHandler', async (request: FastifyRequest, reply: FastifyReply) => {
    // Get environmentId at request time (lazy) - ensures it's available if initialized
    const environmentId = options.environmentId || client.getEnvironmentId();
    if (excludePaths.some(path => request.url.startsWith(path))) {
      return;
    }

    // Check if IP is blocked (fail-fast)
    const clientIp = getClientIp(request, client.getConfig().trustedProxies);
    if (checkBlocklist && clientIp && clientIp !== 'unknown') {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          reply.header('X-Argos-Verdict', 'block');
          reply.header('X-Argos-Reason', 'ip_blocked:' + result.reason);
          return reply.status(403).send({
            error: 'blocked',
            reason: 'IP blocked by Argos: ' + result.reason,
          });
        }
      } catch (error) {
        console.error('[Argos] Error checking blocklist:', error);
      }
    }

    let requestBody: string | null = null;
    if ((options.includeBody !== false) && (request as any).body) {
      requestBody = typeof (request as any).body === 'string' ? (request as any).body : JSON.stringify((request as any).body);
    }

    const payload: Record<string, unknown> = {
      event: {
        type: 'http_request',
        method: request.method,
        path: request.url,
        timestamp: new Date().toISOString(),
      },
      actor: {
        user_id: getUserId(request, identityHeader) || 'anonymous',
        ip: clientIp,
        ua: request.headers['user-agent'] || '',
      },
      data: {
        headers: includeHeaders ? request.headers : {},
        query: (request.query as any) || {},
        body: requestBody || '',
        content_length: request.headers['content-length'] ? parseInt(request.headers['content-length'] as string) : 0,
        is_ajax: (request.headers['x-requested-with'] === 'XMLHttpRequest') || (request.headers['accept'] && request.headers['accept'].includes('application/json')),
      },
    };

    try {
      if (mode === 'sync') {
        const event = await client.ingest(payload, { 
          source: 'middleware-fastify-sync',
          client_ip: clientIp,
          env_id: environmentId,
        });
        
        // Use signal from ingest response directly
        const signal = event.verdict || event.signal || 'ALLOW';
        const verdict = signal.toLowerCase() === 'block' ? 'block' : 'allow';
        const reason = event.anomalyScore !== null
          ? `anomaly_score=${event.anomalyScore}`
          : 'ingest_response';

        const decision: DecisionData = { verdict, reason };
        (request as FastifyRequest & { argosDecision?: DecisionData }).argosDecision = decision;

        if (verdict === 'block') {
          return reply.status(403).send({ error: 'blocked', reason: reason });
        }
      } else {
        client.queueEvent(payload, { 
          source: 'middleware-fastify-async',
          client_ip: clientIp,
          env_id: environmentId,
        });
      }
    } catch (error) {
      console.error('[Argos] Error processing request:', error);
    }
  });

  fastify.addHook('onSend', async (request: FastifyRequest, reply: FastifyReply) => {
    // Blocklist / sync-block responses set the headers themselves; never
    // overwrite a real BLOCK verdict with the default allow.
    if (reply.hasHeader('X-Argos-Verdict')) return;
    const decision = (request as FastifyRequest & { argosDecision?: DecisionData }).argosDecision;
    reply.header('X-Argos-Verdict', decision?.verdict || 'allow');
    reply.header('X-Argos-Reason', decision?.reason || (mode === 'async' ? 'async_pending' : 'sync_complete'));
  });
}, {
  name: 'argos-fastify',
  fastify: '>=4.x',
});

function getClientIp(request: FastifyRequest, trustedProxies?: string[]): string {
  const directIp = request.ip || 'unknown';
  return extractClientIp(
    directIp,
    request.headers['x-forwarded-for'],
    request.headers['x-real-ip'] as string | string[] | undefined,
    trustedProxies
  );
}

function getUserId(request: FastifyRequest, header: string): string | undefined {
  const userId = request.headers[header.toLowerCase()];
  if (userId) return userId as string;
  return undefined;
}
