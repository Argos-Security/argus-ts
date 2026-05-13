import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createExpressMiddleware } from 'argos-sdk';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface Todo {
  id: number;
  text: string;
  completed: boolean;
}

const app = express();
const port = 3001;
let todos: Todo[] = [
  { id: 1, text: 'Learn Express', completed: false },
  { id: 2, text: 'Build todo app', completed: true },
];
let nextId = 3;

const apiKey = 'argus_env_b814279536d6fe631e94105ec008adee';

if (!apiKey) {
  throw new Error('ARGUS_API_KEY environment variable is required');
}

import('argos-sdk').then(({ createClient: createArgosClient }) => {
  createArgosClient({
    apiKey,
    baseURL: 'http://localhost:7656',
    autoBlockOnBlock: true,
  }).then(argosClient => {
    const argosMiddleware = createExpressMiddleware(argosClient, {
      mode: 'sync',
      includeHeaders: true,
      includeBody: true,
      excludePaths: ['/health', '/metrics'],
      checkBlocklist: true,
    });

    app.use(express.json());
    app.use(argosMiddleware);
    const publicPath = path.join(__dirname, '..', 'public');
    app.use(express.static(publicPath));

    app.get('/api/todos', (req, res) => {
      res.json(todos);
    });

    app.post('/api/todos', (req, res) => {
      const { text } = req.body;
      const todo: Todo = { id: nextId++, text, completed: false };
      todos.push(todo);
      res.json(todo);
    });

    app.delete('/api/todos/:id', (req, res) => {
      const id = parseInt(req.params.id);
      todos = todos.filter(t => t.id !== id);
      res.json({ success: true });
    });

    app.patch('/api/todos/:id', (req, res) => {
      const id = parseInt(req.params.id);
      const { completed } = req.body;
      const todo = todos.find(t => t.id === id);
      if (todo) {
        todo.completed = completed;
        res.json(todo);
      } else {
        res.status(404).json({ error: 'Not found' });
      }
    });

    app.listen(port, () => {
      console.log(`Server running on http://localhost:${port}`);
    });
  });
});
