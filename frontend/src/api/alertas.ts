// Alertas: a pessoa protegida envia a mensagem suspeita e acompanha a decisão da família (rotas /api/alertas).
import { chamarApi, ehObjeto, ErroApi } from './cliente';

export type NivelRisco = 'baixo' | 'medio' | 'alto';
export type StatusAlerta = 'pendente' | 'bloqueado' | 'liberado';

export type Alerta = {
  id: string;
  protegido: { id: string; nome: string };
  mensagem: string;
  classificacao: {
    canal: string;
    desculpa: string | null;
    valorPedido: number | null;
    nivelRisco: NivelRisco;
    sinais: string[];
  };
  rede: { contato: string; totalBloqueios: number } | null;
  status: StatusAlerta;
  decisao: { decisao: 'bloquear' | 'liberar'; comentario: string | null; criadoEm: string } | null;
  criadoEm: string;
};

const NIVEIS: readonly NivelRisco[] = ['baixo', 'medio', 'alto'];
const STATUS: readonly StatusAlerta[] = ['pendente', 'bloqueado', 'liberado'];

const texto = (v: unknown): v is string => typeof v === 'string';
const textoOuNulo = (v: unknown): v is string | null => v === null || typeof v === 'string';

// Confere o formato do alerta que veio da API. Formato estranho vira null (e a tela mostra um erro).
export function lerAlerta(v: unknown): Alerta | null {
  if (!ehObjeto(v)) return null;
  const { id, protegido, mensagem, classificacao: c, rede, status, decisao, criadoEm } = v;
  if (!texto(id) || !texto(mensagem) || !texto(criadoEm)) return null;
  if (!ehObjeto(protegido) || !texto(protegido.id) || !texto(protegido.nome)) return null;
  if (!STATUS.some((s) => s === status)) return null;

  if (!ehObjeto(c) || !texto(c.canal) || !textoOuNulo(c.desculpa)) return null;
  const nivelRisco = NIVEIS.find((n) => n === c.nivelRisco);
  if (!nivelRisco) return null;
  if (c.valorPedido !== null && typeof c.valorPedido !== 'number') return null;
  if (!Array.isArray(c.sinais) || !c.sinais.every(texto)) return null;

  let redeLida: Alerta['rede'] = null;
  if (rede !== null) {
    if (!ehObjeto(rede) || !texto(rede.contato) || typeof rede.totalBloqueios !== 'number') return null;
    redeLida = { contato: rede.contato, totalBloqueios: rede.totalBloqueios };
  }

  let decisaoLida: Alerta['decisao'] = null;
  if (decisao !== null) {
    if (!ehObjeto(decisao) || !textoOuNulo(decisao.comentario) || !texto(decisao.criadoEm)) return null;
    if (decisao.decisao !== 'bloquear' && decisao.decisao !== 'liberar') return null;
    decisaoLida = { decisao: decisao.decisao, comentario: decisao.comentario, criadoEm: decisao.criadoEm };
  }

  return {
    id,
    protegido: { id: protegido.id, nome: protegido.nome },
    mensagem,
    classificacao: {
      canal: c.canal,
      desculpa: c.desculpa,
      valorPedido: c.valorPedido,
      nivelRisco,
      sinais: c.sinais,
    },
    rede: redeLida,
    status: status as StatusAlerta,
    decisao: decisaoLida,
    criadoEm,
  };
}

const respostaEstranha = () => new ErroApi(500, 'Resposta inesperada do servidor. Tente de novo em instantes.');

function exigirAlerta(dados: unknown): Alerta {
  const a = ehObjeto(dados) ? lerAlerta(dados.alerta) : null;
  if (!a) throw respostaEstranha();
  return a;
}

export async function enviarMensagem(token: string, dados: { mensagem: string; contato?: string }) {
  return exigirAlerta(await chamarApi('/alertas', { metodo: 'POST', corpo: dados, token }));
}

export async function buscarAlerta(token: string, id: string) {
  return exigirAlerta(await chamarApi(`/alertas/${encodeURIComponent(id)}`, { token }));
}

export async function listarAlertas(token: string, status?: 'pendente' | 'decidido'): Promise<Alerta[]> {
  const dados = await chamarApi(status ? `/alertas?status=${status}` : '/alertas', { token });
  if (!ehObjeto(dados) || !Array.isArray(dados.alertas)) throw respostaEstranha();
  const alertas = dados.alertas.map(lerAlerta);
  if (alertas.some((a) => a === null)) throw respostaEstranha();
  return alertas as Alerta[];
}

// Guardião decide BLOQUEAR ou LIBERAR (só o guardião do vínculo vigente; 409 se já foi decidido).
export async function decidirAlerta(
  token: string,
  id: string,
  decisao: 'bloquear' | 'liberar',
  comentario?: string,
): Promise<Alerta> {
  const corpo = comentario ? { decisao, comentario } : { decisao };
  return exigirAlerta(
    await chamarApi(`/alertas/${encodeURIComponent(id)}/decisao`, { metodo: 'POST', corpo, token }),
  );
}
