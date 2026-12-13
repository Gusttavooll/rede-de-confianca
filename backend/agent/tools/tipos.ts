// Formato comum das tools do agente (ver a skill criar-tool-do-agente).
// O modelo só enxerga name, description e o schema dos parâmetros; execute é código nosso.
import type { z } from 'zod';

// Valor que pode voltar para o modelo como JSON.
export type ValorJson = string | number | boolean | null | ValorJson[] | { [chave: string]: ValorJson };

// Toda tool devolve ok: true com os dados, ou ok: false com um erro curto. Nunca lança exceção.
export type ResultadoTool = { ok: true; [chave: string]: ValorJson } | { ok: false; erro: string };

// O que o LOOP sabe sobre a análise em andamento e o modelo não controla (vem da rota, não do LLM).
// Serve para a tool recusar pedidos fora do alerta (ex.: consultar na rede um número que não é o informado).
export type ContextoAnalise = { contato: string | null };

export type ToolDoAgente = {
  name: string;
  description: string;
  parameters: z.ZodObject;
  execute(args: unknown, contexto?: ContextoAnalise): Promise<ResultadoTool>;
};
