import Fastify from 'fastify';
import { ArgosClient, argusFastify } from '@argossecops/argos-sdk';

interface Todo { id: number; text: string; completed: boolean; }

const todos: Todo[] = [
  { id: 1, text: 'Learn TS', completed: false },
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

const app = Fastify({ logger: false });

await app.register(argusFastify, { client, mode: 'sync' });

app.get('/', async () => ({ ok: true, framework: 'fastify' }));
app.get('/api/todos', async () => todos);
app.post('/api/todos', async (req) => {
  const text = (req.body as any)?.text ?? '';
  const todo = { id: nextId++, text, completed: false };
  todos.push(todo);
  return todo;
});

const port = Number(process.env.PORT ?? 18102);
await app.listen({ host: '0.0.0.0', port });
console.log(`[fastify] http://localhost:${port}`);
