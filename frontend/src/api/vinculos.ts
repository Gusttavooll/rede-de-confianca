// Vínculo da pessoa protegida com o seu guardião (rotas /api/vinculos).
// Quem escolhe é sempre a pessoa protegida: o guardião nunca se vincula sozinho.
import { chamarApi, ehObjeto, ErroApi } from './cliente';

export type Guardiao = { id: string; nome: string; email: string };

function lerGuardiao(v: unknown): Guardiao | null {
  if (!ehObjeto(v)) return null;
  const { id, nome, email } = v;
  return typeof id === 'string' && typeof nome === 'string' && typeof email === 'string' ? { id, nome, email } : null;
}

const respostaEstranha = () => new ErroApi(500, 'Resposta inesperada do servidor. Tente de novo em instantes.');

// O guardião de quem está logado (pessoa protegida), ou null se ainda não escolheu.
export async function buscarMeuGuardiao(token: string): Promise<Guardiao | null> {
  const dados = await chamarApi('/vinculos', { token });
  if (!ehObjeto(dados) || !('guardiao' in dados)) throw respostaEstranha();
  if (dados.guardiao === null) return null;
  const g = lerGuardiao(dados.guardiao);
  if (!g) throw respostaEstranha();
  return g;
}

export async function escolherGuardiao(token: string, emailGuardiao: string): Promise<Guardiao> {
  const dados = await chamarApi('/vinculos', { metodo: 'POST', corpo: { emailGuardiao }, token });
  const g = ehObjeto(dados) ? lerGuardiao(dados.guardiao) : null;
  if (!g) throw respostaEstranha();
  return g;
}

export async function removerGuardiao(token: string): Promise<void> {
  await chamarApi('/vinculos', { metodo: 'DELETE', token });
}

export type Protegido = { id: string; nome: string; email: string };

// Pessoas que escolheram quem está logado (guardião) como familiar.
export async function listarProtegidos(token: string): Promise<Protegido[]> {
  const dados = await chamarApi('/vinculos', { token });
  if (!ehObjeto(dados) || !Array.isArray(dados.protegidos)) throw respostaEstranha();
  const lista = dados.protegidos.map(lerGuardiao);
  if (lista.some((p) => p === null)) throw respostaEstranha();
  return lista as Protegido[];
}
