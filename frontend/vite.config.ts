/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // Em desenvolvimento, /api vai para o backend local. Assim o front nunca conhece chaves.
    proxy: { '/api': 'http://localhost:3000' },
  },
  test: {
    // Navegador simulado (jsdom), para testar as telas como uma pessoa usaria.
    environment: 'jsdom',
    setupFiles: ['./src/testes/preparar.ts'],
  },
});
