/**
 * Argus SDK - Fastify Middleware
 */

import { FastifyRequest, FastifyReply, FastifyPluginCallback } from 'fastify';
import { ArgusClient } from '../client';
import { Decision } from '../types';
import { extractClientIp } from '../utils/ip';

export interface FastifyMiddlewareOptions {
  client: ArgusClient;
  mode?: 'sync' | 'async';
  includeHeaders?: boolean;
  excludePaths?: string[];
  identityHeader?: string;
}

const DEFAULT_EXCLUDE_PATHS = ['/health', '/metrics', '/_health'];

export const argusFastify: FastifyPluginCallback<FastifyMiddlewareOptions> = async (
  fastify,
  options
) => {
  const {
    client,
    mode = 'async',
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = 'X-User-ID',
  } = options;

  fastify.addHook('preHandler', async (request: FastifyRequest, reply: FastifyReply) => {
    if (excludePaths.some(path => request.url.startsWith(path))) {
      return;
    }

    // Check if IP is blocked (fail-fast)
    const clientIp = getClientIp(request, client.getConfig().trustedProxies);
    if (clientIp && clientIp !== 'unknown') {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          reply.header('X-Argus-Verdict', 'block');
          reply.header('X-Argus-Reason', 'ip_blocked:' + result.reason);
          return reply.status(403).send({
            error: 'blocked',
            reason: 'IP blocked by Argus: ' + result.reason,
          });
        }
      } catch (error) {
        console.error('[Argus] Error checking blocklist:', error);
      }
    }

    const payload: Record<string, unknown> = {
      event_type: request.method.toLowerCase(),
      path: request.url,
      user_id: getUserId(request, identityHeader) || 'anonymous',
      ip_address: clientIp,
      status: 'success',
    };

    if (includeHeaders) {
      payload.headers = request.headers as Record<string, unknown>;
    }

    try {
      if (mode === 'sync') {
        const event = await client.ingest(payload, { source: 'middleware-fastify-sync' });
        
        // Use signal from ingest response directly
        const signal = event.verdict || event.signal || 'ALLOW';
        const verdict = signal.toLowerCase() === 'block' ? 'block' : 'allow';
        const reason = event.anomaly_score !== undefined 
          ? `anomaly_score=${event.anomaly_score}` 
          : 'ingest_response';
        
        const decision: Decision = { verdict, reason };
        (request as Request & { argusDecision?: Decision }).argusDecision = decision;

        if (verdict === 'block') {
          return reply.status(403).send({ error: 'blocked', reason: reason });
        }
      } else {
        client.queueEvent(payload, { source: 'middleware-fastify-async' });
      }
    } catch (error) {
      console.error('[Argus] Error processing request:', error);
    }
  });

  fastify.addHook('onSend', async (request: FastifyRequest, reply: FastifyReply) => {
    const decision = (request as Request & { argusDecision?: Decision }).argusDecision;
    reply.header('X-Argus-Verdict', decision?.verdict || 'allow');
    reply.header('X-Argus-Reason', decision?.reason || (mode === 'async' ? 'async_pending' : 'sync_complete'));
  });
};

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

interface Request {
  argusDecision?: Decision;
}
