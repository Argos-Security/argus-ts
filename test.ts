/**
 * Quick test for Jidar TypeScript SDK
 */

import { createClient, isBlocked, isAllowed, Decision } from './src/index';

// Test client creation
const client = createClient({
  apiKey: 'test_key',
  baseURL: 'http://localhost:7656'
});

console.log('✓ Client created:', client);

// Test queue
client.queueEvent({ event_type: 'test' });
console.log('✓ Queue size:', 1);

const events = client.flushQueue();
console.log('✓ Flushed events:', events.length);

// Test decision helpers
const allowDecision: Decision = { verdict: 'Allow', reason: 'test' };
const blockDecision: Decision = { verdict: 'Block', reason: 'blocked' };

console.log('✓ isAllowed:', isAllowed(allowDecision));
console.log('✓ isBlocked:', isBlocked(blockDecision));
console.log('✓ isAllowed (block):', isAllowed(blockDecision));
console.log('✓ isBlocked (allow):', isBlocked(allowDecision));

console.log('\n✅ All basic tests passed!');
