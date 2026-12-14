import express from 'express';
import type { Analisador } from '../agent/classificacao.js';
import type { Db } from './db/tipos.js';
import { tratarErros } from './erros.js';
import { rotasAlertas } from './rotas/alertas.js';
import { rotasAuth } from './rotas/auth.js';
import { rotasLinks } from './rotas/links.js';
import { rotasVinculos } from './rotas/vinculos.js';

// Tudo que a API precisa vem de fora ("injeção de dependências"):
// em produção, o banco do Neon e o analisador real; nos testes, o PGlite e analisadores falsos.
export type Dependencias = {
  db: Db;
  analisador: Analisador;
  segredoJwt: string;
};

export function createApp(deps: Dependencias) {
  const app = express();
  // No ar, a requisição passa pela Vercel e pelo balanceador do Render antes de chegar aqui.
  // Confia só no proxy imediato (o do Render). Os limites de uso contam por conta, não por IP.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  // Limite de tamanho: uma mensagem suspeita é texto curto; evita abuso com corpos enormes.
  app.use(express.json({ limit: '20kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const api = express.Router();
  api.use('/auth', rotasAuth(deps));
  api.use('/vinculos', rotasVinculos(deps));
  api.use('/alertas', rotasAlertas(deps));
  api.use('/links', rotasLinks(deps));
  app.use('/api', api);

  app.use('/api', (_req, res) => {
    res.status(404).json({ erro: 'Rota não encontrada.' });
  });
  app.use(tratarErros);

  return app;
}
