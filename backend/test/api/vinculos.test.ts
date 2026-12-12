import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { iniciarApi, type Api } from './helpers.js';

let api: Api;
let maria: { token: string; id: string };
let ana: { token: string; id: string };

beforeEach(async () => {
  api = await iniciarApi();
  maria = await api.criarConta('protegido', 'maria@exemplo.com', 'Maria');
  ana = await api.criarConta('guardiao', 'ana@exemplo.com', 'Ana');
});
afterEach(async () => {
  await api.fechar();
});

describe('vínculo protegido → guardião', () => {
  it('a pessoa protegida escolhe o guardião e os dois enxergam o vínculo', async () => {
    const criado = await api.chamar('POST', '/api/vinculos', { token: maria.token, corpo: { emailGuardiao: 'Ana@exemplo.com' } });
    expect(criado.status).toBe(201);
    expect(criado.corpo.guardiao).toMatchObject({ nome: 'Ana', email: 'ana@exemplo.com' });

    const visaoMaria = await api.chamar('GET', '/api/vinculos', { token: maria.token });
    expect(visaoMaria.corpo.guardiao).toMatchObject({ id: ana.id });

    const visaoAna = await api.chamar('GET', '/api/vinculos', { token: ana.token });
    expect(visaoAna.corpo.protegidos).toEqual([{ id: maria.id, nome: 'Maria', email: 'maria@exemplo.com' }]);
  });

  it('o guardião NÃO pode se vincular sozinho a alguém (403)', async () => {
    const res = await api.chamar('POST', '/api/vinculos', { token: ana.token, corpo: { emailGuardiao: 'ana@exemplo.com' } });
    expect(res.status).toBe(403);
  });

  it('recusa um segundo guardião com 409', async () => {
    await api.criarConta('guardiao', 'carlos@exemplo.com');
    await api.chamar('POST', '/api/vinculos', { token: maria.token, corpo: { emailGuardiao: 'ana@exemplo.com' } });

    const res = await api.chamar('POST', '/api/vinculos', { token: maria.token, corpo: { emailGuardiao: 'carlos@exemplo.com' } });
    expect(res.status).toBe(409);
  });

  it('guardião inexistente devolve 404', async () => {
    const res = await api.chamar('POST', '/api/vinculos', { token: maria.token, corpo: { emailGuardiao: 'ninguem@exemplo.com' } });
    expect(res.status).toBe(404);
  });

  it('a pessoa protegida pode remover o vínculo e escolher outro guardião', async () => {
    await api.criarConta('guardiao', 'carlos@exemplo.com', 'Carlos');
    await api.chamar('POST', '/api/vinculos', { token: maria.token, corpo: { emailGuardiao: 'ana@exemplo.com' } });

    const removido = await api.chamar('DELETE', '/api/vinculos', { token: maria.token });
    expect(removido.status).toBe(204);

    const novo = await api.chamar('POST', '/api/vinculos', { token: maria.token, corpo: { emailGuardiao: 'carlos@exemplo.com' } });
    expect(novo.status).toBe(201);
    const visaoAna = await api.chamar('GET', '/api/vinculos', { token: ana.token });
    expect(visaoAna.corpo.protegidos).toEqual([]);
  });

  it('sem guardião, a pessoa protegida vê guardiao null', async () => {
    const res = await api.chamar('GET', '/api/vinculos', { token: maria.token });
    expect(res.status).toBe(200);
    expect(res.corpo.guardiao).toBeNull();
  });
});
