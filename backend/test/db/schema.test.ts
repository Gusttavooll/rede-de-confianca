import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { alerta, contatoSuspeito, guardiao, protegido, resposta, vinculo } from '../../src/db/schema/index.js';
import { ERRO, criarBancoDeTeste, esperarErroDoBanco } from './helpers.js';

type Banco = Awaited<ReturnType<typeof criarBancoDeTeste>>;
let banco: Banco;

beforeEach(async () => {
  banco = await criarBancoDeTeste();
});

afterEach(async () => {
  await banco.cliente.close();
});

async function criarProtegido(email = 'maria@exemplo.com') {
  const [p] = await banco.db.insert(protegido).values({ nome: 'Maria', email, senhaHash: 'hash' }).returning();
  return p!;
}

async function criarGuardiao(email = 'ana@exemplo.com') {
  const [g] = await banco.db.insert(guardiao).values({ nome: 'Ana', email, senhaHash: 'hash' }).returning();
  return g!;
}

async function criarAlerta(protegidoId: string) {
  const [a] = await banco.db
    .insert(alerta)
    .values({ protegidoId, mensagem: 'Oi mãe, troquei de número', nivelRisco: 'alto' })
    .returning();
  return a!;
}

describe('migration inicial', () => {
  it('cria as 6 tabelas do modelo', async () => {
    const { rows } = await banco.cliente.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
    );
    expect(rows.map((r) => r.table_name)).toEqual([
      'alerta',
      'contato_suspeito',
      'guardiao',
      'protegido',
      'resposta',
      'vinculo',
    ]);
  });
});

describe('protegido e guardião', () => {
  it('recusa dois protegidos com o mesmo e-mail', async () => {
    await criarProtegido('maria@exemplo.com');
    await esperarErroDoBanco(criarProtegido('maria@exemplo.com'), ERRO.unico);
  });

  it('recusa dois guardiões com o mesmo e-mail', async () => {
    await criarGuardiao('ana@exemplo.com');
    await esperarErroDoBanco(criarGuardiao('ana@exemplo.com'), ERRO.unico);
  });
});

describe('vínculo', () => {
  it('permite um guardião cuidar de vários protegidos', async () => {
    const g = await criarGuardiao();
    const p1 = await criarProtegido('maria@exemplo.com');
    const p2 = await criarProtegido('jose@exemplo.com');

    await banco.db.insert(vinculo).values([
      { protegidoId: p1.id, guardiaoId: g.id },
      { protegidoId: p2.id, guardiaoId: g.id },
    ]);

    const vinculos = await banco.db.select().from(vinculo).where(eq(vinculo.guardiaoId, g.id));
    expect(vinculos).toHaveLength(2);
  });

  it('recusa um segundo guardião para o mesmo protegido (regra do MVP)', async () => {
    const p = await criarProtegido();
    const g1 = await criarGuardiao('ana@exemplo.com');
    const g2 = await criarGuardiao('carlos@exemplo.com');
    await banco.db.insert(vinculo).values({ protegidoId: p.id, guardiaoId: g1.id });

    await esperarErroDoBanco(banco.db.insert(vinculo).values({ protegidoId: p.id, guardiaoId: g2.id }), ERRO.unico);
  });
});

describe('alerta', () => {
  it('guarda a classificação do agente com sinais vazios por padrão', async () => {
    const p = await criarProtegido();
    const a = await criarAlerta(p.id);

    expect(a.canal).toBe('outro');
    expect(a.sinais).toEqual([]);
    expect(a.valorPedido).toBeNull();
  });

  it('recusa nível de risco fora de baixo/medio/alto', async () => {
    const p = await criarProtegido();
    // SQL direto de propósito: o TypeScript já impediria este valor no código.
    await esperarErroDoBanco(
      banco.db.execute(
        sql`insert into alerta (protegido_id, mensagem, nivel_risco) values (${p.id}, 'teste', 'altissimo')`,
      ),
      ERRO.valorInvalido,
    );
  });

  it('recusa canal fora da lista', async () => {
    const p = await criarProtegido();
    await esperarErroDoBanco(
      banco.db.execute(
        sql`insert into alerta (protegido_id, mensagem, nivel_risco, canal) values (${p.id}, 'teste', 'alto', 'pombo_correio')`,
      ),
      ERRO.valorInvalido,
    );
  });

  it('recusa valor pedido zero ou negativo', async () => {
    const p = await criarProtegido();
    await esperarErroDoBanco(
      banco.db.insert(alerta).values({ protegidoId: p.id, mensagem: 'teste', nivelRisco: 'alto', valorPedido: '-50' }),
      ERRO.check,
    );
  });

  it('recusa alerta de protegido que não existe', async () => {
    await esperarErroDoBanco(
      banco.db
        .insert(alerta)
        .values({ protegidoId: '00000000-0000-0000-0000-000000000000', mensagem: 'teste', nivelRisco: 'baixo' }),
      ERRO.chaveEstrangeira,
    );
  });

  it('apagar o protegido apaga os alertas e o vínculo dele', async () => {
    const p = await criarProtegido();
    const g = await criarGuardiao();
    await banco.db.insert(vinculo).values({ protegidoId: p.id, guardiaoId: g.id });
    await criarAlerta(p.id);

    await banco.db.delete(protegido).where(eq(protegido.id, p.id));

    expect(await banco.db.select().from(alerta)).toHaveLength(0);
    expect(await banco.db.select().from(vinculo)).toHaveLength(0);
  });
});

describe('contato suspeito (a rede)', () => {
  it('começa com zero bloqueios e não aceita contato repetido', async () => {
    const [c] = await banco.db.insert(contatoSuspeito).values({ contato: '5511999990000' }).returning();
    expect(c!.totalBloqueios).toBe(0);

    await esperarErroDoBanco(banco.db.insert(contatoSuspeito).values({ contato: '5511999990000' }), ERRO.unico);
  });

  it('recusa total de bloqueios negativo', async () => {
    await esperarErroDoBanco(
      banco.db.insert(contatoSuspeito).values({ contato: '5511999990000', totalBloqueios: -1 }),
      ERRO.check,
    );
  });

  it('apagar o contato mantém o alerta, só sem o vínculo com o contato', async () => {
    const p = await criarProtegido();
    const [c] = await banco.db.insert(contatoSuspeito).values({ contato: '5511999990000' }).returning();
    await banco.db
      .insert(alerta)
      .values({ protegidoId: p.id, contatoSuspeitoId: c!.id, mensagem: 'teste', nivelRisco: 'alto' });

    await banco.db.delete(contatoSuspeito).where(eq(contatoSuspeito.id, c!.id));

    const [a] = await banco.db.select().from(alerta);
    expect(a!.contatoSuspeitoId).toBeNull();
  });
});

describe('resposta do guardião', () => {
  it('aceita uma decisão e recusa uma segunda decisão para o mesmo alerta', async () => {
    const p = await criarProtegido();
    const g = await criarGuardiao();
    const a = await criarAlerta(p.id);

    await banco.db.insert(resposta).values({ alertaId: a.id, guardiaoId: g.id, decisao: 'bloquear' });

    await esperarErroDoBanco(
      banco.db.insert(resposta).values({ alertaId: a.id, guardiaoId: g.id, decisao: 'liberar' }),
      ERRO.unico,
    );
  });

  it('recusa decisão fora de bloquear/liberar', async () => {
    const p = await criarProtegido();
    const g = await criarGuardiao();
    const a = await criarAlerta(p.id);
    await esperarErroDoBanco(
      banco.db.execute(
        sql`insert into resposta (alerta_id, guardiao_id, decisao) values (${a.id}, ${g.id}, 'talvez')`,
      ),
      ERRO.valorInvalido,
    );
  });

  it('apagar o guardião mantém a decisão já tomada (o alerta não volta a ficar pendente)', async () => {
    const p = await criarProtegido();
    const g = await criarGuardiao();
    const a = await criarAlerta(p.id);
    await banco.db.insert(resposta).values({ alertaId: a.id, guardiaoId: g.id, decisao: 'bloquear' });

    await banco.db.delete(guardiao).where(eq(guardiao.id, g.id));

    const [r] = await banco.db.select().from(resposta).where(eq(resposta.alertaId, a.id));
    expect(r?.decisao).toBe('bloquear');
    expect(r?.guardiaoId).toBeNull();
  });
});
