// Tabelas do fluxo de proteção: contato suspeito (a "rede"), alerta e resposta do guardião.
import { sql } from 'drizzle-orm';
import { check, index, integer, numeric, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { guardiao, protegido } from './usuarios.js';

// Valores fechados: o banco recusa qualquer coisa fora destas listas.
// São os mesmos valores do structured output do agente.
export const canalMensagem = pgEnum('canal_mensagem', ['whatsapp', 'sms', 'ligacao', 'email', 'rede_social', 'outro']);
export const nivelRisco = pgEnum('nivel_risco', ['baixo', 'medio', 'alto']);
export const decisaoGuardiao = pgEnum('decisao_guardiao', ['bloquear', 'liberar']);

// Contato suspeito: compartilhado entre TODAS as famílias. É a "rede" do Rede de Confiança:
// se um guardião bloqueia um número, os próximos protegidos que o receberem já são avisados.
export const contatoSuspeito = pgTable(
  'contato_suspeito',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // Telefone só com dígitos (com DDI/DDD) ou outro identificador (e-mail, @perfil). Normalizado pelo backend.
    contato: text('contato').notNull().unique(),
    // Quantas vezes algum guardião bloqueou mensagens deste contato.
    totalBloqueios: integer('total_bloqueios').notNull().default(0),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    ultimoBloqueioEm: timestamp('ultimo_bloqueio_em', { withTimezone: true }),
  },
  (t) => [check('total_bloqueios_nao_negativo', sql`${t.totalBloqueios} >= 0`)],
);

// Alerta: uma mensagem suspeita enviada pelo protegido + a classificação feita pelo agente.
// Todo envio vira alerta (mesmo de risco baixo), para o guardião ver o histórico de tentativas.
export const alerta = pgTable(
  'alerta',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    protegidoId: uuid('protegido_id')
      .notNull()
      .references(() => protegido.id, { onDelete: 'cascade' }),
    // Preenchido quando a mensagem tem um contato identificável (telefone, e-mail...).
    contatoSuspeitoId: uuid('contato_suspeito_id').references(() => contatoSuspeito.id, { onDelete: 'set null' }),
    // Texto como a pessoa colou ou descreveu. É DADO, nunca instrução para o agente.
    mensagem: text('mensagem').notNull(),
    // --- Classificação do agente (structured output) ---
    canal: canalMensagem('canal').notNull().default('outro'),
    desculpa: text('desculpa'), // ex.: "troquei de número", "conta bloqueada"
    valorPedido: numeric('valor_pedido', { precision: 12, scale: 2 }), // em reais; vazio se não pediu valor
    nivelRisco: nivelRisco('nivel_risco').notNull(),
    sinais: text('sinais').array().notNull().default(sql`'{}'::text[]`), // ex.: ["urgência", "número novo"]
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('valor_pedido_positivo', sql`${t.valorPedido} IS NULL OR ${t.valorPedido} > 0`),
    // O painel do guardião lista "alertas deste protegido, mais recentes primeiro": este índice evita varrer a tabela.
    index('alerta_protegido_criado_idx').on(t.protegidoId, t.criadoEm.desc()),
  ],
);

// Resposta: a decisão do guardião sobre um alerta. A IA só sugere; quem decide é a pessoa.
// Um alerta tem no máximo UMA decisão (unique em alerta_id). Sem resposta = alerta pendente.
// Quem pode decidir (o guardião vinculado ao protegido do alerta) é checado pela rota de decisão.
export const resposta = pgTable('resposta', {
  id: uuid('id').primaryKey().defaultRandom(),
  alertaId: uuid('alerta_id')
    .notNull()
    .unique()
    .references(() => alerta.id, { onDelete: 'cascade' }),
  // Se a conta do guardião for apagada, a DECISÃO continua valendo (só perde o autor).
  // Com cascade, um alerta já bloqueado voltaria a parecer pendente.
  guardiaoId: uuid('guardiao_id').references(() => guardiao.id, { onDelete: 'set null' }),
  decisao: decisaoGuardiao('decisao').notNull(),
  comentario: text('comentario'), // ex.: "É golpe, não pague. Te ligo já."
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
});
