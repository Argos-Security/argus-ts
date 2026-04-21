import { argosClient } from './src/client';

const client = new argosClient({
  apiKey: 'jidar_env_491b41bcc413856f9429c22e6371adea',
  baseURL: 'http://localhost:7656'
});

async function test() {
  const event = await client.ingest(
    { event_type: 'request', path: '/test', user_id: 'ts-test', ip_address: '127.0.0.1' },
    { externalID: 'ts-test' }
  );

  console.log('Event ID:', event.ID);
  console.log('Verdict:', event.verdict);
  console.log('Anomaly Score:', event.anomaly_score);
}

test();