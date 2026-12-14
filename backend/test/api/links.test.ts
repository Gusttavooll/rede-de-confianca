import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analisadorProvisorio } from '../../agent/analisador-provisorio.js';
import type { Analisador } from '../../agent/classificacao.js';
import { extrairLinks, LIMITE_CONFERENCIAS_POR_MINUTO, MAX_LINKS } from '../../src/rotas/links.js';
import { iniciarApi, type Api } from './helpers.js';

let api: Api;
let maria: { token: string; id: string };

beforeEach(async () => {
  api = await iniciarApi();
  maria = await api.criarConta('protegido', 'maria@exemplo.com', 'Maria');
});
afterEach(async () => {
  await api.fechar();
});

type Resultado = { link: string; dominio?: string; valido: boolean; sinais: string[]; suspeito: boolean; oficial: string | null };
type Corpo = {
  resultados: Resultado[];
  suspeito: boolean;
  ignorados: number;
  todosOficiais: boolean;
  ia: { nivelRisco: string; sinais: string[] } | null;
  iaFalhou: boolean;
};

async function verificar(texto: unknown, token: string | undefined = maria.token) {
  const res = await api.chamar('POST', '/api/links/verificar', { token, corpo: { texto } });
  return { status: res.status, corpo: res.corpo as unknown as Corpo };
}

describe('POST /api/links/verificar', () => {
  it('link que imita banco: suspeito, com o motivo e o domínio de verdade', async () => {
    const { status, corpo } = await verificar('https://itau-atualizacao.xyz/login');
    expect(status).toBe(200);
    expect(corpo.suspeito).toBe(true);
    expect(corpo.resultados).toHaveLength(1);
    expect(corpo.resultados[0]).toMatchObject({ dominio: 'itau-atualizacao.xyz', valido: true, suspeito: true });
    expect(corpo.resultados[0]!.sinais.join(' ')).toMatch(/não é o site oficial/);
  });

  it('site oficial com https: sem sinais de perigo', async () => {
    const { corpo } = await verificar('https://www.itau.com.br');
    expect(corpo).toMatchObject({ suspeito: false, ignorados: 0 });
    expect(corpo.resultados[0]).toMatchObject({ dominio: 'www.itau.com.br', sinais: [] });
  });

  it('acha o link dentro de uma frase', async () => {
    const { corpo } = await verificar('Entra aqui pra ver: bit.ly/premio123.');
    expect(corpo.resultados).toEqual([expect.objectContaining({ link: 'bit.ly/premio123', dominio: 'bit.ly' })]);
    expect(corpo.suspeito).toBe(true);
  });

  it('analisa TODOS os links: o oficial primeiro não esconde o falso depois', async () => {
    for (const texto of [
      'https://www.itau.com.br ou https://itau-seguro.xyz',
      'Acesse www.itau.com.br. Se não abrir: golpe.xyz/itau',
      'Dr.Carlos mandou golpe.xyz',
    ]) {
      const { corpo } = await verificar(texto);
      expect(corpo.suspeito, texto).toBe(true);
      expect(corpo.resultados.length, texto).toBeGreaterThan(1);
    }
  });

  it('não cai no truque do "@": o site de verdade é o que vem depois', async () => {
    const { corpo } = await verificar('www.itau.com.br@golpe.xyz');
    expect(corpo.resultados[0]).toMatchObject({ dominio: 'golpe.xyz', suspeito: true });
  });

  it('espaço "estranho" (U+00A0) não corta o link: fica suspeito', async () => {
    const { corpo } = await verificar('itau.com.br @golpe.xyz');
    expect(corpo.suspeito).toBe(true);
    expect(corpo.resultados.some((r) => r.dominio === 'itau.com.br')).toBe(false);
  });

  it('texto sem endereço e palavra solta sem ponto: inválido e suspeito', async () => {
    for (const texto of ['meu filho mandou', 'x', 'banco', 'https://localhost']) {
      const { corpo } = await verificar(texto);
      expect(corpo.resultados[0], texto).toMatchObject({ valido: false, suspeito: true });
    }
  });

  it('nunca acessa o site (só lê o endereço)', async () => {
    // Um endereço interno: se a rota tentasse abrir, demoraria ou falharia. A resposta vem na hora.
    const { status, corpo } = await verificar('http://169.254.169.254/latest/meta-data');
    expect(status).toBe(200);
    expect(corpo.resultados[0]!.sinais.join(' ')).toMatch(/IP/);
  });

  it(`mais de ${MAX_LINKS} links: analisa ${MAX_LINKS} e avisa quantos ficaram de fora`, async () => {
    const texto = Array.from({ length: MAX_LINKS + 3 }, (_, i) => `site${i}.com.br`).join(' ');
    const { corpo } = await verificar(texto);
    expect(corpo.resultados).toHaveLength(MAX_LINKS);
    expect(corpo.ignorados).toBe(3);
  });

  it('vazio, de outro tipo ou longo demais: 400', async () => {
    expect((await verificar('   ')).status).toBe(400);
    expect((await verificar(123)).status).toBe(400);
    expect((await verificar('a'.repeat(3001))).status).toBe(400);
  });

  it('exige login (401)', async () => {
    const res = await api.chamar('POST', '/api/links/verificar', { corpo: { texto: 'bit.ly/x' } });
    expect(res.status).toBe(401);
  });

  it(`limita a ${LIMITE_CONFERENCIAS_POR_MINUTO} conferências por minuto por conta (429)`, async () => {
    for (let i = 0; i < LIMITE_CONFERENCIAS_POR_MINUTO; i++) await verificar('bit.ly/x');
    const res = await verificar('bit.ly/x');
    expect(res.status).toBe(429);
  });
});

describe('extrairLinks', () => {
  it('sem espaços, usa o texto inteiro', () => {
    expect(extrairLinks('banco.com.br@golpe.xyz').links).toEqual(['banco.com.br@golpe.xyz']);
  });

  it('tira a pontuação da frase, inclusive aspas e colchetes', () => {
    expect(extrairLinks('veja (https://x.com/a) e www.y.com!').links).toEqual(['https://x.com/a', 'www.y.com']);
    expect(extrairLinks('‘https://golpe.com/x’').links).toEqual(['https://golpe.com/x']);
  });

  it('repetido conta uma vez', () => {
    expect(extrairLinks('bit.ly/a bit.ly/a').links).toEqual(['bit.ly/a']);
  });
});

describe('sites oficiais e opinião da IA', () => {
  // Troca a API do beforeEach por uma com um analisador controlado pelo teste.
  async function comAnalisador(analisador: Analisador) {
    await api.fechar();
    api = await iniciarApi({ analisador });
    maria = await api.criarConta('protegido', 'maria@exemplo.com', 'Maria');
  }

  const RISCO_ALTO = {
    canal: 'outro' as const,
    desculpa: null,
    valor_pedido: null,
    nivel_risco: 'alto' as const,
    sinais: ['promete prêmio para quem clicar'],
  };

  it('YouTube e OLX: site oficial verificado, sem gastar a IA', async () => {
    const analisador = vi.fn<Analisador>(async () => RISCO_ALTO);
    await comAnalisador(analisador);

    for (const [texto, nome] of [
      ['https://www.youtube.com/watch?v=abc', 'YouTube'],
      ['youtu.be/abc', 'YouTube'],
      ['https://www.olx.com.br/anuncio/123', 'OLX'],
    ] as const) {
      const { corpo } = await verificar(texto);
      expect(corpo, texto).toMatchObject({ todosOficiais: true, suspeito: false, ia: null, iaFalhou: false });
      expect(corpo.resultados[0]?.oficial, texto).toBe(nome);
    }
    expect(analisador).not.toHaveBeenCalled();
  });

  it('imitação de site oficial é apontada (ex.: "olx-pagamento")', async () => {
    const { corpo } = await verificar('https://olx-pagamento-seguro.com/pedido');
    expect(corpo.resultados[0]).toMatchObject({ oficial: null, suspeito: true });
    expect(corpo.resultados[0]!.sinais.join(' ')).toMatch(/usa o nome OLX, mas não é o site oficial/);
  });

  it('serviço onde qualquer um cria página (sites.google.com) NÃO conta como oficial', async () => {
    const { corpo } = await verificar('https://sites.google.com/view/premio-itau');
    expect(corpo.resultados[0]?.oficial).toBeNull();
    expect(corpo.todosOficiais).toBe(false);
  });

  it('endereço oficial com truque não vale como oficial (ex.: sem https)', async () => {
    const { corpo } = await verificar('http://youtube.com');
    expect(corpo.resultados[0]).toMatchObject({ oficial: null, suspeito: true });
  });

  it('link não oficial: a IA dá a opinião, e risco alto da IA deixa a resposta suspeita', async () => {
    const analisador = vi.fn<Analisador>(async () => RISCO_ALTO);
    await comAnalisador(analisador);

    const { corpo } = await verificar('Ganhe 1000 reais: www.premios-da-sorte.com.br');
    expect(analisador).toHaveBeenCalledWith({ mensagem: 'Ganhe 1000 reais: www.premios-da-sorte.com.br', contato: null });
    expect(corpo.ia).toEqual({ nivelRisco: 'alto', sinais: ['promete prêmio para quem clicar'] });
    expect(corpo.suspeito).toBe(true);
  });

  it('NÃO é oficial: wa.me, redirecionadores, outros protocolos e prefeituras', async () => {
    for (const texto of [
      'wa.me/5511988887777',
      'https://api.whatsapp.com/send?phone=5511988887777',
      'https://www.google.com/url?q=https://golpe.xyz',
      'https://www.youtube.com/redirect?q=https://golpe.xyz',
      'https://www.facebook.com/l.php?u=https%3A%2F%2Fgolpe.xyz',
      'javascript://youtube.com/%0aalert(1)',
      'intent://wa.me/#Intent;end',
      'ftp://youtube.com',
    ]) {
      // API nova a cada caso: são mais casos que o limite de conferências por minuto.
      await comAnalisador(analisadorProvisorio);
      const { corpo } = await verificar(texto);
      expect(corpo.resultados[0]?.oficial, texto).toBeNull();
      expect(corpo.resultados[0]?.suspeito, texto).toBe(true);
      expect(corpo.todosOficiais, texto).toBe(false);
    }
    const prefeitura = await verificar('https://www.prefeitura-qualquer.sp.gov.br');
    expect(prefeitura.corpo.resultados[0]?.oficial).toBeNull();
    // Cria uma API por caso (são mais casos que o limite por minuto): pode passar de 5 s com a suíte toda.
  }, 60_000);

  it('imitação com "gov.br." ou "wa.me." no meio do endereço é apontada', async () => {
    for (const texto of ['https://servicos.gov.br.regularize-cpf.com', 'https://wa.me.golpe.com/x']) {
      const { corpo } = await verificar(texto);
      expect(corpo.resultados[0]!.sinais.join(' '), texto).toMatch(/não é o site oficial/);
    }
  });

  it('www.caixa.gov.br aparece como Caixa', async () => {
    const { corpo } = await verificar('https://www.caixa.gov.br');
    expect(corpo.resultados[0]?.oficial).toBe('Caixa');
  });

  it('link oficial com frase em volta: a IA lê a frase (pode ser o golpe)', async () => {
    const analisador = vi.fn<Analisador>(async () => RISCO_ALTO);
    await comAnalisador(analisador);
    const { corpo } = await verificar('Faça o Pix para a chave 11999990000 e veja o vídeo youtube.com/watch?v=x');
    expect(analisador).toHaveBeenCalled();
    expect(corpo).toMatchObject({ todosOficiais: true, suspeito: true });
    expect(corpo.ia?.nivelRisco).toBe('alto');
  });

  it('endereço que esconde o site antes de outro protocolo ou um IP junto de outro link', async () => {
    const golpe = await verificar('golpe.com/https://google.com');
    expect(golpe.corpo.resultados[0]).toMatchObject({ dominio: 'golpe.com', oficial: null });
    await comAnalisador(analisadorProvisorio);
    const ip = await verificar('youtube.com 203.0.113.10/login');
    expect(ip.corpo.resultados.map((r) => r.dominio)).toContain('203.0.113.10');
    expect(ip.corpo.suspeito).toBe(true);
  });

  it('só a pessoa protegida usa a rota (guardião: 403)', async () => {
    const ana = await api.criarConta('guardiao', 'ana@exemplo.com', 'Ana');
    const res = await verificar('youtube.com', ana.token);
    expect(res.status).toBe(403);
  });

  it('se a IA falhar, responde mesmo assim com a conferência do endereço', async () => {
    await comAnalisador(async () => {
      throw new Error('cota esgotada');
    });
    const { status, corpo } = await verificar('bit.ly/premio');
    expect(status).toBe(200);
    expect(corpo).toMatchObject({ ia: null, iaFalhou: true, suspeito: true });
  });

  it('resposta da IA fora do formato conta como falha (não vai para a tela)', async () => {
    await comAnalisador(async () => ({ nivel_risco: 'seguro' }) as never);
    const { corpo } = await verificar('www.loja-qualquer.com.br');
    expect(corpo).toMatchObject({ ia: null, iaFalhou: true });
  });
});
