// Conferir links na hora (rota /api/links/verificar). O servidor só lê os endereços, nunca abre os sites.
import { chamarApi, ehObjeto, ErroApi } from './cliente';

export type ResultadoLink = {
  link: string;
  dominio: string | null;
  valido: boolean;
  sinais: string[];
  suspeito: boolean;
};

export type Conferencia = { resultados: ResultadoLink[]; suspeito: boolean; ignorados: number };

function lerResultado(r: unknown): ResultadoLink | null {
  if (
    !ehObjeto(r) ||
    typeof r.link !== 'string' ||
    typeof r.valido !== 'boolean' ||
    typeof r.suspeito !== 'boolean' ||
    !Array.isArray(r.sinais) ||
    !r.sinais.every((s) => typeof s === 'string')
  ) {
    return null;
  }
  return {
    link: r.link,
    dominio: typeof r.dominio === 'string' ? r.dominio : null,
    valido: r.valido,
    sinais: r.sinais,
    suspeito: r.suspeito,
  };
}

export async function verificarLinks(token: string, texto: string): Promise<Conferencia> {
  const dados = await chamarApi('/links/verificar', { metodo: 'POST', corpo: { texto }, token });
  const resultados = ehObjeto(dados) && Array.isArray(dados.resultados) ? dados.resultados.map(lerResultado) : [];
  if (
    !ehObjeto(dados) ||
    resultados.length === 0 ||
    resultados.some((r) => r === null) ||
    typeof dados.suspeito !== 'boolean' ||
    typeof dados.ignorados !== 'number'
  ) {
    throw new ErroApi(500, 'Resposta inesperada do servidor. Tente de novo em instantes.');
  }
  return { resultados: resultados as ResultadoLink[], suspeito: dados.suspeito, ignorados: dados.ignorados };
}
