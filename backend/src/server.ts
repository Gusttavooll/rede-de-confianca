import { analisadorProvisorio } from '../agent/analisador-provisorio.js';
import { createApp } from './app.js';
import { criarDb } from './db/client.js';
import { lerConfig } from './config.js';

const config = lerConfig();
const { db } = criarDb(config.DATABASE_URL);

// O analisador provisório (palavras-chave) será trocado pelo agente com LLM.
createApp({ db, analisador: analisadorProvisorio, segredoJwt: config.JWT_SECRET }).listen(config.PORT, () => {
  console.log(`API ouvindo em http://localhost:${config.PORT}`);
});
