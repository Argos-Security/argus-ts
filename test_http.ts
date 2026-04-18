import http from 'http';
import { JidarClient } from './src/client';

const PORT = 3010;
const client = new JidarClient({
  apiKey: 'jidar_env_491b41bcc413856f9429c22e6371adea',
  baseURL: 'http://localhost:7656'
});

const routes: Record<string, (url: URL, body?: any) => any> = {
  '/health': () => ({ status: 'ok' }),
  '/search': (u) => ({ query: u.searchParams.get('q') || '', results: [] }),
  '/login': (u, b) => ({ user: b?.username }),
  '/file': (u) => ({ path: u.searchParams.get('path') || '' }),
  '/comment': (u, b) => ({ comment: b?.content }),
  '/ping': (u) => ({ host: u.searchParams.get('host') || '' }),
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const path = url.pathname;
  
  let body = '';
  req.on('data', chunk => body += chunk);
  req.on('end', () => {
    let data = null;
    if (body) {
      try { data = JSON.parse(body); } catch { data = {}; }
    }
    
    const handler = routes[path];
    let result = { error: 'not found' };
    
    if (handler) {
      result = handler(url, data);
    }
    
    client.queueEvent({
      event_type: req.method.toLowerCase(),
      path: path,
      user_id: 'anonymous',
      ip_address: '127.0.0.1',
      status: 'success',
    }, { source: 'test-ts' });
    
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'X-Jidar-Verdict': 'allow',
      'X-Jidar-Reason': 'async'
    });
    res.end(JSON.stringify(result));
  });
});

server.listen(PORT, () => console.log(`TypeScript HTTP server on port ${PORT}`));