// Cadastro e login (rotas /api/auth/*).
import { chamarApi, ehObjeto, ErroApi } from './cliente';

export type Perfil = 'protegido' | 'guardiao';
export type Usuario = { id: string; nome: string; email: string; perfil: Perfil };
export type Sessao = { token: string; usuario: Usuario };

export function lerUsuario(v: unknown): Usuario | null {
  if (!ehObjeto(v)) return null;
  const { id, nome, email, perfil } = v;
  if (typeof id !== 'string' || typeof nome !== 'string' || typeof email !== 'string') return null;
  if (perfil !== 'protegido' && perfil !== 'guardiao') return null;
  return { id, nome, email, perfil };
}

export function lerSessao(v: unknown): Sessao | null {
  if (!ehObjeto(v) || typeof v.token !== 'string' || v.token === '') return null;
  const usuario = lerUsuario(v.usuario);
  return usuario ? { token: v.token, usuario } : null;
}

function exigirSessao(dados: unknown): Sessao {
  const sessao = lerSessao(dados);
  if (!sessao) throw new ErroApi(500, 'Resposta inesperada do servidor. Tente de novo em instantes.');
  return sessao;
}

export async function criarConta(dados: { perfil: Perfil; nome: string; email: string; senha: string }) {
  return exigirSessao(await chamarApi('/auth/cadastro', { metodo: 'POST', corpo: dados }));
}

export async function entrar(dados: { perfil: Perfil; email: string; senha: string }) {
  return exigirSessao(await chamarApi('/auth/login', { metodo: 'POST', corpo: dados }));
}
