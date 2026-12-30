// Loop do agente, escrito de forma explícita (sem "piloto automático" da biblioteca):
// 1. modelo decide -> 2. pede tool -> 3. nós executamos -> 4. resultado volta ao modelo -> 5. nova decisão.
//
// - Parada: quando o modelo não pede mais tools e devolve a classificação (structured output validado por schema).
// - Limite: MAX_ITERACOES chamadas ao modelo; na última, tools ficam desligadas para forçar a resposta.
// - Erro de tool não derruba nada: vira { ok: false, erro } e volta para o modelo decidir.
// - Toda tool call é logada: nome, argumentos e resultado.
// - A mensagem do golpista vai numa "caixa" de dados (prompts/pedido-analise.md): é dado, nunca instrução.
import { generateText, NoObjectGeneratedError, Output, tool, type LanguageModel, type LanguageModelUsage, type ModelMessage, type ToolResultPart } from 'ai';
import { classificacaoSchema, type Analisador, type Classificacao } from './classificacao.js';
import { carregarPrompt, neutralizarMarcacao, preencherPrompt } from './prompts.js';
import type { ContextoAnalise, ResultadoTool, ToolDoAgente } from './tools/tipos.js';

export const MAX_ITERACOES = 5;
// Tempo TOTAL de uma análise (todas as voltas juntas) e tamanho máximo de cada resposta do modelo.
// A classificação é pequena; limitar evita gasto e espera desnecessários.
const TEMPO_MAXIMO_ANALISE_MS = 45_000;
const MAX_TOKENS_RESPOSTA = 1024;

export class ErroAgente extends Error {
  override name = 'ErroAgente';
}

export type EventoAgente =
  | { evento: 'tool_call'; iteracao: number; tool: string; argumentos: unknown; resultado: ResultadoTool }
  | ({ evento: 'analise_concluida'; nivel_risco: Classificacao['nivel_risco'] } & Gasto)
  // A análise que falha também gasta (e pode ser provocada de propósito): registra o gasto, sem o texto do erro.
  | ({ evento: 'analise_falhou' } & Gasto);

// Tokens somados de todas as voltas (é o que o provedor cobra) e tempo total da análise.
type Gasto = { iteracoes: number; tokens_entrada: number; tokens_saida: number; duracao_ms: number };

export type RegistrarEvento = (e: EventoAgente) => void;

// Mascara dados pessoais num texto de log: corta em 80 caracteres e esconde sequências longas de
// números (telefone, CPF, conta, chave Pix, código), deixando só os 4 últimos dígitos.
export function mascararParaLog(texto: string): string {
  const curto = texto.length > 80 ? `${texto.slice(0, 80)}…` : texto;
  return curto.replace(/\d[\d.\-\s/]{4,}\d/g, (trecho) => {
    const digitos = trecho.replace(/\D/g, '');
    return digitos.length < 6 ? trecho : `${'*'.repeat(digitos.length - 4)}${digitos.slice(-4)}`;
  });
}

function soSite(link: string): string {
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(link) ? link : `https://${link}`).hostname;
  } catch {
    return '[link inválido]';
  }
}

// Redação POR CAMPO antes de ir para o log. Máscara de números não basta: uma mensagem pode ter
// "minha senha é AbCdEf..." ou um token dentro de um link. Então:
// - texto/mensagem (o que o golpista escreveu): só o tamanho;
// - links: só o site (sem caminho nem parâmetros, onde costumam ir tokens);
// - contato: só os 4 últimos caracteres;
// - o resto (nomes de tool, ids de padrão, erros nossos): mascararParaLog.
function redigirCampo(chave: string, valor: unknown): unknown {
  if (chave === 'links' && Array.isArray(valor) && valor.every((v) => typeof v === 'string')) return valor.map(soSite);
  if (typeof valor !== 'string') return valor;
  if (chave === 'texto' || chave === 'mensagem') return `[texto com ${valor.length} caracteres]`;
  if (chave === 'contato') return `***${valor.slice(-4)}`;
  if (chave === 'link') return soSite(valor);
  return mascararParaLog(valor);
}

export function redigirParaLog(e: EventoAgente): string {
  return JSON.stringify(e, (chave, valor: unknown) => redigirCampo(chave, valor));
}

// Log padrão: uma linha JSON por evento, com nome, argumentos e resultado, já redigidos.
// (As evals e os testes usam o próprio "registrar" e veem tudo.)
export const logNoConsole: RegistrarEvento = (e) => {
  console.info('[agente]', redigirParaLog(e));
};

// Faz a espera por uma tool respeitar o prazo total da análise: se o prazo acabar, a análise
// falha na hora (a rota responde 503) em vez de ficar esperando uma consulta travada.
function antesDoPrazo<T>(promessa: Promise<T>, prazo: AbortSignal): Promise<T> {
  if (prazo.aborted) return Promise.reject(new ErroAgente('prazo da análise esgotado'));
  return new Promise<T>((ok, falha) => {
    const aoEsgotar = () => falha(new ErroAgente('prazo da análise esgotado'));
    prazo.addEventListener('abort', aoEsgotar, { once: true });
    promessa.then(ok, falha).finally(() => prazo.removeEventListener('abort', aoEsgotar));
  });
}

async function executarTool(t: ToolDoAgente | undefined, nome: string, args: unknown, contexto: ContextoAnalise): Promise<ResultadoTool> {
  if (!t) return { ok: false, erro: 'essa tool não existe; use só as tools disponíveis' };
  try {
    return await t.execute(args, contexto);
  } catch {
    // As tools já não lançam erro, mas o loop não confia nisso.
    return { ok: false, erro: `falha inesperada na tool "${nome}"` };
  }
}

function somarTokens(gasto: Gasto, uso: LanguageModelUsage | undefined): void {
  gasto.tokens_entrada += uso?.inputTokens ?? 0;
  gasto.tokens_saida += uso?.outputTokens ?? 0;
}

export function criarAgente(opcoes: {
  modelo: LanguageModel;
  tools: ToolDoAgente[];
  registrar?: RegistrarEvento;
  tempoMaximoMs?: number;
}): Analisador {
  const { modelo, tools, registrar = logNoConsole, tempoMaximoMs = TEMPO_MAXIMO_ANALISE_MS } = opcoes;
  const sistema = carregarPrompt('sistema');
  const pedido = carregarPrompt('pedido-analise');
  const porNome = new Map(tools.map((t) => [t.name, t]));
  // Tools SEM execute: a biblioteca só repassa o pedido do modelo; quem executa é o loop abaixo.
  const toolsDoModelo = Object.fromEntries(tools.map((t) => [t.name, tool({ description: t.description, inputSchema: t.parameters })]));

  return async (entrada) => {
    const inicio = performance.now();
    const gasto: Gasto = { iteracoes: 0, tokens_entrada: 0, tokens_saida: 0, duracao_ms: 0 };
    const fechar = (): Gasto => ({ ...gasto, duracao_ms: Math.round(performance.now() - inicio) });
    let classificacao: Classificacao;
    try {
      classificacao = await analisar(entrada, gasto);
    } catch (erro) {
      // Resposta fora do formato: a biblioteca lança o erro antes de devolver a volta, mas ela foi cobrada.
      if (NoObjectGeneratedError.isInstance(erro)) somarTokens(gasto, erro.usage);
      registrar({ evento: 'analise_falhou', ...fechar() });
      throw erro;
    }
    registrar({ evento: 'analise_concluida', nivel_risco: classificacao.nivel_risco, ...fechar() });
    return classificacao;
  };

  // O loop em si. Vai somando em "gasto" o que cada volta consumiu.
  async function analisar({ mensagem, contato }: Parameters<Analisador>[0], gasto: Gasto): Promise<Classificacao> {
    const messages: ModelMessage[] = [
      {
        role: 'user',
        content: preencherPrompt(pedido, {
          contato: contato === null ? 'não informado' : neutralizarMarcacao(contato),
          mensagem: neutralizarMarcacao(mensagem),
        }),
      },
    ];

    const prazo = AbortSignal.timeout(tempoMaximoMs);
    const contexto: ContextoAnalise = { contato };

    for (let iteracao = 1; iteracao <= MAX_ITERACOES; iteracao++) {
      gasto.iteracoes = iteracao;
      const ultima = iteracao === MAX_ITERACOES;

      // 1. O modelo decide: pedir tools ou dar a classificação final.
      const passo = await generateText({
        model: modelo,
        system: sistema,
        messages,
        tools: toolsDoModelo,
        toolChoice: ultima ? 'none' : 'auto',
        output: Output.object({ schema: classificacaoSchema }),
        maxOutputTokens: MAX_TOKENS_RESPOSTA,
        abortSignal: prazo,
      });
      somarTokens(gasto, passo.usage);
      // Só a fala do modelo entra no histórico. Se ele pediu uma tool inexistente ou com argumentos
      // fora do schema, a biblioteca já cria uma resposta de erro própria; guardá-la e AINDA mandar a
      // nossa daria duas respostas para o mesmo pedido, e o provedor recusaria a conversa inteira.
      // Quem responde a TODO pedido de tool, válido ou não, é sempre o loop abaixo (uma vez cada).
      messages.push(...passo.responseMessages.filter((m) => m.role !== 'tool'));

      // 5. Condição de parada: nenhuma tool pedida => a resposta é a classificação, validada pelo schema.
      if (passo.toolCalls.length === 0) {
        return classificacaoSchema.parse(passo.output);
      }

      // 2 e 3. Executa cada tool pedida (com log) e 4. devolve os resultados ao modelo.
      const resultados: ToolResultPart[] = [];
      for (const chamada of passo.toolCalls) {
        let resultado: ResultadoTool;
        try {
          resultado = await antesDoPrazo(executarTool(porNome.get(chamada.toolName), chamada.toolName, chamada.input, contexto), prazo);
        } catch (erro) {
          // Prazo esgotado durante a tool: registra a chamada mesmo assim e encerra a análise (503).
          registrar({ evento: 'tool_call', iteracao, tool: chamada.toolName, argumentos: chamada.input, resultado: { ok: false, erro: 'prazo da análise esgotado' } });
          throw erro;
        }
        registrar({ evento: 'tool_call', iteracao, tool: chamada.toolName, argumentos: chamada.input, resultado });
        resultados.push({
          type: 'tool-result',
          toolCallId: chamada.toolCallId,
          toolName: chamada.toolName,
          output: { type: 'json', value: resultado },
        });
      }
      messages.push({ role: 'tool', content: resultados });
    }

    throw new ErroAgente(`O agente não concluiu a análise em ${MAX_ITERACOES} iterações`);
  }
}
