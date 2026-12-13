import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { criarBuscarContatoSuspeito } from '../../agent/tools/buscar_contato_suspeito.js';
import type { ToolDoAgente } from '../../agent/tools/tipos.js';
import { contatoSuspeito } from '../../src/db/schema/index.js';
import { criarBancoDeTeste } from '../db/helpers.js';

let banco: Awaited<ReturnType<typeof criarBancoDeTeste>>;
let buscar: ToolDoAgente;

beforeEach(async () => {
  banco = await criarBancoDeTeste();
  buscar = criarBuscarContatoSuspeito(banco.db);
});
afterEach(async () => {
  if (!banco.cliente.closed) await banco.cliente.close();
});

describe('buscar_contato_suspeito', () => {
  it('encontra o contato bloqueado mesmo escrito de outro jeito', async () => {
    await banco.db.insert(contatoSuspeito).values({ contato: '5511988887777', totalBloqueios: 3 });
    const r = await buscar.execute({ contato: '(11) 98888-7777' });
    expect(r).toMatchObject({ ok: true, contato: '5511988887777', encontrado: true, total_bloqueios: 3 });
  });

  it('contato desconhecido: encontrado false e zero bloqueios', async () => {
    const r = await buscar.execute({ contato: '11 97777-6666' });
    expect(r).toMatchObject({ ok: true, encontrado: false, total_bloqueios: 0, ultimo_bloqueio_em: null });
  });

  it('argumento inválido devolve ok: false em vez de lançar erro', async () => {
    expect(await buscar.execute({})).toMatchObject({ ok: false });
    expect(await buscar.execute({ contato: 123 })).toMatchObject({ ok: false });
    expect(await buscar.execute({ contato: '   ' })).toMatchObject({ ok: false });
  });

  it('banco fora do ar: devolve ok: false, sem derrubar o agente', async () => {
    await banco.cliente.close();
    expect(await buscar.execute({ contato: '11988887777' })).toEqual({ ok: false, erro: 'não foi possível consultar a rede agora' });
  });
});
