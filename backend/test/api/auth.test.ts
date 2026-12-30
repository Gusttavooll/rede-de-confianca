import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { protegido } from '../../src/db/schema/index.js';
import { LIMITE_ENTRADAS_POR_MINUTO } from '../../src/rotas/auth.js';
import { iniciarApi, type Api } from './helpers.js';

let api: Api;
beforeEach(async () => {
  api = await iniciarApi();
});
afterEach(async () => {
  await api.fechar();
});

const maria = { perfil: 'protegido', nome: 'Maria', email: 'Maria@Exemplo.com ', senha: 'senha-segura-1' };

describe('POST /api/auth/cadastro', () => {
  it('cria a conta, devolve token e guarda o e-mail em minúsculas', async () => {
    const res = await api.chamar('POST', '/api/auth/cadastro', { corpo: maria });

    expect(res.status).toBe(201);
    expect(res.corpo.token).toBeTypeOf('string');
    expect(res.corpo.usuario).toMatchObject({ nome: 'Maria', email: 'maria@exemplo.com', perfil: 'protegido' });
    expect(res.corpo.usuario).not.toHaveProperty('senhaHash');
  });

  it('nunca guarda a senha em texto puro', async () => {
    await api.chamar('POST', '/api/auth/cadastro', { corpo: maria });
    const [conta] = await api.db.select().from(protegido).where(eq(protegido.email, 'maria@exemplo.com'));

    expect(conta!.senhaHash).not.toContain(maria.senha);
    expect(conta!.senhaHash).toMatch(/^scrypt\$/);
  });

  it('recusa e-mail já cadastrado com 409', async () => {
    await api.chamar('POST', '/api/auth/cadastro', { corpo: maria });
    const res = await api.chamar('POST', '/api/auth/cadastro', { corpo: { ...maria, email: 'maria@exemplo.com' } });
    expect(res.status).toBe(409);
  });

  it('recusa dados inválidos com 400 dizendo cada campo com problema', async () => {
    const res = await api.chamar('POST', '/api/auth/cadastro', {
      corpo: { perfil: 'admin', nome: 'M', email: 'nao-e-email', senha: '123' },
    });

    expect(res.status).toBe(400);
    const campos = (res.corpo.detalhes as { campo: string }[]).map((d) => d.campo).sort();
    expect(campos).toEqual(['email', 'nome', 'perfil', 'senha']);
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await api.chamar('POST', '/api/auth/cadastro', { corpo: maria });
  });

  it('entra com e-mail e senha corretos', async () => {
    const res = await api.chamar('POST', '/api/auth/login', {
      corpo: { perfil: 'protegido', email: 'MARIA@exemplo.com', senha: maria.senha },
    });
    expect(res.status).toBe(200);
    expect(res.corpo.token).toBeTypeOf('string');
  });

  it('CTA-03: o login vale 7 dias', async () => {
    const res = await api.chamar('POST', '/api/auth/login', {
      corpo: { perfil: 'protegido', email: maria.email, senha: maria.senha },
    });
    const carga: unknown = JSON.parse(Buffer.from(String(res.corpo.token).split('.')[1] ?? '', 'base64url').toString('utf8'));
    expect(carga).toMatchObject({ iat: expect.any(Number), exp: expect.any(Number) });
    const { iat, exp } = carga as { iat: number; exp: number };
    // A biblioteca lê o relógio uma vez para cada campo: se o segundo virar no meio, a diferença tem 1 s a mais.
    const seteDias = 7 * 24 * 60 * 60;
    expect([seteDias, seteDias + 1]).toContain(exp - iat);
  });

  it('senha errada e e-mail inexistente dão a mesma resposta 401', async () => {
    const senhaErrada = await api.chamar('POST', '/api/auth/login', {
      corpo: { perfil: 'protegido', email: 'maria@exemplo.com', senha: 'errada-123' },
    });
    const emailInexistente = await api.chamar('POST', '/api/auth/login', {
      corpo: { perfil: 'protegido', email: 'ninguem@exemplo.com', senha: 'errada-123' },
    });

    expect(senhaErrada.status).toBe(401);
    expect(emailInexistente.status).toBe(401);
    expect(senhaErrada.corpo).toEqual(emailInexistente.corpo);
  });

  it('não entra com o perfil errado', async () => {
    const res = await api.chamar('POST', '/api/auth/login', {
      corpo: { perfil: 'guardiao', email: 'maria@exemplo.com', senha: maria.senha },
    });
    expect(res.status).toBe(401);
  });
});

describe('GET /api/auth/eu', () => {
  it('devolve a conta do token', async () => {
    const cadastro = await api.chamar('POST', '/api/auth/cadastro', { corpo: maria });
    const res = await api.chamar('GET', '/api/auth/eu', { token: cadastro.corpo.token as string });

    expect(res.status).toBe(200);
    expect(res.corpo.usuario).toMatchObject({ email: 'maria@exemplo.com', perfil: 'protegido' });
  });

  it('sem token devolve 401', async () => {
    const res = await api.chamar('GET', '/api/auth/eu');
    expect(res.status).toBe(401);
  });

  it('token alterado devolve 401', async () => {
    const cadastro = await api.chamar('POST', '/api/auth/cadastro', { corpo: maria });
    const token = cadastro.corpo.token as string;
    const alterado = token.slice(0, -3) + (token.endsWith('aaa') ? 'bbb' : 'aaa');

    const res = await api.chamar('GET', '/api/auth/eu', { token: alterado });
    expect(res.status).toBe(401);
  });
});

describe('limite de tentativas no cadastro e no login', () => {
  it('depois de muitas tentativas seguidas responde 429, com mensagem clara', async () => {
    let ultimo = 0;
    for (let i = 0; i <= LIMITE_ENTRADAS_POR_MINUTO; i++) {
      const res = await api.chamar('POST', '/api/auth/login', {
        corpo: { perfil: 'protegido', email: 'ninguem@exemplo.com', senha: 'x' },
      });
      ultimo = res.status;
    }
    expect(ultimo).toBe(429);
  }, 120_000);
});
