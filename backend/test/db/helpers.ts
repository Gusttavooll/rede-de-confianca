// Banco de teste: PGlite é um PostgreSQL que roda dentro do Node, em memória.
// Cada teste ganha um banco novo, com as mesmas migrations que rodam no Neon.
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';
import * as schema from '../../src/db/schema/index.js';

const pastaMigrations = fileURLToPath(new URL('../../drizzle', import.meta.url));

export async function criarBancoDeTeste() {
  const cliente = new PGlite();
  const db = drizzle(cliente, { schema });
  await migrate(db, { migrationsFolder: pastaMigrations });
  return { db, cliente };
}

// Códigos de erro do PostgreSQL usados nos testes.
export const ERRO = {
  unico: '23505', // unique_violation
  check: '23514', // check_violation
  chaveEstrangeira: '23503', // foreign_key_violation
  valorInvalido: '22P02', // invalid_text_representation (ex.: valor fora do enum)
} as const;

// Espera que a operação falhe no banco com o código de erro informado.
export async function esperarErroDoBanco(operacao: Promise<unknown>, codigo: string) {
  const erro: unknown = await operacao.then(
    () => null,
    (e: unknown) => e,
  );
  expect(erro, 'a operação deveria ter sido recusada pelo banco').not.toBeNull();
  expect(codigoDoErro(erro)).toBe(codigo);
}

function codigoDoErro(erro: unknown): unknown {
  if (typeof erro !== 'object' || erro === null) return undefined;
  if ('code' in erro && erro.code) return erro.code;
  // O Drizzle embrulha o erro do driver em "cause".
  return 'cause' in erro ? codigoDoErro(erro.cause) : undefined;
}
