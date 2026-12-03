#!/usr/bin/env node
/**
 * Quick start used in README.md. Requires the mock gateway:
 *
 *   node scripts/mock-argos.mjs 19000 &
 *   node examples/quickstart.mjs
 *
 * Runs against the built package (`dist/`).
 */
import { ArgosClient } from '../dist/index.js';

const baseURL = process.env.ARGOS_BASE_URL ?? 'http://127.0.0.1:19000';

const client = new ArgosClient({
  apiKey: process.env.ARGOS_API_KEY ?? 'argus_env_local_quickstart',
  baseURL,
  autoBlockOnBlock: true,
  queueSize: 0,
});

await client.initialize();
console.log('environmentId:', client.getEnvironmentId());

const allowed = await client.ingest({ event_type: 'login', user_id: 'user_123' }, {
  client_ip: '203.0.113.10',
});
console.log('benign verdict:', allowed.verdict, 'anomaly:', allowed.anomalyScore);

const blocked = await client.ingest({ event_type: 'search', user_id: 'user_123', query: '<script>alert(1)</script>' }, {
  client_ip: '198.51.100.77',
});
console.log('malicious verdict:', blocked.verdict, 'anomaly:', blocked.anomalyScore);

// autoBlockOnBlock wrote the IP into the local TTL cache.
const access = await client.isBlocked('198.51.100.77');
console.log('isBlocked(198.51.100.77):', access.blocked, access.reason);

console.log('health:', await client.healthCheck());
client.close();
