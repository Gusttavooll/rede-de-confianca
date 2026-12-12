CREATE TYPE "public"."canal_mensagem" AS ENUM('whatsapp', 'sms', 'ligacao', 'email', 'rede_social', 'outro');--> statement-breakpoint
CREATE TYPE "public"."decisao_guardiao" AS ENUM('bloquear', 'liberar');--> statement-breakpoint
CREATE TYPE "public"."nivel_risco" AS ENUM('baixo', 'medio', 'alto');--> statement-breakpoint
CREATE TABLE "guardiao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"senha_hash" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guardiao_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "protegido" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"senha_hash" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "protegido_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "vinculo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"protegido_id" uuid NOT NULL,
	"guardiao_id" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vinculo_protegido_id_unique" UNIQUE("protegido_id")
);
--> statement-breakpoint
CREATE TABLE "alerta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"protegido_id" uuid NOT NULL,
	"contato_suspeito_id" uuid,
	"mensagem" text NOT NULL,
	"canal" "canal_mensagem" DEFAULT 'outro' NOT NULL,
	"desculpa" text,
	"valor_pedido" numeric(12, 2),
	"nivel_risco" "nivel_risco" NOT NULL,
	"sinais" text[] DEFAULT '{}'::text[] NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "valor_pedido_positivo" CHECK ("alerta"."valor_pedido" IS NULL OR "alerta"."valor_pedido" > 0)
);
--> statement-breakpoint
CREATE TABLE "contato_suspeito" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contato" text NOT NULL,
	"total_bloqueios" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_bloqueio_em" timestamp with time zone,
	CONSTRAINT "contato_suspeito_contato_unique" UNIQUE("contato"),
	CONSTRAINT "total_bloqueios_nao_negativo" CHECK ("contato_suspeito"."total_bloqueios" >= 0)
);
--> statement-breakpoint
CREATE TABLE "resposta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"alerta_id" uuid NOT NULL,
	"guardiao_id" uuid NOT NULL,
	"decisao" "decisao_guardiao" NOT NULL,
	"comentario" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "resposta_alerta_id_unique" UNIQUE("alerta_id")
);
--> statement-breakpoint
ALTER TABLE "vinculo" ADD CONSTRAINT "vinculo_protegido_id_protegido_id_fk" FOREIGN KEY ("protegido_id") REFERENCES "public"."protegido"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vinculo" ADD CONSTRAINT "vinculo_guardiao_id_guardiao_id_fk" FOREIGN KEY ("guardiao_id") REFERENCES "public"."guardiao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerta" ADD CONSTRAINT "alerta_protegido_id_protegido_id_fk" FOREIGN KEY ("protegido_id") REFERENCES "public"."protegido"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerta" ADD CONSTRAINT "alerta_contato_suspeito_id_contato_suspeito_id_fk" FOREIGN KEY ("contato_suspeito_id") REFERENCES "public"."contato_suspeito"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resposta" ADD CONSTRAINT "resposta_alerta_id_alerta_id_fk" FOREIGN KEY ("alerta_id") REFERENCES "public"."alerta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resposta" ADD CONSTRAINT "resposta_guardiao_id_guardiao_id_fk" FOREIGN KEY ("guardiao_id") REFERENCES "public"."guardiao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alerta_protegido_criado_idx" ON "alerta" USING btree ("protegido_id","criado_em" DESC NULLS LAST);