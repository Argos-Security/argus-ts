import Koa from 'koa';
import Router from '@koa/router';
import { bodyParser } from '@koa/bodyparser';
import { ArgosClient, createKoaMiddleware } from '@argossecops/argos-sdk';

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

const app = new Koa();
app.use(bodyParser());
app.use(createKoaMiddleware({ client, mode: 'sync' }));

const router = new Router();
router.get('/', (ctx) => { ctx.body = { ok: true, framework: 'koa' }; });
router.get('/api/todos', (ctx) => { ctx.body = todos; });
router.post('/api/todos', (ctx) => {
  const text = ((ctx.request.body ?? {}) as any).text ?? '';
  const todo = { id: nextId++, text, completed: false };
  todos.push(todo);
  ctx.body = todo;
});
app.use(router.routes()).use(router.allowedMethods());

const port = Number(process.env.PORT ?? 18103);
app.listen(port, () => console.log(`[koa] http://localhost:${port}`));
