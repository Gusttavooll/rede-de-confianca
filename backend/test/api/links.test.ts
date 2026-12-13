import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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

type Resultado = { link: string; dominio?: string; valido: boolean; sinais: string[]; suspeito: boolean };
type Corpo = { resultados: Resultado[]; suspeito: boolean; ignorados: number };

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
