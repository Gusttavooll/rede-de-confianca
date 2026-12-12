// Conexão com o PostgreSQL (Neon) usada pela API.
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema/index.js';

export function criarDb(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL não configurada. Copie .env.example para .env e preencha.');
  }
  // Pool: reaproveita conexões em vez de abrir uma nova a cada requisição.
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 5 });
  return { db: drizzle(pool, { schema }), pool };
}

export type Db = ReturnType<typeof criarDb>['db'];
