// Função da Vercel que roda a API (ver vercel.json e docs/adr/0001-stack.md).
// Todas as chamadas /api/* chegam aqui; o Express decide a rota pelo endereço original.
// Importa o backend JÁ compilado (backend/dist), gerado no build do deploy.
import { montarApp } from '../backend/dist/src/montar.js';

const { app } = montarApp();

export default app;
