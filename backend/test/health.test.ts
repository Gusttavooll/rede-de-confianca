import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('erro inesperado devolve 500 genérico e o log não leva e-mail nem hash de senha', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await api.derrubarBanco();

    const res = await api.chamar('POST', '/api/auth/cadastro', {
      corpo: { perfil: 'protegido', nome: 'Maria', email: 'maria@exemplo.com', senha: 'senha-segura-1' },
    });

    expect(res.status).toBe(500);
    expect(res.corpo).toEqual({ erro: 'Erro interno. Tente de novo em instantes.' });
    const registrado = JSON.stringify(log.mock.calls);
    expect(registrado).toContain('POST /api/auth/cadastro');
    expect(registrado).not.toContain('maria@exemplo.com');
    expect(registrado).not.toContain('scrypt$');
    log.mockRestore();
  });

  it('JSON malformado devolve 400 sem derrubar o servidor', async () => {
    const res = await api.chamar('POST', '/api/qualquer', { corpoBruto: '{"mensagem": ' });
    expect(res.status).toBe(400);
    expect(res.corpo.erro).toMatch(/JSON/);

    const depois = await api.chamar('GET', '/health');
    expect(depois.status).toBe(200);
  });
});
