// Monta a API de produção: lê a configuração, conecta no banco e escolhe o analisador.
// Usado pelo servidor normal (server.ts, que chama listen) e pela função da Vercel (api/index.js,
// que só exporta o app: a Vercel cuida de receber as requisições).
import { analisadorProvisorio } from '../agent/analisador-provisorio.js';
import type { Analisador } from '../agent/classificacao.js';
import { criarAgente } from '../agent/loop.js';
import { criarModelo } from '../agent/modelo.js';
import { criarTools } from '../agent/tools/index.js';
import { createApp } from './app.js';
import { lerConfig, type Config } from './config.js';
import { criarDb } from './db/client.js';

export function montarApp(): { app: ReturnType<typeof createApp>; config: Config } {
  const config = lerConfig();
  const { db } = criarDb(config.DATABASE_URL);

  let analisador: Analisador;
  if (config.LLM_PROVIDER && config.LLM_MODEL && config.LLM_API_KEY) {
    const modelo = criarModelo({ provedor: config.LLM_PROVIDER, modelo: config.LLM_MODEL, chave: config.LLM_API_KEY });
    analisador = criarAgente({ modelo, tools: criarTools(db) });
    console.log(`Agente de análise: ${config.LLM_PROVIDER} / ${config.LLM_MODEL}`);
  } else {
    // Só com NODE_ENV=development ou test (fora disso lerConfig exige o LLM).
    analisador = analisadorProvisorio;
    console.warn('ATENÇÃO: LLM não configurado no .env; usando a análise PROVISÓRIA por palavras-chave.');
  }

  return { app: createApp({ db, analisador, segredoJwt: config.JWT_SECRET }), config };
}
