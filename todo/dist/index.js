"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const path_1 = __importDefault(require("path"));
const argos_sdk_1 = require("argos-sdk");
const app = (0, express_1.default)();
const port = 3001;
let todos = [
    { id: 1, text: 'Learn Express', completed: false },
    { id: 2, text: 'Build todo app', completed: true },
];
let nextId = 3;
const argusClient = new argos_sdk_1.ArgosClient({ apiKey: process.env.ARGUS_API_KEY || 'test-api-key' });
const argusMiddleware = (0, argos_sdk_1.createExpressMiddleware)(argusClient, { mode: 'async' });
app.use(express_1.default.json());
app.use(argusMiddleware);
const publicPath = path_1.default.join(__dirname, '..', 'public');
app.use(express_1.default.static(publicPath));
app.get('/api/todos', (req, res) => {
    res.json(todos);
});
app.post('/api/todos', (req, res) => {
    const { text } = req.body;
    const todo = { id: nextId++, text, completed: false };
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
    }
    else {
        res.status(404).json({ error: 'Not found' });
    }
});
app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
});
