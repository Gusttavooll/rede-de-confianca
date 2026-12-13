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

export function salvarSessao(sessao: Sessao) {
  localStorage.setItem(CHAVE, JSON.stringify(sessao));
}

export function apagarSessao() {
  localStorage.removeItem(CHAVE);
}
