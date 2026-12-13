// Lê e valida as variáveis de ambiente do servidor. Falha cedo, com mensagem clara, se algo faltar.
import { z } from 'zod';

const opcional = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || undefined);

const esquema = z
  .object({
    NODE_ENV: z.string().optional(),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL não configurada'),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa ter pelo menos 32 caracteres'),
    PORT: z.coerce.number().int().positive().default(3000),
    LLM_PROVIDER: opcional,
    LLM_MODEL: opcional,
    LLM_API_KEY: opcional,
  })
  .superRefine((c, ctx) => {
    // Fecha por padrão: só desenvolvimento e testes podem rodar sem o LLM (análise provisória).
    // NODE_ENV vazio, "production" ou qualquer outro valor exige o agente com LLM.
    if (c.NODE_ENV === 'development' || c.NODE_ENV === 'test') return;
    for (const chave of ['LLM_PROVIDER', 'LLM_MODEL', 'LLM_API_KEY'] as const) {
      if (!c[chave]) ctx.addIssue({ code: 'custom', path: [chave], message: `${chave} é obrigatória (ou defina NODE_ENV=development para usar a análise provisória)` });
    }
  });

export type Config = z.infer<typeof esquema>;

export function lerConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const resultado = esquema.safeParse(env);
  if (!resultado.success) {
    const problemas = resultado.error.issues.map((i) => `- ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Configuração inválida no .env:\n${problemas}`);
  }
  return resultado.data;
}
