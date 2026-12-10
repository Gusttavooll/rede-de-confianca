import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // Em desenvolvimento, /api vai para o backend local. Assim o front nunca conhece chaves.
    proxy: { '/api': 'http://localhost:3000' },
  },
});
