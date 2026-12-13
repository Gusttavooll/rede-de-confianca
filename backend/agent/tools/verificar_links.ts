// Tool: analisa links da mensagem SEM abri-los (nenhum acesso à internet: abrir o link de um golpista
// seria perigoso e permitiria usar o servidor para acessar endereços internos).
import { z } from 'zod';
import type { ResultadoTool, ToolDoAgente, ValorJson } from './tipos.js';

const ENCURTADORES = ['bit.ly', 'tinyurl.com', 'cutt.ly', 'is.gd', 'encurtador.com.br', 'rb.gy', 't.co', 'shorturl.at', 'abre.ai', 'l1nk.dev'];
const TLDS_ARRISCADOS = ['xyz', 'top', 'click', 'online', 'site', 'shop', 'live', 'icu', 'buzz', 'info', 'cc', 'tk'];

// Marcas muito imitadas e seus domínios oficiais. Marca no endereço fora destes domínios = imitação.
const MARCAS: { marca: RegExp; oficiais: string[] }[] = [
  { marca: /ita[uú]/, oficiais: ['itau.com.br'] },
  { marca: /bradesco/, oficiais: ['bradesco.com.br'] },
  { marca: /caixa/, oficiais: ['caixa.gov.br'] },
  { marca: /nubank/, oficiais: ['nubank.com.br'] },
  { marca: /santander/, oficiais: ['santander.com.br'] },
  { marca: /bancodobrasil|\bbb-/, oficiais: ['bb.com.br'] },
  { marca: /correios/, oficiais: ['correios.com.br'] },
  { marca: /serasa/, oficiais: ['serasa.com.br'] },
  { marca: /mercadolivre|mercado-livre/, oficiais: ['mercadolivre.com.br', 'mercadolivre.com'] },
  { marca: /receita|govbr|gov-br|\binss\b/, oficiais: ['gov.br'] },
];

function dominioOficial(host: string, dominios: string[]): boolean {
  return dominios.some((d) => host === d || host.endsWith(`.${d}`));
}

function analisarLink(link: string): { [chave: string]: ValorJson } {
  // "bit.ly/x" (sem http) é comum em mensagens: completa só para conseguir ler o endereço.
  const temProtocolo = /^[a-z][a-z0-9+.-]*:\/\//i.test(link);
  let url: URL;
  try {
    url = new URL(temProtocolo ? link : `https://${link}`);
  } catch {
    return { link, valido: false, sinais: ['não parece um endereço válido'], suspeito: true };
  }

  // "bit.ly." e "bit.ly" são o mesmo site (o ponto final só marca nome DNS completo): remove antes de comparar.
  const host = url.hostname.toLowerCase().replace(/\.+$/, '');
  const sinais: string[] = [];

  if (ENCURTADORES.some((e) => host === e || host.endsWith(`.${e}`))) sinais.push('link encurtado esconde o destino real');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) sinais.push('endereço é um número (IP), não um site conhecido');
  if (host.split('.').some((parte) => parte.startsWith('xn--'))) sinais.push('usa letras parecidas para imitar outro site');
  if (url.username || url.password) sinais.push('endereço com "@" que engana sobre o site de destino');
  if (url.protocol === 'http:') sinais.push('não usa conexão segura (https)');
  const tld = host.split('.').pop() ?? '';
  if (TLDS_ARRISCADOS.includes(tld)) sinais.push(`terminação ".${tld}" é muito usada em golpes`);
  for (const { marca, oficiais } of MARCAS) {
    if (marca.test(host) && !dominioOficial(host, oficiais)) {
      sinais.push(`usa o nome de uma empresa conhecida, mas não é o site oficial (${oficiais[0]})`);
      break;
    }
  }

  return { link, dominio: host, valido: true, sinais, suspeito: sinais.length > 0 };
}

// Analisa no máximo 10 links, de até 2000 caracteres cada. Uma mensagem com mais links (ou links
// enormes) NÃO é recusada, senão o golpista poderia montá-la só para fazer a análise falhar: os
// excedentes são ignorados e isso é informado. (A mensagem inteira já é limitada a 5000 caracteres.)
const MAX_LINKS_ANALISADOS = 10;
const MAX_CARACTERES_LINK = 2000;

const parametros = z.object({
  links: z
    .array(z.string())
    .min(1)
    .describe('Os links ou endereços de site que aparecem na mensagem, copiados exatamente como estão'),
});

export const verificar_links: ToolDoAgente = {
  name: 'verificar_links',
  description:
    'Analisa links da mensagem sem abri-los: encurtador, imitação de banco ou órgão público, IP, endereço sem https. ' +
    'Use sempre que a mensagem tiver um link ou endereço de site. Devolve, para cada link, os sinais e se é suspeito.',
  parameters: parametros,
  async execute(args): Promise<ResultadoTool> {
    const parsed = parametros.safeParse(args);
    if (!parsed.success) return { ok: false, erro: 'argumentos inválidos: informe "links" como lista de textos' };

    try {
      const links = parsed.data.links.map((l) => l.trim()).filter((l) => l.length > 0);
      const resultados = links.slice(0, MAX_LINKS_ANALISADOS).map((l) => analisarLink(l.slice(0, MAX_CARACTERES_LINK)));
      return {
        ok: true,
        algum_suspeito: resultados.some((r) => r.suspeito === true),
        links_ignorados: Math.max(0, links.length - MAX_LINKS_ANALISADOS),
        links: resultados,
      };
    } catch {
      return { ok: false, erro: 'falha ao analisar os links' };
    }
  },
};
