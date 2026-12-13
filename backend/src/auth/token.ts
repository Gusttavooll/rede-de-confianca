// Token de login (JWT): um "crachá" assinado pelo backend com o JWT_SECRET.
// Diz quem é a pessoa (id) e o perfil dela. Vale 7 dias.
import { SignJWT, jwtVerify } from 'jose';

export const PERFIS = ['protegido', 'guardiao'] as const;
export type Perfil = (typeof PERFIS)[number];
export type UsuarioLogado = { id: string; perfil: Perfil };

const chave = (segredo: string) => new TextEncoder().encode(segredo);

export function gerarToken(usuario: UsuarioLogado, segredo: string): Promise<string> {
  return new SignJWT({ perfil: usuario.perfil })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(usuario.id)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(chave(segredo));
}

// Devolve o usuário do token, ou null se o token for inválido, alterado ou vencido.
export async function lerToken(token: string, segredo: string): Promise<UsuarioLogado | null> {
  try {
    const { payload } = await jwtVerify(token, chave(segredo), { algorithms: ['HS256'] });
    const perfil = payload.perfil;
    if (typeof payload.sub !== 'string' || (perfil !== 'protegido' && perfil !== 'guardiao')) return null;
    return { id: payload.sub, perfil };
  } catch {
    return null;
  }
}
