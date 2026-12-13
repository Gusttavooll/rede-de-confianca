// Guarda o login no navegador, para a pessoa não precisar entrar de novo a cada visita (o token vale 7 dias).
import { lerSessao, type Sessao } from './api/conta';

const CHAVE = 'rede-de-confianca:sessao';

export function carregarSessao(): Sessao | null {
  try {
    const salvo = localStorage.getItem(CHAVE);
    return salvo ? lerSessao(JSON.parse(salvo)) : null;
  } catch {
    return null;
  }
}

// O navegador pode bloquear o armazenamento (modo privado, cota cheia). Aí o login vale só nesta aba:
// devolve false, mas nunca impede de entrar ou sair.
export function salvarSessao(sessao: Sessao): boolean {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(sessao));
    return true;
  } catch {
    return false;
  }
}

export function apagarSessao(): boolean {
  try {
    localStorage.removeItem(CHAVE);
    return true;
  } catch {
    return false;
  }
}

export const CHAVE_SESSAO = CHAVE;
