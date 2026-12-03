import express from 'express';
import { ArgosClient, createExpressMiddleware } from '@argossecops/argos-sdk';

const todos = [
  { id: 1, text: 'Learn JS', completed: false },
  { id: 2, text: 'Integrate Argos', completed: true },
];
let nextId = 3;

const apiKey = process.env.ARGOS_API_KEY ?? 'argus_env_local_test';
// Point the SDK at the local mock gateway in CI; a real deployment
// leaves ARGOS_BASE_URL unset and uses the default API host.
const client = new ArgosClient({
  apiKey,
  ...(process.env.ARGOS_BASE_URL ? { baseURL: process.env.ARGOS_BASE_URL } : {}),
  // The local mock gateway is reached through localhost, so trust it to
  // supply X-Forwarded-For (the block test uses a unique RFC5737 IP).
  trustedProxies: ['127.0.0.1', '::1'],
});

const app = express();
app.use(express.json());
app.use(createExpressMiddleware(client, { mode: 'sync' }));

app.get('/', (_req, res) => res.json({ ok: true, framework: 'express-js' }));
app.get('/api/todos', (_req, res) => res.json(todos));
app.post('/api/todos', (req, res) => {
  const todo = { id: nextId++, text: req.body?.text || '', completed: false };
  todos.push(todo);
  res.json(todo);
});

const port = Number(process.env.PORT || 18201);
app.listen(port, () => console.log(`[js-express] http://localhost:${port}`));
