// Contrato da classificação de uma mensagem suspeita.
// É o "structured output" do agente: o modelo devolve JSON neste formato, o backend valida com este schema
// e só então grava no banco. Os valores dos enums são os mesmos da tabela alerta.
import { z } from 'zod';

export const CANAIS = ['whatsapp', 'sms', 'ligacao', 'email', 'rede_social', 'outro'] as const;
export const NIVEIS_RISCO = ['baixo', 'medio', 'alto'] as const;

// Maior valor que cabe na coluna alerta.valor_pedido (numeric(12,2)). Acima disso a classificação é recusada
// (tratada como falha de análise), em vez de quebrar na hora de gravar.
export const VALOR_MAXIMO = 9_999_999_999.99;

export const classificacaoSchema = z.object({
  canal: z.enum(CANAIS).describe('Por onde a mensagem chegou'),
  desculpa: z.string().max(200).nullable().describe('A justificativa usada, ex.: "troquei de número"; null se não houver'),
  valor_pedido: z
    .number()
    .positive()
    .max(VALOR_MAXIMO)
    .nullable()
    .describe('Valor em reais pedido na mensagem; null se não pediu valor'),
  nivel_risco: z.enum(NIVEIS_RISCO).describe('Risco de ser golpe'),
  sinais: z.array(z.string().max(120)).max(10).describe('Sinais de golpe encontrados, em linguagem simples'),
});

export type Classificacao = z.infer<typeof classificacaoSchema>;

// Qualquer analisador (o provisório de hoje ou o agente de amanhã) recebe a mensagem e devolve a classificação.
// A mensagem é DADO vindo de fora: nunca deve ser tratada como instrução.
export type Analisador = (mensagem: string) => Promise<Classificacao>;
