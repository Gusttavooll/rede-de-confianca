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
    // Mínimo de 1 centavo: 0,001 viraria 0,00 no banco (que exige valor > 0) e quebraria a gravação.
    .min(0.01)
    .max(VALOR_MAXIMO)
    .nullable()
    .describe('Valor em reais pedido na mensagem; null se não pediu valor'),
  nivel_risco: z.enum(NIVEIS_RISCO).describe('Risco de ser golpe'),
  sinais: z.array(z.string().max(120)).max(10).describe('Sinais de golpe encontrados, em linguagem simples'),
});

export type Classificacao = z.infer<typeof classificacaoSchema>;

// O que o analisador recebe: a mensagem e, se a pessoa informou, o contato que a enviou (já normalizado).
// Os dois são DADOS vindos de fora (escritos ou enviados por um possível golpista): nunca são instrução.
export type EntradaAnalise = { mensagem: string; contato: string | null };

// Qualquer analisador (o provisório por palavras-chave ou o agente com LLM) devolve a mesma classificação.
export type Analisador = (entrada: EntradaAnalise) => Promise<Classificacao>;
