// Conexão com o PostgreSQL (Neon) usada pela API.
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema/index.js';

export function criarDb(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL não configurada. Copie .env.example para .env e preencha.');
  }
  // Pool: reaproveita conexões em vez de abrir uma nova a cada requisição.
  // connectionTimeoutMillis: desiste de ABRIR conexão após 10 s (não há nada em andamento no banco).
  // Sem query_timeout de propósito: ele só desiste de esperar no cliente, sem cancelar o comando no
  // banco, e a conexão podia voltar ao pool no meio de uma transação (um COMMIT de outra requisição
  // confirmaria gravações de uma que falhou). O tempo da análise é limitado no agente (loop.ts).
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 5, connectionTimeoutMillis: 10_000 });
  return { db: drizzle(pool, { schema }), pool };
}
