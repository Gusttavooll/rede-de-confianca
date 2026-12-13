// Substitui o fetch por respostas fixas, para testar as telas sem backend.
import { vi } from 'vitest';

export type RespostaFalsa = { status: number; corpo: unknown };

export function apiFalsa(...respostas: RespostaFalsa[]) {
  const fila = [...respostas];
  const fetchFalso = vi.fn(async (_url: string, _init?: RequestInit) => {
    const r = fila.shift();
    if (!r) throw new Error('chamada inesperada à API');
    return new Response(JSON.stringify(r.corpo), { status: r.status, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchFalso);
  return fetchFalso;
}

export function semInternet() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }),
  );
}

// O que o fetch recebeu na chamada n (0 = primeira).
export function chamada(fetchFalso: ReturnType<typeof apiFalsa>, n = 0) {
  const [url, init] = fetchFalso.mock.calls[n] ?? [];
  return { url, metodo: init?.method, corpo: init?.body ? JSON.parse(String(init.body)) : undefined, init };
}

export const SESSAO_OK = {
  token: 'token-de-teste',
  usuario: { id: 'u1', nome: 'Maria da Silva', email: 'maria@exemplo.com', perfil: 'protegido' },
};
