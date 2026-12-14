import express from 'express';
const app = express();
app.get('/hello', (req, res) => res.json({ ok: true }));
export default app;
