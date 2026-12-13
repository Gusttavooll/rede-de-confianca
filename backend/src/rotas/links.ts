// Conferir um link na hora (botão "Conferir um site ou link"), sem IA e sem avisar a família.
// Usa as mesmas regras da tool verificar_links: o endereço é só LIDO, nunca acessado. Abrir o link de um
// golpista seria perigoso e permitiria usar o servidor para acessar endereços internos.
// Por isso a resposta nunca diz que o site é seguro: só se há ou não sinais de perigo no endereço.
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { analisarLink, type ResultadoLink } from '../../agent/tools/verificar_links.js';
import type { Dependencias } from '../app.js';
import { exigirLogin, usuarioLogado } from '../auth/middleware.js';

// Mesmo limite da tool: mais que isso é ignorado (e avisado), nunca recusado.
export const MAX_LINKS = 10;
export const LIMITE_CONFERENCIAS_POR_MINUTO = 30;

const verificarSchema = z.object({
  texto: z.string().trim().min(1, 'Cole o link ou o endereço do site.').max(3000, 'Texto longo demais.'),
});

// Corta pontuação que a frase colou no link: "(www.x.com)", "‘https://x.com’", "www.x.com.".
function limparPontas(trecho: string): string {
  const protocolo = trecho.search(/[a-z][a-z0-9+.-]*:\/\//i);
  const inicio = protocolo >= 0 ? trecho.slice(protocolo) : trecho.replace(/^[^\p{L}\p{N}[]+/u, '');
  let fim = inicio.length;
  while (fim > 0 && /[>)\]}"'»”’.,;:!?]/u.test(inicio[fim - 1] ?? '')) fim--;
  return inicio.slice(0, fim);
}

// Todos os trechos do texto que parecem link. Pode ser só o link ou uma mensagem inteira com vários:
// TODOS são analisados, porque o golpista pode pôr o link do banco primeiro e o falso depois.
// Só espaço comum separa trechos: um espaço "estranho" (ex.: U+00A0) não corta o link, e o endereço
// com ele vira inválido (suspeito), em vez de esconder o "@golpe.xyz" do fim.
export function extrairLinks(texto: string): { links: string[]; ignorados: number } {
  const partes = texto.split(/[ \t\r\n]+/).filter(Boolean);
  const candidatos = partes
    .filter((p) => p.includes('://') || /[\p{L}\p{N}]\.[\p{L}]/u.test(p))
    .map(limparPontas)
    .filter(Boolean);
  const unicos = [...new Set(candidatos)];
  // Nenhum trecho parece link: analisa o texto inteiro (vai dar "não parece um endereço").
  if (unicos.length === 0) return { links: [texto], ignorados: 0 };
  return { links: unicos.slice(0, MAX_LINKS), ignorados: Math.max(0, unicos.length - MAX_LINKS) };
}

// Um nome sem ponto ("x", "banco", "localhost") até vira endereço para o navegador, mas não é um site
// na internet. Sem isto a tela diria "não achamos nada estranho" para uma palavra solta.
function conferir(link: string): ResultadoLink {
  const r = analisarLink(link);
  const ehIp = r.dominio?.startsWith('[') || /^\d{1,3}(\.\d{1,3}){3}$/.test(r.dominio ?? '');
  if (r.valido && r.dominio && !r.dominio.includes('.') && !ehIp) {
    return { link: r.link, valido: false, sinais: ['não parece um endereço de site'], suspeito: true };
  }
  return r;
}

export function rotasLinks({ segredoJwt }: Dependencias) {
  const rotas = Router();

  // Não chama IA nem banco, mas cada conferência gasta um pouco de CPU: limite por conta logada.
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

  rotas.post('/verificar', exigirLogin(segredoJwt), limitar, (req, res) => {
    const { texto } = verificarSchema.parse(req.body);
    const { links, ignorados } = extrairLinks(texto);
    const resultados = links.map(conferir);
    res.json({ resultados, suspeito: resultados.some((r) => r.suspeito), ignorados });
  });

  return rotas;
}
