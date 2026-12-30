// Vínculo entre a pessoa protegida e o seu guardião.
// Segurança: quem cria o vínculo é a PESSOA PROTEGIDA (logada), informando o e-mail de quem ela confia.
// Se o guardião pudesse se vincular sozinho, um golpista criaria conta de "guardião", se ligaria à vítima
// e poderia LIBERAR o próprio golpe.
import { Router } from 'express';
import { ipKeyGenerator, rateLimit, type Options } from 'express-rate-limit';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Dependencias } from '../app.js';
import { exigirLogin, usuarioLogado } from '../auth/middleware.js';
import { guardiao, protegido, vinculo } from '../db/schema/index.js';
import { ERRO_PG_UNICO, codigoErroPg } from '../db/tipos.js';
import { ErroHttp } from '../erros.js';
import { emailSchema } from './auth.js';

const novoVinculoSchema = z.object({ emailGuardiao: emailSchema });

// A resposta diz se o e-mail é de um guardião (a pessoa precisa saber que digitou errado). Os limites
// dificultam usar isso para testar uma lista de e-mails: por conta (sobra para quem errou a digitação) e por
// endereço, porque criar conta é livre e quem testa listas criaria várias.
export const LIMITE_VINCULOS = 10;
export const LIMITE_VINCULOS_POR_ENDERECO = 30;
const JANELA_VINCULOS_MS = 15 * 60_000;

export function rotasVinculos({ db, segredoJwt }: Dependencias) {
  const rotas = Router();

  const opcoes: Partial<Options> = {
    windowMs: JANELA_VINCULOS_MS,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ erro: 'Muitas tentativas em pouco tempo. Confira o e-mail com o seu familiar e tente de novo em 15 minutos.' });
    },
  };
  const limitarConta = rateLimit({ ...opcoes, limit: LIMITE_VINCULOS, keyGenerator: (_req, res) => usuarioLogado(res).id });
  const limitarEndereco = rateLimit({
    ...opcoes,
    limit: LIMITE_VINCULOS_POR_ENDERECO,
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? 'desconhecido'),
  });

  // Pessoa protegida escolhe o seu guardião.
  rotas.post('/', exigirLogin(segredoJwt, 'protegido'), limitarConta, limitarEndereco, async (req, res) => {
    const eu = usuarioLogado(res);
    const { emailGuardiao } = novoVinculoSchema.parse(req.body);

    const [g] = await db
      .select({ id: guardiao.id, nome: guardiao.nome, email: guardiao.email })
      .from(guardiao)
      .where(eq(guardiao.email, emailGuardiao));
    if (!g) throw new ErroHttp(404, 'Não encontramos um guardião com este e-mail. Peça para ele criar a conta primeiro.');

    await db
      .insert(vinculo)
      .values({ protegidoId: eu.id, guardiaoId: g.id })
      .catch((erro: unknown) => {
        if (codigoErroPg(erro) === ERRO_PG_UNICO) {
          throw new ErroHttp(409, 'Você já tem um guardião. Remova o vínculo atual para escolher outro.');
        }
        throw erro;
      });

    res.status(201).json({ guardiao: g });
  });

  // Protegido: vê o seu guardião. Guardião: vê as pessoas de quem cuida.
  rotas.get('/', exigirLogin(segredoJwt), async (_req, res) => {
    const eu = usuarioLogado(res);

    if (eu.perfil === 'protegido') {
      const [linha] = await db
        .select({ id: guardiao.id, nome: guardiao.nome, email: guardiao.email })
        .from(vinculo)
        .innerJoin(guardiao, eq(vinculo.guardiaoId, guardiao.id))
        .where(eq(vinculo.protegidoId, eu.id));
      res.json({ guardiao: linha ?? null });
      return;
    }

    const protegidos = await db
      .select({ id: protegido.id, nome: protegido.nome, email: protegido.email })
      .from(vinculo)
      .innerJoin(protegido, eq(vinculo.protegidoId, protegido.id))
      .where(eq(vinculo.guardiaoId, eu.id))
      .orderBy(protegido.nome);
    res.json({ protegidos });
  });

  // Pessoa protegida remove o vínculo atual (para trocar de guardião).
  rotas.delete('/', exigirLogin(segredoJwt, 'protegido'), async (_req, res) => {
    const eu = usuarioLogado(res);
    const removidos = await db.delete(vinculo).where(eq(vinculo.protegidoId, eu.id)).returning({ id: vinculo.id });
    if (removidos.length === 0) throw new ErroHttp(404, 'Você ainda não tem um guardião.');
    res.status(204).end();
  });

  return rotas;
}
