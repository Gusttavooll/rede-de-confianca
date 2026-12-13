// Substitui o fetch por respostas fixas, para testar as telas sem backend.
import { vi } from 'vitest';

export type RespostaFalsa = { status: number; corpo: unknown };

export function apiFalsa(...respostas: RespostaFalsa[]) {
  const fila = [...respostas];
  const fetchFalso = vi.fn(async (_url: string, _init?: RequestInit) => {
    const r = fila.shift();
    if (!r) throw new Error('chamada inesperada à API');
    // 204 (deu certo, sem conteúdo) não pode ter corpo.
    const corpo = r.status === 204 ? null : JSON.stringify(r.corpo);
    return new Response(corpo, { status: r.status, headers: { 'Content-Type': 'application/json' } });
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

export const GUARDIAO_OK = { id: 'g1', nome: 'Ana Souza', email: 'ana@exemplo.com' };

// Um alerta como a API devolve. `mudar` troca só o que o teste precisa.
export function alertaFalso(mudar: Record<string, unknown> = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    protegido: { id: 'u1', nome: 'Maria da Silva' },
    mensagem: 'Oi mãe, troquei de número. Me faz um Pix de R$ 1.250?',
    classificacao: {
      canal: 'whatsapp',
      desculpa: 'troquei de número',
      valorPedido: 1250,
      nivelRisco: 'alto',
      sinais: ['diz ser um parente com número novo', 'pede Pix com urgência'],
    },
    rede: null,
    status: 'pendente',
    decisao: null,
    criadoEm: new Date().toISOString(),
    ...mudar,
  };
}
