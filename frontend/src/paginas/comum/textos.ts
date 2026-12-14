// Textos e formatos usados nas telas da pessoa protegida e do guardião.
import type { NivelRisco, StatusAlerta } from '../../api/alertas';

// O que a pessoa protegida lê no topo do resultado. A IA só sugere: mesmo no risco baixo,
// o texto manda esperar a família, nunca diz "pode pagar".
export const RISCO: Record<NivelRisco, { titulo: string; texto: string; curto: string }> = {
  alto: {
    titulo: 'Muito provável que seja golpe',
    texto: 'Não faça nenhum pagamento e não clique em links.',
    curto: 'Risco alto',
  },
  medio: {
    titulo: 'Cuidado: pode ser golpe',
    texto: 'Não pague nada até a sua família responder.',
    curto: 'Risco médio',
  },
  baixo: {
    titulo: 'Parece não ser golpe',
    texto: 'Mesmo assim, na dúvida, espere a resposta da sua família.',
    curto: 'Risco baixo',
  },
};

export const STATUS: Record<StatusAlerta, string> = {
  pendente: 'Esperando a família',
  bloqueado: 'Família bloqueou',
  liberado: 'Família liberou',
};

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const formatarReais = (valor: number) => reais.format(valor);

// "hoje, 14:30", "ontem, 09:05" ou "12/12, 18:00".
export function formatarQuando(iso: string, agora = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diferenca = Math.round((dia(agora) - dia(d)) / 86_400_000);
  if (diferenca === 0) return `hoje, ${hora}`;
  if (diferenca === 1) return `ontem, ${hora}`;
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${hora}`;
}

// Primeira parte da mensagem, para listas.
export function resumo(mensagem: string, tamanho = 70) {
  const uma = mensagem.replace(/\s+/g, ' ').trim();
  return uma.length > tamanho ? `${uma.slice(0, tamanho - 1)}…` : uma;
}

export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;
