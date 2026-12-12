import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Subir o PGlite e rodar as migrations leva alguns segundos na primeira vez.
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
