// Conferir um site ou link na hora (botão "Conferir um site ou link"). Nada é gravado e a família não é avisada.
// Três camadas:
// 1. Regras fixas da tool verificar_links: o endereço é só LIDO, nunca acessado. Abrir o link de um golpista
//    seria perigoso e permitiria usar o servidor para acessar endereços internos.
// 2. Lista de sites oficiais verificados (servicos/sites-oficiais.ts), que também pega imitações.
// 3. A IA (o mesmo analisador das mensagens) dá a sua opinião. Só é pulada quando o texto é SÓ links e
//    todos são de sites oficiais (aí não há mensagem de golpista para ela ler).
// A resposta nunca diz que um site é seguro: diz se há sinais de perigo e se o endereço é de um site oficial.
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { classificacaoSchema, type Classificacao } from '../../agent/classificacao.js';
import { analisarLink, type ResultadoLink } from '../../agent/tools/verificar_links.js';
import type { Dependencias } from '../app.js';
import { exigirLogin, usuarioLogado } from '../auth/middleware.js';
import { resumoDoErro } from '../erros.js';
import { siteImitado, siteOficial } from '../servicos/sites-oficiais.js';

// Mesmo limite da tool: mais que isso é ignorado (e avisado), nunca recusado.
export const MAX_LINKS = 10;
// Cada conferência pode chamar a IA (até 5 chamadas ao modelo). Menor que o das mensagens, porque é uma
// cota a mais por conta.
export const LIMITE_CONFERENCIAS_POR_MINUTO = 5;

const verificarSchema = z.object({
  texto: z.string().trim().min(1, 'Cole o link ou o endereço do site.').max(3000, 'Texto longo demais.'),
});

export type LinkConferido = ResultadoLink & { oficial: string | null };
export type OpiniaoIa = { nivelRisco: Classificacao['nivel_risco']; sinais: string[] };

// Corta só a pontuação de FORA que a frase colou no link: "(www.x.com)", "‘https://x.com’", "www.x.com.".
// Nunca corta no meio: em "golpe.com/https://google.com" o site é golpe.com, e em "Pague:https://x.com"
// o "Pague:" fica (e o endereço vira suspeito), para não esconder o que vem antes.
function limparPontas(trecho: string): string {
  const inicio = trecho.replace(/^[^\p{L}\p{N}[]+/u, '');
  let fim = inicio.length;
  while (fim > 0 && /[>)\]}"'»”’.,;:!?]/u.test(inicio[fim - 1] ?? '')) fim--;
  return inicio.slice(0, fim);
}

// Todos os trechos do texto que parecem link. Pode ser só o link ou uma mensagem inteira com vários:
// TODOS são analisados, porque o golpista pode pôr o link do banco primeiro e o falso depois.
// Só espaço comum separa trechos: um espaço "estranho" (ex.: U+00A0) não corta o link, e o endereço
// com ele vira inválido (suspeito), em vez de esconder o "@golpe.xyz" do fim.
// Endereço IP sem protocolo ("203.0.113.10/login") também conta: a regra fixa marca IP como suspeito.
const pareceLink = (p: string) =>
  p.includes('://') || /[\p{L}\p{N}]\.[\p{L}]/u.test(p) || /\d{1,3}(?:\.\d{1,3}){3}/.test(p);

export function extrairLinks(texto: string): { links: string[]; ignorados: number; soLinks: boolean } {
  const partes = texto.split(/[ \t\r\n]+/).filter(Boolean);
  // Só links, sem nenhuma frase em volta (a frase pode ser o golpe: "faça o Pix para a chave X").
  const soLinks = partes.every(pareceLink);
  const candidatos = partes
    .filter(pareceLink)
    .map(limparPontas)
    .filter(Boolean);
  const unicos = [...new Set(candidatos)];
  // Nenhum trecho parece link: analisa o texto inteiro (vai dar "não parece um endereço").
  if (unicos.length === 0) return { links: [texto], ignorados: 0, soLinks: false };
  return { links: unicos.slice(0, MAX_LINKS), ignorados: Math.max(0, unicos.length - MAX_LINKS), soLinks };
}

// Endereço que manda para OUTRO site: google.com/url?q=..., youtube.com/redirect?q=..., facebook.com/l.php?u=...
// O dono do domínio é oficial, mas o destino é de quem montou o link.
function redireciona(link: string): boolean {
  let url: URL;
  try {
    url = new URL(link.includes('://') ? link : `https://${link}`);
  } catch {
    return false;
  }
  if (/^\/(url|redirect|l\.php|amp|away|out|link)(\/|$)/i.test(url.pathname)) return true;
  return [...url.searchParams.values()].some((v) => /^[a-z][a-z0-9+.-]*:|^\/\/|^www\./i.test(v.trim()));
}

function caminho(link: string): string {
  try {
    return new URL(link.includes('://') ? link : `https://${link}`).pathname;
  } catch {
    return '';
  }
}

export function conferirLink(link: string): LinkConferido {
  const r = analisarLink(link);
  const host = r.dominio ?? '';
  const ehIp = host.startsWith('[') || /^\d{1,3}(\.\d{1,3}){3}$/.test(host);

  // Um nome sem ponto ("x", "banco", "localhost") até vira endereço para o navegador, mas não é um site
  // na internet. Sem isto a tela diria "não achamos nada estranho" para uma palavra solta.
  if (r.valido && host && !host.includes('.') && !ehIp) {
    return { link: r.link, valido: false, sinais: ['não parece um endereço de site'], suspeito: true, oficial: null };
  }
  if (!r.valido || !host) return { ...r, oficial: null };

  const extras: string[] = [];
  // Só http e https são endereços de site. "javascript:", "intent:" (Android), "ftp:"... são truques.
  const protocolo = /^([a-z][a-z0-9+.-]*):\/\//i.exec(link)?.[1]?.toLowerCase();
  if (protocolo && protocolo !== 'http' && protocolo !== 'https') extras.push('tipo de endereço incomum, usado para enganar');
  if (redireciona(link)) extras.push('o endereço manda para outro site, escondido no meio do link');
  if (host === 'wa.me' || (host === 'api.whatsapp.com' && /^\/send/i.test(caminho(link)))) {
    extras.push('abre conversa no WhatsApp com um número qualquer: confira se você conhece esse número');
  }
  if (extras.length > 0) return { ...r, sinais: [...r.sinais, ...extras], suspeito: true, oficial: null };

  // Site oficial: só com https (digitado ou completado aqui) e sem nenhum outro sinal (um "@", por exemplo).
  const oficial = siteOficial(host);
  if (oficial && !r.suspeito && (!protocolo || protocolo === 'https')) return { ...r, oficial };

  const imitado = siteImitado(host);
  const jaApontado = r.sinais.some((s) => s.includes('não é o site oficial'));
  if (imitado && !jaApontado) {
    const sinais = [...r.sinais, `usa o nome ${imitado.nome}, mas não é o site oficial (${imitado.dominios[0]})`];
    return { ...r, sinais, suspeito: true, oficial: null };
  }
  return { ...r, oficial: null };
}

export function rotasLinks({ analisador, segredoJwt }: Dependencias) {
  // Só a pessoa protegida usa (o guardião não tem este botão): não gasta a cota de IA à toa.
  const rotas = Router();

  const limitar = rateLimit({
    windowMs: 60_000,
    limit: LIMITE_CONFERENCIAS_POR_MINUTO,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (_req, res) => usuarioLogado(res).id,
    handler: (_req, res) => {
      res.status(429).json({ erro: 'Muitas conferências em pouco tempo. Espere um minuto e tente de novo.' });
    },
  });

  rotas.post('/verificar', exigirLogin(segredoJwt, 'protegido'), limitar, async (req, res) => {
    const { texto } = verificarSchema.parse(req.body);
    const { links, ignorados, soLinks } = extrairLinks(texto);
    const resultados = links.map(conferirLink);

    const todosOficiais = ignorados === 0 && resultados.every((r) => r.oficial !== null);
    let ia: OpiniaoIa | null = null;
    let iaFalhou = false;
    // Só links, todos oficiais: não há mensagem para a IA ler. Qualquer frase em volta passa pela IA.
    if (!(todosOficiais && soLinks)) {
      try {
        // O texto é DADO para a IA (pode ter sido escrito por um golpista), igual a uma mensagem suspeita.
        const c = classificacaoSchema.parse(await analisador({ mensagem: texto, contato: null }));
        ia = { nivelRisco: c.nivel_risco, sinais: c.sinais };
      } catch (erro) {
        // Sem a IA, a conferência do endereço continua valendo: responde mesmo assim e avisa.
        console.error('[links] análise da IA falhou', resumoDoErro(erro));
        iaFalhou = true;
      }
    }

    const suspeito = resultados.some((r) => r.suspeito) || ia?.nivelRisco === 'alto';
    res.json({ resultados, suspeito, ignorados, todosOficiais, ia, iaFalhou });
  });

  return rotas;
}
