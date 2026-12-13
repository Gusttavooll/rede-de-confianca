import { describe, expect, it } from 'vitest';
import { analisadorProvisorio } from '../../agent/analisador-provisorio.js';
import { classificacaoSchema } from '../../agent/classificacao.js';

const analisar = (mensagem: string) => analisadorProvisorio({ mensagem, contato: null });

describe('analisador provisório (palavras-chave)', () => {
  it('classifica o golpe do falso parente como risco alto', async () => {
    const c = await analisar(
      'Oi mãe, troquei de número. Preciso de um pix urgente de R$ 1.250,50 pra pagar um boleto hoje ainda',
    );
    expect(c.nivel_risco).toBe('alto');
    expect(c.desculpa).toBe('troquei de número');
    expect(c.valor_pedido).toBe(1250.5);
    expect(c.sinais).toEqual(
      expect.arrayContaining(['diz que trocou de número', 'pede dinheiro ou transferência', 'cria urgência']),
    );
  });

  it('classifica a falsa central do banco', async () => {
    const c = await analisar('Recebi uma ligação da central do banco dizendo que minha conta foi bloqueada e pediram o código');
    expect(c.canal).toBe('ligacao');
    expect(c.nivel_risco).toBe('alto');
    expect(c.desculpa).toBe('problema na conta do banco');
  });

  it('mensagem comum fica com risco baixo e sem valor', async () => {
    const c = await analisar('Bom dia vó, tudo bem? Domingo vamos almoçar aí');
    expect(c.nivel_risco).toBe('baixo');
    expect(c.valor_pedido).toBeNull();
    expect(c.sinais).toEqual([]);
  });

  it.each([
    ['me manda R$ 1250', 1250],
    ['me manda R$ 1.250', 1250],
    ['me manda R$ 1250,50', 1250.5],
    ['me manda R$ 1.250,50', 1250.5],
    ['me manda R$50', 50],
  ])('lê o valor inteiro em "%s"', async (mensagem, esperado) => {
    expect((await analisar(mensagem)).valor_pedido).toBe(esperado);
  });

  it('valor que não cabe no banco vira null em vez de quebrar a gravação', async () => {
    expect((await analisar('me manda R$ 10.000.000.000')).valor_pedido).toBeNull();
  });

  it('sempre devolve o contrato do structured output', async () => {
    const c = await analisar('qualquer texto');
    expect(classificacaoSchema.safeParse(c).success).toBe(true);
  });
});
