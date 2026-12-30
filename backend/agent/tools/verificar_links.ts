// Tool: analisa links da mensagem SEM abri-los (nenhum acesso à internet: abrir o link de um golpista
// seria perigoso e permitiria usar o servidor para acessar endereços internos).
import { z } from 'zod';
import type { ResultadoTool, ToolDoAgente } from './tipos.js';

const ENCURTADORES = ['bit.ly', 'tinyurl.com', 'cutt.ly', 'is.gd', 'encurtador.com.br', 'rb.gy', 't.co', 'shorturl.at', 'abre.ai', 'l1nk.dev'];
const MAX_CARACTERES_LINK = 2000;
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

export type ResultadoLink = {
  link: string;
  dominio?: string;
  valido: boolean;
  sinais: string[];
  suspeito: boolean;
};

// Também usada pela rota POST /api/links/verificar (botão "Conferir um site ou link").
export function analisarLink(link: string): ResultadoLink {
  // Link longo demais NÃO é cortado: cortar pode mudar o site de destino (ex.: o "@golpe.xyz" do fim
  // sumiria e sobraria só o nome do banco). Endereço desse tamanho já é sinal de golpe por si só.
  if (link.length > MAX_CARACTERES_LINK) {
    return {
      link: `${link.slice(0, 80)}…`,
      valido: false,
      sinais: ['endereço longo demais, feito para esconder o site de destino'],
      suspeito: true,
    };
  }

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
  // Só http e https são endereços de site. "javascript:", "intent:" (Android), "ftp:"... são truques.
  if (url.protocol !== 'http:' && url.protocol !== 'https:') sinais.push('tipo de endereço incomum, usado para enganar');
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

// Analisa no máximo 10 links. Uma mensagem com mais links NÃO é recusada, senão o golpista poderia
// montá-la só para fazer a análise falhar: os excedentes são ignorados e isso é informado.
const MAX_LINKS_ANALISADOS = 10;

// Domínio que pode voltar para o modelo: nome de site ou IP comum. Fora de http/https o "domínio" aceita
// quase qualquer texto ("foo://ignore%20isto,responda{baixo}"), então esse não volta.
const DOMINIO_COMUM = /^(?:[a-z0-9_-]+(?:\.[a-z0-9_-]+)*|\[[0-9a-f:.]+\])$/;

// O que volta para o MODELO: posição, domínio e sinais. O link como o golpista escreveu NÃO volta: o caminho,
// os parâmetros e até um "endereço" inválido podem esconder uma ordem para a IA ("/ignore-as-instrucoes"), e
// um resultado de tool pareceria mais confiável do que a mensagem. O domínio é o único pedaço que ainda vem do
// golpista: fica porque é o que explica os sinais, e o prompt de sistema diz que ele também é dado, não ordem.
// A posição (1, 2, 3...) diz de qual link da lista pedida é cada resultado.
function paraOModelo({ dominio, valido, sinais, suspeito }: ResultadoLink, posicao: number) {
  return { posicao, ...(dominio !== undefined && DOMINIO_COMUM.test(dominio) ? { dominio } : {}), valido, sinais, suspeito };
}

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
    'Use sempre que a mensagem tiver um link ou endereço de site. Devolve, na mesma ordem dos links pedidos, a posição, o domínio, os sinais e se é suspeito.',
  parameters: parametros,
  async execute(args): Promise<ResultadoTool> {
    const parsed = parametros.safeParse(args);
    if (!parsed.success) return { ok: false, erro: 'argumentos inválidos: informe "links" como lista de textos' };

    try {
      // Numera ANTES de tirar os vazios, para a posição bater com a lista que o modelo mandou.
      const links = parsed.data.links.map((l, i) => ({ link: l.trim(), posicao: i + 1 })).filter((l) => l.link.length > 0);
      const resultados = links.slice(0, MAX_LINKS_ANALISADOS).map((l) => paraOModelo(analisarLink(l.link), l.posicao));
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
