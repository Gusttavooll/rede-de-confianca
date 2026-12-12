ALTER TABLE "resposta" DROP CONSTRAINT "resposta_guardiao_id_guardiao_id_fk";
--> statement-breakpoint
ALTER TABLE "resposta" ALTER COLUMN "guardiao_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "resposta" ADD CONSTRAINT "resposta_guardiao_id_guardiao_id_fk" FOREIGN KEY ("guardiao_id") REFERENCES "public"."guardiao"("id") ON DELETE set null ON UPDATE no action;