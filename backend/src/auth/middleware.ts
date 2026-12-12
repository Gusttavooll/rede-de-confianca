// Protege rotas: exige o token no cabeçalho "Authorization: Bearer <token>" e, se pedido, um perfil.
import type { RequestHandler, Response } from 'express';
import { ErroHttp } from '../erros.js';
import { lerToken, type Perfil, type UsuarioLogado } from './token.js';

export function exigirLogin(segredoJwt: string, perfil?: Perfil): RequestHandler {
  return async (req, res, next) => {
    const cabecalho = req.headers.authorization;
    const token = cabecalho?.startsWith('Bearer ') ? cabecalho.slice('Bearer '.length) : undefined;
    const usuario = token ? await lerToken(token, segredoJwt) : null;

    if (!usuario) throw new ErroHttp(401, 'Faça login para continuar.');
    if (perfil && usuario.perfil !== perfil) {
      throw new ErroHttp(403, perfil === 'guardiao' ? 'Só o guardião pode fazer isso.' : 'Só a pessoa protegida pode fazer isso.');
    }

    res.locals.usuario = usuario;
    next();
  };
}

// Usuário logado da requisição atual (definido por exigirLogin).
export function usuarioLogado(res: Response): UsuarioLogado {
  const usuario = res.locals.usuario as UsuarioLogado | undefined;
  if (!usuario) throw new ErroHttp(401, 'Faça login para continuar.');
  return usuario;
}
