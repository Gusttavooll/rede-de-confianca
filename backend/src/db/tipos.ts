// Tipo do banco aceito pela API: serve tanto para o Neon (node-postgres) quanto para o PGlite dos testes.
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type * as schema from './schema/index.js';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

// Código de erro do PostgreSQL (ex.: '23505' = valor duplicado). O Drizzle embrulha o erro em "cause".
export function codigoErroPg(erro: unknown): string | undefined {
  if (typeof erro !== 'object' || erro === null) return undefined;
  if ('code' in erro && typeof erro.code === 'string') return erro.code;
  return 'cause' in erro ? codigoErroPg(erro.cause) : undefined;
}

export const ERRO_PG_UNICO = '23505';
