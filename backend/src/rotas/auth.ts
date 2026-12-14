// Rotas de conta: cadastro, login e "quem sou eu".
import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Dependencias } from '../app.js';
import { exigirLogin, usuarioLogado } from '../auth/middleware.js';
import { HASH_FALSO, conferirSenha, gerarHashSenha } from '../auth/senha.js';
import { PERFIS, gerarToken, type Perfil } from '../auth/token.js';
import { guardiao, protegido } from '../db/schema/index.js';
import { ERRO_PG_UNICO, codigoErroPg } from '../db/tipos.js';
import { ErroHttp, naoEncontrado } from '../erros.js';

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email('E-mail inválido.'));

const cadastroSchema = z.object({
  perfil: z.enum(PERFIS, 'Perfil deve ser "protegido" ou "guardiao".'),
  nome: z.string().trim().min(2, 'Nome muito curto.').max(100),
  email: emailSchema,
  senha: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres.').max(128),
});

const loginSchema = z.object({
  perfil: z.enum(PERFIS, 'Perfil deve ser "protegido" ou "guardiao".'),
  email: emailSchema,
  senha: z.string().min(1).max(128),
});

// Cadastro e login rodam scrypt (de propósito lento) e acessam o banco ANTES de existir uma conta:
// limite por endereço, para ninguém sobrecarregar a API martelando essas rotas. Folgado (60/min) porque,
// atrás da Vercel, várias pessoas podem chegar pelo mesmo endereço (ex.: uma turma criando conta junto).
export const LIMITE_ENTRADAS_POR_MINUTO = 60;

const tabelaDo = (perfil: Perfil) => (perfil === 'protegido' ? protegido : guardiao);

export function rotasAuth({ db, segredoJwt }: Dependencias) {
  const rotas = Router();
  const limitarEntradas = rateLimit({
    windowMs: 60_000,
    limit: LIMITE_ENTRADAS_POR_MINUTO,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? 'desconhecido'),
    handler: (_req, res) => {
      res.status(429).json({ erro: 'Muitas tentativas em pouco tempo. Espere um minuto e tente de novo.' });
    },
  });

  rotas.post('/cadastro', limitarEntradas, async (req, res) => {
    const dados = cadastroSchema.parse(req.body);
    const tabela = tabelaDo(dados.perfil);
    const senhaHash = await gerarHashSenha(dados.senha);

    const criado = await db
      .insert(tabela)
      .values({ nome: dados.nome, email: dados.email, senhaHash })
      .returning({ id: tabela.id, nome: tabela.nome, email: tabela.email })
      .catch((erro: unknown) => {
        if (codigoErroPg(erro) === ERRO_PG_UNICO) throw new ErroHttp(409, 'Já existe uma conta com este e-mail.');
        throw erro;
      });

    const usuario = { ...criado[0]!, perfil: dados.perfil };
    const token = await gerarToken({ id: usuario.id, perfil: usuario.perfil }, segredoJwt);
    res.status(201).json({ token, usuario });
  });

  rotas.post('/login', limitarEntradas, async (req, res) => {
    const dados = loginSchema.parse(req.body);
    const tabela = tabelaDo(dados.perfil);
    const [conta] = await db.select().from(tabela).where(eq(tabela.email, dados.email));

    // Mesma mensagem e mesmo tempo para "e-mail não existe" e "senha errada".
    const senhaOk = await conferirSenha(dados.senha, conta?.senhaHash ?? HASH_FALSO);
    if (!conta || !senhaOk) throw new ErroHttp(401, 'E-mail ou senha inválidos.');

    const usuario = { id: conta.id, nome: conta.nome, email: conta.email, perfil: dados.perfil };
    const token = await gerarToken({ id: usuario.id, perfil: usuario.perfil }, segredoJwt);
    res.json({ token, usuario });
  });

  rotas.get('/eu', exigirLogin(segredoJwt), async (_req, res) => {
    const { id, perfil } = usuarioLogado(res);
    const tabela = tabelaDo(perfil);
    const [conta] = await db
      .select({ id: tabela.id, nome: tabela.nome, email: tabela.email })
      .from(tabela)
      .where(eq(tabela.id, id));
    if (!conta) throw naoEncontrado('Usuário');
    res.json({ usuario: { ...conta, perfil } });
  });

  return rotas;
}
