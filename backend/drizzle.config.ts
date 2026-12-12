// Configuração do drizzle-kit: gera os arquivos de migration (SQL) a partir do schema.
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './drizzle',
});
