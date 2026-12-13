import { describe, expect, it, vi } from 'vitest';
import { PADROES, consultar_padroes_golpe } from '../../agent/tools/consultar_padroes_golpe.js';

async function ids(texto: string) {
  const r = await consultar_padroes_golpe.execute({ texto });
  if (!r.ok) throw new Error(r.erro);
  return (r.padroes as { id: string }[]).map((p) => p.id);
}

describe('consultar_padroes_golpe', () => {
  it.each([
    ['Oi mãe, troquei de número, salva esse', 'falso_parente'],
    ['Aqui é da central do banco, sua conta foi bloqueada', 'falsa_central'],
    ['Me passa o código que chegou no seu celular', 'pedido_codigo'],
    ['Seu neto sofreu um acidente e está no hospital', 'urgencia_emergencia'],
    ['Parabéns, você foi sorteado! Pague a taxa de liberação', 'premio_falso'],
    ['Sua encomenda está retida nos Correios', 'cobranca_falsa'],
    ['Lucro garantido, dobre seu dinheiro com cripto', 'investimento_milagroso'],
    ['Fiz um pix errado pra você, devolve por favor', 'pix_errado'],
  ])('reconhece "%s" como %s', async (texto, esperado) => {
    expect(await ids(texto)).toContain(esperado);
  });

  it('cada padrão encontrado diz como confirmar com segurança', async () => {
    const r = await consultar_padroes_golpe.execute({ texto: 'troquei de número' });
    expect(r).toMatchObject({ ok: true, total: 1 });
    expect(JSON.stringify(r)).toMatch(/Ligue para o número ANTIGO/);
  });

  it('conversa comum não bate com nenhum padrão', async () => {
    expect(await ids('Bom dia vó! Domingo a gente almoça aí, tá?')).toEqual([]);
  });

  it('erro interno vira ok: false, sem lançar exceção', async () => {
    const espiao = vi.spyOn(PADROES[0]!.indicios, 'test').mockImplementation(() => {
      throw new Error('falha simulada');
    });
    try {
      expect(await consultar_padroes_golpe.execute({ texto: 'oi' })).toEqual({ ok: false, erro: 'falha ao comparar com os padrões' });
    } finally {
      espiao.mockRestore();
    }
  });

  it('a orientação do "Pix por engano" não manda fazer um Pix novo', async () => {
    const r = JSON.stringify(await consultar_padroes_golpe.execute({ texto: 'fiz um pix errado pra você' }));
    expect(r).toMatch(/Não faça um Pix novo/);
    expect(r).not.toMatch(/MED/);
  });

  it('argumento inválido devolve ok: false em vez de lançar erro', async () => {
    expect(await consultar_padroes_golpe.execute({ texto: '' })).toMatchObject({ ok: false });
    expect(await consultar_padroes_golpe.execute({ texto: 'x'.repeat(5001) })).toMatchObject({ ok: false });
    expect(await consultar_padroes_golpe.execute(undefined)).toMatchObject({ ok: false });
  });
});
