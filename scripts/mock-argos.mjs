#!/usr/bin/env node
/**
 * Hermetic Argos API double for integration tests and the quick start.
 *
 *   node scripts/mock-argos.mjs [port]
 *
 * Implements just enough of the gateway contract for the SDK suites:
 *   GET  /api/v1/me                          -> { environment_id }
 *   GET  /api/v1/spec                        -> { spec: <openapi json> }
 *   GET  /api/v1/admin/blocklist             -> []
 *   GET  /api/v1/admin/blocklist/ip/check    -> { blocked, reason }
 *   GET  /api/v1/admin/blocklist/user/check  -> { blocked, reason }
 *   POST /api/v1/admin/blocklist             -> entry
 *   DELETE /api/v1/admin/blocklist/:id       -> {}
 *   POST /api/v1/ingest                      -> 200 ALLOW | 403 BLOCK
 *   POST /api/v1/ingest/batch                -> { events: [...] }
 *   GET  /api/v1/events/:id/decision         -> { verdict, reason }
 *   POST /api/v1/proxy                       -> echo
 *   GET  /health                             -> { status: 'ok' }
 *
 * Malicious traffic is identified by a literal `<script` or `DROP TABLE`
 * inside the request envelope, which is exactly what the demo apps send.
 */
import http from 'node:http';

const PORT = Number(process.argv[2] ?? process.env.PORT ?? 19000);
const ENV_ID = 'f5256970-7c07-78c5-3a85-203022e59a95';

const SPEC = JSON.stringify({
  openapi: '3.0.0',
  paths: {
    '/': { get: {} },
    '/api/todos': {
      get: { parameters: [{ in: 'query', name: 'cursor', required: false }] },
      post: {
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['text'],
                properties: { text: { type: 'string' } },
              },
            },
          },
        },
      },
    },
  },
});

const blockedIps = new Set();
const blockedUsers = new Set();
let nextEntryId = 1;

function json(res, status, body, headers = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json',
    'content-length': Buffer.byteLength(payload),
    ...headers,
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function verdictFor(bodyText) {
  const malicious = /<script|drop\s+table/i.test(bodyText);
  return malicious
    ? { status: 403, verdict: 'BLOCK', anomaly_score: 0.99, reason: 'suspicious_payload' }
    : { status: 200, verdict: 'ALLOW', anomaly_score: 0.01, reason: 'clean' };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = (req.method ?? 'GET').toUpperCase();
  const body = method === 'POST' || method === 'PUT' || method === 'PATCH' ? await readBody(req) : '';

  if (method === 'GET' && path === '/health') return json(res, 200, { status: 'ok' });
  if (method === 'GET' && path === '/api/v1/me') return json(res, 200, { environment_id: ENV_ID });
  if (method === 'GET' && path === '/api/v1/spec') return json(res, 200, { spec: SPEC });

  if (path === '/api/v1/admin/blocklist' && method === 'GET') return json(res, 200, []);
  if (path === '/api/v1/admin/blocklist' && method === 'POST') {
    let parsed = {};
    try { parsed = JSON.parse(body); } catch { /* ignore */ }
    return json(res, 200, {
      id: `entry-${nextEntryId++}`,
      type: parsed.type ?? 'ip',
      value: parsed.value ?? '',
      reason: parsed.reason ?? '',
      environment_id: parsed.environment_id ?? ENV_ID,
      blocked_at: new Date().toISOString(),
      expires_at: null,
    });
  }
  if (method === 'DELETE' && path.startsWith('/api/v1/admin/blocklist/')) return json(res, 200, {});
  if (method === 'GET' && path === '/api/v1/admin/blocklist/ip/check') {
    const ip = url.searchParams.get('ip') ?? '';
    return json(res, 200, { blocked: blockedIps.has(ip), reason: blockedIps.has(ip) ? 'mock_block' : '' });
  }
  if (method === 'GET' && path === '/api/v1/admin/blocklist/user/check') {
    const user = url.searchParams.get('user_id') ?? '';
    return json(res, 200, { blocked: blockedUsers.has(user), reason: blockedUsers.has(user) ? 'mock_block' : '' });
  }

  if (method === 'POST' && path === '/api/v1/ingest') {
    const verdict = verdictFor(body);
    if (verdict.verdict === 'BLOCK') {
      // Mirror the gateway: learn the offending IP so the next call is
      // short-circuited by the blocklist check.
      try {
        const env = JSON.parse(body);
        const ip = env?.metadata?.client_ip;
        if (ip) blockedIps.add(ip);
      } catch { /* ignore */ }
      return json(res, 403, {
        event_id: `evt-${Date.now()}`,
        verdict: verdict.verdict,
        anomaly_score: verdict.anomaly_score,
        reason: verdict.reason,
      }, { 'x-argos-verdict': 'BLOCK' });
    }
    return json(res, 200, {
      event_id: `evt-${Date.now()}`,
      verdict: verdict.verdict,
      anomaly_score: verdict.anomaly_score,
      payload: { event_type: 'http_request' },
    });
  }

  if (method === 'POST' && path === '/api/v1/ingest/batch') {
    let events = [];
    try { events = JSON.parse(body).events ?? []; } catch { /* ignore */ }
    const out = events.map((event, i) => {
      const text = JSON.stringify(event);
      const blocked = /<script|drop\s+table/i.test(text);
      return {
        event_id: `evt-batch-${i}-${Date.now()}`,
        verdict: blocked ? 'BLOCK' : 'ALLOW',
        anomaly_score: blocked ? 0.9 : 0.01,
        payload: { event_type: 'http_request' },
      };
    });
    return json(res, 200, { events: out });
  }

  const decision = path.match(/^\/api\/v1\/events\/([^/]+)\/decision$/);
  if (method === 'GET' && decision) {
    return json(res, 200, { verdict: 'ALLOW', reason: 'clean', event_id: decodeURIComponent(decision[1]) });
  }

  if (method === 'POST' && path === '/api/v1/proxy') return json(res, 200, { status: 200, body: { echoed: true } });

  return json(res, 404, { error: 'not_found', path });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[mock-argos] listening on http://127.0.0.1:${PORT}`);
});
