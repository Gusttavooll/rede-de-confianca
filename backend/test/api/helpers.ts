// Sobe a API de verdade (Express) numa porta livre, com um banco PGlite novo, para testar as rotas por HTTP.
import type { AddressInfo } from 'node:net';
import { analisadorProvisorio } from '../../agent/analisador-provisorio.js';
import type { Analisador } from '../../agent/classificacao.js';
import { createApp } from '../../src/app.js';
import { criarBancoDeTeste } from '../db/helpers.js';

export const SEGREDO_TESTE = 'segredo-de-teste-com-pelo-menos-32-caracteres';

type Resposta = { status: number; corpo: Record<string, unknown> };
type Opcoes = { corpo?: unknown; token?: string; corpoBruto?: string };

export async function iniciarApi(opcoes: { analisador?: Analisador } = {}) {
  const banco = await criarBancoDeTeste();
  const app = createApp({
    db: banco.db,
    analisador: opcoes.analisador ?? analisadorProvisorio,
    segredoJwt: SEGREDO_TESTE,
  });
  const servidor = app.listen(0);
  await new Promise<void>((ok) => servidor.once('listening', () => ok()));
  const { port } = servidor.address() as AddressInfo;

  async function chamar(metodo: string, caminho: string, { corpo, token, corpoBruto }: Opcoes = {}): Promise<Resposta> {
    const headers: Record<string, string> = {};
    if (corpo !== undefined || corpoBruto !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    const res = await fetch(`http://localhost:${port}${caminho}`, {
      method: metodo,
      headers,
      body: corpoBruto ?? (corpo === undefined ? undefined : JSON.stringify(corpo)),
    });
    const texto = await res.text();
    return { status: res.status, corpo: texto ? (JSON.parse(texto) as Record<string, unknown>) : {} };
  }

  async function fechar() {
    await new Promise<void>((ok) => servidor.close(() => ok()));
    if (!banco.cliente.closed) await banco.cliente.close();
  }

  // Cria uma conta e devolve o token (atalho para os testes).
  async function criarConta(perfil: 'protegido' | 'guardiao', email: string, nome = 'Pessoa Teste') {
    const res = await chamar('POST', '/api/auth/cadastro', { corpo: { perfil, nome, email, senha: 'senha-segura-1' } });
    if (res.status !== 201) throw new Error(`cadastro falhou: ${JSON.stringify(res.corpo)}`);
    return { token: res.corpo.token as string, id: (res.corpo.usuario as { id: string }).id };
  }

  // Simula o banco caindo (para testar erros inesperados).
  async function derrubarBanco() {
    await banco.cliente.close();
  }

  return { chamar, fechar, criarConta, derrubarBanco, db: banco.db };
}

export type Api = Awaited<ReturnType<typeof iniciarApi>>;
