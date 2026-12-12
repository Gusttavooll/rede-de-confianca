// Tabelas das pessoas: quem é protegido, quem é guardião e quem cuida de quem.
import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

// Pessoa protegida (ex.: a pessoa idosa que recebe a mensagem suspeita).
export const protegido = pgTable('protegido', {
  id: uuid('id').primaryKey().defaultRandom(),
  nome: text('nome').notNull(),
  // Guardado sempre em minúsculas (o backend normaliza antes de salvar).
  email: text('email').notNull().unique(),
  // Nunca a senha em texto puro: só o hash gerado no login/cadastro.
  senhaHash: text('senha_hash').notNull(),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
});

// Guardião: o familiar que decide BLOQUEAR ou LIBERAR.
export const guardiao = pgTable('guardiao', {
  id: uuid('id').primaryKey().defaultRandom(),
  nome: text('nome').notNull(),
  email: text('email').notNull().unique(),
  senhaHash: text('senha_hash').notNull(),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
});

// Vínculo: liga um protegido ao seu guardião.
// Regra do MVP: cada protegido tem UM guardião (unique em protegido_id);
// um guardião pode cuidar de vários protegidos.
export const vinculo = pgTable('vinculo', {
  id: uuid('id').primaryKey().defaultRandom(),
  protegidoId: uuid('protegido_id')
    .notNull()
    .unique()
    .references(() => protegido.id, { onDelete: 'cascade' }),
  guardiaoId: uuid('guardiao_id')
    .notNull()
    .references(() => guardiao.id, { onDelete: 'cascade' }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
});
