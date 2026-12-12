import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { iniciarApi, type Api } from './api/helpers.js';

let api: Api;
beforeEach(async () => {
  api = await iniciarApi();
});
afterEach(async () => {
  await api.fechar();
});

describe('GET /health', () => {
  it('responde ok', async () => {
    const res = await api.chamar('GET', '/health');
    expect(res.status).toBe(200);
    expect(res.corpo).toEqual({ status: 'ok' });
  });
});

describe('erros da API', () => {
  it('rota inexistente devolve 404 em JSON', async () => {
    const res = await api.chamar('GET', '/api/nao-existe');
    expect(res.status).toBe(404);
    expect(res.corpo.erro).toBeTypeOf('string');
  });

  it('JSON malformado devolve 400 sem derrubar o servidor', async () => {
    const res = await api.chamar('POST', '/api/qualquer', { corpoBruto: '{"mensagem": ' });
    expect(res.status).toBe(400);
    expect(res.corpo.erro).toMatch(/JSON/);

    const depois = await api.chamar('GET', '/health');
    expect(depois.status).toBe(200);
  });
});
