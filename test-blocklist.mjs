import { JidarClient } from './dist/client.js';

const client = new JidarClient({
  apiKey: 'jidar_env_abe8c6e7542cf37b156cbca333c1d190f11bedd031e567aa0bbf091718d0526c',
  baseURL: 'http://localhost:7656'
});

// Test blocked IP
const result1 = await client.isBlocked('6.6.6.6');
console.log('IP 6.6.6.6 blocked:', result1);

// Test non-blocked IP  
const result2 = await client.isBlocked('7.7.7.7');
console.log('IP 7.7.7.7 blocked:', result2);
