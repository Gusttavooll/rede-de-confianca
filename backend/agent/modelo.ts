// Escolhe o modelo de LLM a partir das variáveis de ambiente (LLM_PROVIDER, LLM_MODEL, LLM_API_KEY).
// Trocar de provedor = instalar o pacote do provedor no AI SDK, adicionar um "case" aqui e rodar as evals.
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { LanguageModel } from 'ai';

export const PROVEDORES = ['google'] as const;

export type ConfigLlm = { provedor: string; modelo: string; chave: string };

export function criarModelo({ provedor, modelo, chave }: ConfigLlm): LanguageModel {
  switch (provedor) {
    case 'google':
      return createGoogleGenerativeAI({ apiKey: chave })(modelo);
    default:
      throw new Error(`LLM_PROVIDER "${provedor}" não suportado. Use um destes: ${PROVEDORES.join(', ')}`);
  }
}
