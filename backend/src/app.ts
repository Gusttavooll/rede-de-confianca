import express from 'express';

// Esqueleto da API. As rotas do produto entram aqui a partir do dia do backend.
export function createApp() {
  const app = express();
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}
