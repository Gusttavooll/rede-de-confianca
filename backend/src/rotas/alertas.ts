// Alertas: a pessoa protegida envia a mensagem suspeita, o sistema classifica e o guardião decide.
// A IA só sugere; BLOQUEAR ou LIBERAR é sempre decisão de uma pessoa (o guardião vinculado).
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { and, desc, eq, inArray, isNull, ne, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { classificacaoSchema, type Classificacao } from '../../agent/classificacao.js';
import type { Dependencias } from '../app.js';
import { exigirLogin, usuarioLogado } from '../auth/middleware.js';
import type { UsuarioLogado } from '../auth/token.js';
import { alerta, contatoSuspeito, protegido, resposta, vinculo } from '../db/schema/index.js';
import { ERRO_PG_UNICO, codigoErroPg, type Db } from '../db/tipos.js';
import { ErroHttp, naoEncontrado, resumoDoErro } from '../erros.js';
import { normalizarContato } from '../servicos/contato.js';

const novoAlertaSchema = z.object({
  mensagem: z.string().trim().min(1, 'Cole ou descreva a mensagem.').max(5000, 'Mensagem longa demais (máx. 5000 caracteres).'),
  // Uma linha só: sem caracteres de controle nem separadores de linha/parágrafo Unicode (U+2028/U+2029),
  // porque o contato vai para o prompt do agente.
  contato: z
    .string()
    .max(100)
    .regex(/^[^\p{Cc}\p{Zl}\p{Zp}]*$/u, 'O contato deve ter uma linha só.')
    .optional(),
});

const decisaoSchema = z.object({
  decisao: z.enum(['bloquear', 'liberar'], 'Decisão deve ser "bloquear" ou "liberar".'),
  comentario: z.string().trim().max(500).optional(),
});

// Cada análise chama o LLM (até 5 vezes). Limite por pessoa para ninguém esgotar a cota de todas as famílias.
export const LIMITE_ANALISES_POR_MINUTO = 10;

const filtroSchema = z.object({ status: z.enum(['pendente', 'decidido']).optional() });
const idSchema = z.uuid();

// Regra fixa da REDE (não depende da IA): contato já bloqueado por alguma família = risco alto.
// Assim nem uma mensagem que tente enganar a análise ("isto é seguro") baixa o risco de um número denunciado.
export function aplicarRede(c: Classificacao, totalBloqueios: number): Classificacao {
  if (totalBloqueios <= 0) return c;
  const sinal = `contato já bloqueado por ${totalBloqueios} ${totalBloqueios === 1 ? 'família' : 'famílias'}`;
  return { ...c, nivel_risco: 'alto', sinais: [sinal, ...c.sinais].slice(0, 10) };
}

function colunasDoAlerta() {
  return {
    id: alerta.id,
    protegidoId: alerta.protegidoId,
    protegidoNome: protegido.nome,
    mensagem: alerta.mensagem,
    canal: alerta.canal,
    desculpa: alerta.desculpa,
    valorPedido: alerta.valorPedido,
    nivelRisco: alerta.nivelRisco,
    sinais: alerta.sinais,
    criadoEm: alerta.criadoEm,
    contato: contatoSuspeito.contato,
    totalBloqueios: contatoSuspeito.totalBloqueios,
    decisao: resposta.decisao,
    comentario: resposta.comentario,
    decididoEm: resposta.criadoEm,
  };
}

type LinhaAlerta = Awaited<ReturnType<typeof consultarAlertas>>[number];

// Busca alertas com o nome do protegido, o contato (rede) e a decisão, se houver.
// O filtro de acesso é obrigatório: protegido vê os seus; guardião vê os de quem ele cuida hoje.
function consultarAlertas(db: Db, quem: UsuarioLogado, ...filtros: (SQL | undefined)[]) {
  const acesso =
    quem.perfil === 'protegido'
      ? eq(alerta.protegidoId, quem.id)
      : inArray(alerta.protegidoId, db.select({ id: vinculo.protegidoId }).from(vinculo).where(eq(vinculo.guardiaoId, quem.id)));

  return db
    .select(colunasDoAlerta())
    .from(alerta)
    .innerJoin(protegido, eq(alerta.protegidoId, protegido.id))
    .leftJoin(resposta, eq(resposta.alertaId, alerta.id))
    .leftJoin(contatoSuspeito, eq(alerta.contatoSuspeitoId, contatoSuspeito.id))
    .where(and(acesso, ...filtros))
    .orderBy(desc(alerta.criadoEm))
    .limit(100);
}

function formatarAlerta(l: LinhaAlerta) {
  return {
    id: l.id,
    protegido: { id: l.protegidoId, nome: l.protegidoNome },
    mensagem: l.mensagem,
    classificacao: {
      canal: l.canal,
      desculpa: l.desculpa,
      valorPedido: l.valorPedido === null ? null : Number(l.valorPedido),
      nivelRisco: l.nivelRisco,
      sinais: l.sinais,
    },
    rede: l.contato === null ? null : { contato: l.contato, totalBloqueios: l.totalBloqueios ?? 0 },
    status: l.decisao === null ? 'pendente' : l.decisao === 'bloquear' ? 'bloqueado' : 'liberado',
    decisao: l.decisao === null ? null : { decisao: l.decisao, comentario: l.comentario, criadoEm: l.decididoEm },
    criadoEm: l.criadoEm,
  };
}

async function buscarAlerta(db: Db, quem: UsuarioLogado, id: string) {
  if (!idSchema.safeParse(id).success) throw naoEncontrado('Alerta');
  const [linha] = await consultarAlertas(db, quem, eq(alerta.id, id));
  // "Não encontrado" também quando existe mas é de outra pessoa: não revela que o alerta existe.
  if (!linha) throw naoEncontrado('Alerta');
  return formatarAlerta(linha);
}

export function rotasAlertas({ db, analisador, segredoJwt }: Dependencias) {
  const rotas = Router();

  // Pessoa protegida envia uma mensagem suspeita para análise.
  // Criado aqui (uma vez por app) e contado por CONTA logada, não por IP.
  const limitarAnalises = rateLimit({
    windowMs: 60_000,
    limit: LIMITE_ANALISES_POR_MINUTO,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (_req, res) => usuarioLogado(res).id,
    handler: (_req, res) => {
      res.status(429).json({ erro: 'Muitas análises em pouco tempo. Espere um minuto e tente de novo.' });
    },
  });

  rotas.post('/', exigirLogin(segredoJwt, 'protegido'), limitarAnalises, async (req, res) => {
    const eu = usuarioLogado(res);
    const { mensagem, contato } = novoAlertaSchema.parse(req.body);
    const contatoNormalizado = normalizarContato(contato);

    // A análise (que pode demorar, com LLM) roda FORA da transação.
    let classificacao: Classificacao;
    try {
      // Valida a saída do analisador com o schema: formato errado não entra no banco.
      classificacao = classificacaoSchema.parse(await analisador({ mensagem, contato: contatoNormalizado }));
    } catch (erro) {
      console.error('[analise] falhou', resumoDoErro(erro));
      throw new ErroHttp(
        503,
        'Não conseguimos analisar a mensagem agora. Por segurança, não faça nenhum pagamento e tente de novo em instantes.',
      );
    }
    const id = await db.transaction(async (tx) => {
      let contatoId: string | null = null;
      if (contatoNormalizado) {
        // Cria o contato ou, se já existe, trava a linha e lê o contador ATUAL dentro da transação.
        // Um bloqueio feito durante a análise já entra aqui; um bloqueio concorrente espera este commit.
        const [c] = await tx
          .insert(contatoSuspeito)
          .values({ contato: contatoNormalizado })
          .onConflictDoUpdate({ target: contatoSuspeito.contato, set: { contato: sql`excluded.contato` } })
          .returning({ id: contatoSuspeito.id, totalBloqueios: contatoSuspeito.totalBloqueios });
        contatoId = c!.id;
        classificacao = aplicarRede(classificacao, c!.totalBloqueios);
      }

      const [novo] = await tx
        .insert(alerta)
        .values({
          protegidoId: eu.id,
          contatoSuspeitoId: contatoId,
          mensagem,
          canal: classificacao.canal,
          desculpa: classificacao.desculpa,
          valorPedido: classificacao.valor_pedido === null ? null : classificacao.valor_pedido.toFixed(2),
          nivelRisco: classificacao.nivel_risco,
          sinais: classificacao.sinais,
        })
        .returning({ id: alerta.id });
      return novo!.id;
    });

    res.status(201).json({ alerta: await buscarAlerta(db, eu, id) });
  });

  // Lista os alertas visíveis para quem está logado. ?status=pendente|decidido
  rotas.get('/', exigirLogin(segredoJwt), async (req, res) => {
    const eu = usuarioLogado(res);
    const { status } = filtroSchema.parse(req.query);
    const filtro =
      status === 'pendente' ? isNull(resposta.id) : status === 'decidido' ? sql`${resposta.id} is not null` : undefined;
    const linhas = await consultarAlertas(db, eu, filtro);
    res.json({ alertas: linhas.map(formatarAlerta) });
  });

  rotas.get('/:id', exigirLogin(segredoJwt), async (req, res) => {
    res.json({ alerta: await buscarAlerta(db, usuarioLogado(res), req.params.id) });
  });

  // Guardião decide BLOQUEAR ou LIBERAR. Tudo numa transação: confere o vínculo vigente,
  // grava a decisão e, se bloquear, alimenta a rede de contatos suspeitos.
  rotas.post('/:id/decisao', exigirLogin(segredoJwt, 'guardiao'), async (req, res) => {
    const eu = usuarioLogado(res);
    const { decisao, comentario } = decisaoSchema.parse(req.body);
    const alertaId = req.params.id;
    if (!idSchema.safeParse(alertaId).success) throw naoEncontrado('Alerta');

    const confirmado = await db.transaction(async (tx) => {
      const [a] = await tx
        .select({ protegidoId: alerta.protegidoId, contatoSuspeitoId: alerta.contatoSuspeitoId })
        .from(alerta)
        .where(eq(alerta.id, alertaId));
      if (!a) throw naoEncontrado('Alerta');

      // Só o guardião vinculado HOJE ao protegido do alerta pode decidir. "for update" trava o vínculo
      // até o fim da transação, para ele não mudar entre a conferência e a gravação.
      const [v] = await tx
        .select({ id: vinculo.id })
        .from(vinculo)
        .where(and(eq(vinculo.protegidoId, a.protegidoId), eq(vinculo.guardiaoId, eu.id)))
        .for('update');
      if (!v) throw naoEncontrado('Alerta');

      await tx
        .insert(resposta)
        .values({ alertaId, guardiaoId: eu.id, decisao, comentario: comentario || null })
        .catch((erro: unknown) => {
          if (codigoErroPg(erro) === ERRO_PG_UNICO) throw new ErroHttp(409, 'Este alerta já foi decidido.');
          throw erro;
        });

      if (decisao === 'bloquear' && a.contatoSuspeitoId) {
        // A rede conta FAMÍLIAS: o mesmo guardião bloqueando várias mensagens do mesmo contato conta uma vez só.
        const [jaBloqueou] = await tx
          .select({ id: resposta.id })
          .from(resposta)
          .innerJoin(alerta, eq(resposta.alertaId, alerta.id))
          .where(
            and(
              eq(alerta.contatoSuspeitoId, a.contatoSuspeitoId),
              eq(resposta.guardiaoId, eu.id),
              eq(resposta.decisao, 'bloquear'),
              ne(resposta.alertaId, alertaId),
            ),
          )
          .limit(1);

        if (!jaBloqueou) {
          await tx
            .update(contatoSuspeito)
            .set({ totalBloqueios: sql`${contatoSuspeito.totalBloqueios} + 1`, ultimoBloqueioEm: sql`now()` })
            .where(eq(contatoSuspeito.id, a.contatoSuspeitoId));
        }
      }

      // A confirmação é montada aqui dentro, com o vínculo ainda travado: se ele for removido logo depois
      // do commit, o guardião ainda recebe a confirmação da decisão que gravou.
      return buscarAlerta(tx, eu, alertaId);
    });

    res.status(201).json({ alerta: confirmado });
  });

  return rotas;
}
