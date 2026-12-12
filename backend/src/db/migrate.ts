// Aplica no banco do DATABASE_URL as migrations que ainda não rodaram.
// Uso: npm run db:migrate (a partir da raiz). Rodar de novo é seguro: o que já foi aplicado é pulado.
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { resolve } from 'node:path';
import { criarDb } from './client.js';

// O npm roda os scripts do workspace com a pasta backend/ como diretório atual.
const pastaMigrations = resolve(process.cwd(), 'drizzle');

const { db, pool } = criarDb();
try {
  await migrate(db, { migrationsFolder: pastaMigrations });
  console.log('Migrations aplicadas.');
} finally {
  await pool.end();
}
