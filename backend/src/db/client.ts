// Conexão com o PostgreSQL (Neon) usada pela API.
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema/index.js';

export function criarDb(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL não configurada. Copie .env.example para .env e preencha.');
  }
  // Pool: reaproveita conexões em vez de abrir uma nova a cada requisição.
  // Limites do lado do cliente (funcionam também pelo pooler do Neon): nenhuma consulta ou tentativa
  // de conexão fica pendurada para sempre; a requisição falha com erro e o servidor segue no ar.
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 5, connectionTimeoutMillis: 10_000, query_timeout: 10_000 });
  return { db: drizzle(pool, { schema }), pool };
}
