// Única porta do frontend para o backend: tudo passa por /api (em desenvolvimento, o Vite repassa ao
// backend; ver vite.config.ts). O frontend nunca conhece chave de API nenhuma.

export type DetalheErro = { campo: string; problema: string };

// Erro com uma mensagem que pode ser mostrada para quem usa.
export class ErroApi extends Error {
  constructor(
    public readonly status: number,
    mensagem: string,
    public readonly detalhes: DetalheErro[] = [],
  ) {
    super(mensagem);
    this.name = 'ErroApi';
  }
}

export const SEM_CONEXAO = 'Não foi possível falar com o Rede de Confiança. Confira a internet e tente de novo.';

type Opcoes = { metodo?: 'GET' | 'POST' | 'DELETE'; corpo?: unknown; token?: string };

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function lerDetalhes(v: unknown): DetalheErro[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((d) =>
    ehObjeto(d) && typeof d.campo === 'string' && typeof d.problema === 'string'
      ? [{ campo: d.campo, problema: d.problema }]
      : [],
  );
}

// Faz a chamada e devolve o JSON da resposta (ainda não validado: quem chama valida o formato).
export async function chamarApi(caminho: string, { metodo = 'GET', corpo, token }: Opcoes = {}): Promise<unknown> {
  const cabecalhos: Record<string, string> = {};
  if (corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';
  if (token) cabecalhos.Authorization = `Bearer ${token}`;

  let resposta: Response;
  try {
    resposta = await fetch(`/api${caminho}`, {
      method: metodo,
      headers: cabecalhos,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new ErroApi(0, SEM_CONEXAO);
  }

  const dados: unknown = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const mensagem =
      ehObjeto(dados) && typeof dados.erro === 'string' ? dados.erro : 'Algo deu errado. Tente de novo em instantes.';
    throw new ErroApi(resposta.status, mensagem, ehObjeto(dados) ? lerDetalhes(dados.detalhes) : []);
  }
  return dados;
}

export { ehObjeto };
