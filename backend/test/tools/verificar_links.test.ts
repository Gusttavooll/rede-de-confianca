import { describe, expect, it } from 'vitest';
import { verificar_links } from '../../agent/tools/verificar_links.js';

type Link = { link: string; dominio?: string; sinais: string[]; suspeito: boolean };

async function analisar(...links: string[]) {
  const r = await verificar_links.execute({ links });
  if (!r.ok) throw new Error(r.erro);
  return r.links as unknown as Link[];
}

describe('verificar_links', () => {
  it('site oficial com https não é suspeito', async () => {
    const [l] = await analisar('https://www.itau.com.br/atendimento');
    expect(l).toMatchObject({ dominio: 'www.itau.com.br', suspeito: false, sinais: [] });
  });

  it.each([
    ['bit.ly/boleto-mae', /encurtado/],
    ['https://itau-seguranca.xyz/desbloqueio', /não é o site oficial/],
    ['https://itau-seguranca.xyz/desbloqueio', /\.xyz/],
    ['http://189.12.4.77/pix', /IP/],
    ['http://caixa.gov.br.premio-online.com', /não é o site oficial/],
    ['https://xn--itu-cla.com.br', /letras parecidas/],
    ['https://www.itau.com.br@golpe.com/login', /"@"/],
    ['http://loja.com.br/oferta', /https/],
  ])('marca %s como suspeito (%s)', async (link, sinal) => {
    const [l] = await analisar(link);
    expect(l?.suspeito).toBe(true);
    expect(l?.sinais.join(' | ')).toMatch(sinal);
  });

  it('link escrito sem "http" não ganha o aviso de conexão insegura', async () => {
    const [l] = await analisar('bit.ly/boleto-mae');
    expect(l?.sinais.join(' | ')).not.toMatch(/https/);
  });

  it('nunca acessa a internet: só lê o texto do endereço', async () => {
    const original = globalThis.fetch;
    let chamou = false;
    globalThis.fetch = (() => {
      chamou = true;
      throw new Error('não deveria acessar a rede');
    }) as typeof fetch;
    try {
      await analisar('https://exemplo.com');
    } finally {
      globalThis.fetch = original;
    }
    expect(chamou).toBe(false);
  });

  it('mensagem com muitos links não faz a análise falhar: analisa 10 e avisa quantos ignorou', async () => {
    const r = await verificar_links.execute({ links: Array.from({ length: 15 }, (_, i) => `bit.ly/x${i}`) });
    expect(r).toMatchObject({ ok: true, links_ignorados: 5 });
    expect((r as unknown as { links: unknown[] }).links).toHaveLength(10);
  });

  it('argumento inválido devolve ok: false em vez de lançar erro', async () => {
    expect(await verificar_links.execute({ links: [] })).toMatchObject({ ok: false });
    expect(await verificar_links.execute({ outro: 'x' })).toMatchObject({ ok: false });
    expect(await verificar_links.execute(null)).toMatchObject({ ok: false });
  });

  it('endereço impossível de ler vira "suspeito", não erro', async () => {
    const [l] = await analisar('http://exa mple.com');
    expect(l?.suspeito).toBe(true);
  });
});
