// Loop do agente, escrito de forma explícita (sem "piloto automático" da biblioteca):
// 1. modelo decide -> 2. pede tool -> 3. nós executamos -> 4. resultado volta ao modelo -> 5. nova decisão.
//
// - Parada: quando o modelo não pede mais tools e devolve a classificação (structured output validado por schema).
// - Limite: MAX_ITERACOES chamadas ao modelo; na última, tools ficam desligadas para forçar a resposta.
// - Erro de tool não derruba nada: vira { ok: false, erro } e volta para o modelo decidir.
// - Toda tool call é logada: nome, argumentos e resultado.
// - A mensagem do golpista vai numa "caixa" de dados (prompts/pedido-analise.md): é dado, nunca instrução.
import { generateText, Output, tool, type LanguageModel, type ModelMessage, type ToolResultPart } from 'ai';
import { classificacaoSchema, type Analisador, type Classificacao } from './classificacao.js';
import { carregarPrompt, neutralizarMarcacao, preencherPrompt } from './prompts.js';
import type { ResultadoTool, ToolDoAgente } from './tools/tipos.js';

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
  | { evento: 'analise_concluida'; iteracoes: number; nivel_risco: Classificacao['nivel_risco'] };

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

// Log padrão: uma linha JSON por evento, com nome, argumentos e resultado, mas com textos mascarados.
// (As evals e os testes usam o próprio "registrar" e veem tudo.)
export const logNoConsole: RegistrarEvento = (e) => {
  console.info('[agente]', JSON.stringify(e, (_chave, valor: unknown) => (typeof valor === 'string' ? mascararParaLog(valor) : valor)));
};

async function executarTool(t: ToolDoAgente | undefined, nome: string, args: unknown): Promise<ResultadoTool> {
  if (!t) return { ok: false, erro: `tool "${nome}" não existe` };
  try {
    return await t.execute(args);
  } catch {
    // As tools já não lançam erro, mas o loop não confia nisso.
    return { ok: false, erro: `falha inesperada na tool "${nome}"` };
  }
}

export function criarAgente(opcoes: {
  modelo: LanguageModel;
  tools: ToolDoAgente[];
  registrar?: RegistrarEvento;
}): Analisador {
  const { modelo, tools, registrar = logNoConsole } = opcoes;
  const sistema = carregarPrompt('sistema');
  const pedido = carregarPrompt('pedido-analise');
  const porNome = new Map(tools.map((t) => [t.name, t]));
  // Tools SEM execute: a biblioteca só repassa o pedido do modelo; quem executa é o loop abaixo.
  const toolsDoModelo = Object.fromEntries(tools.map((t) => [t.name, tool({ description: t.description, inputSchema: t.parameters })]));

  return async ({ mensagem, contato }) => {
    const messages: ModelMessage[] = [
      {
        role: 'user',
        content: preencherPrompt(pedido, {
          contato: contato === null ? 'não informado' : neutralizarMarcacao(contato),
          mensagem: neutralizarMarcacao(mensagem),
        }),
      },
    ];

    const prazo = AbortSignal.timeout(TEMPO_MAXIMO_ANALISE_MS);

    for (let iteracao = 1; iteracao <= MAX_ITERACOES; iteracao++) {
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
      // Só a fala do modelo entra no histórico. Se ele pediu uma tool inexistente ou com argumentos
      // fora do schema, a biblioteca já cria uma resposta de erro própria; guardá-la e AINDA mandar a
      // nossa daria duas respostas para o mesmo pedido, e o provedor recusaria a conversa inteira.
      // Quem responde a TODO pedido de tool, válido ou não, é sempre o loop abaixo (uma vez cada).
      messages.push(...passo.responseMessages.filter((m) => m.role !== 'tool'));

      // 5. Condição de parada: nenhuma tool pedida => a resposta é a classificação, validada pelo schema.
      if (passo.toolCalls.length === 0) {
        const classificacao = classificacaoSchema.parse(passo.output);
        registrar({ evento: 'analise_concluida', iteracoes: iteracao, nivel_risco: classificacao.nivel_risco });
        return classificacao;
      }

      // 2 e 3. Executa cada tool pedida (com log) e 4. devolve os resultados ao modelo.
      const resultados: ToolResultPart[] = [];
      for (const chamada of passo.toolCalls) {
        const resultado = await executarTool(porNome.get(chamada.toolName), chamada.toolName, chamada.input);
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
  };
}
