// Tool: consulta a REDE (tabela contato_suspeito) para saber se outras famílias já bloquearam este contato.
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { contatoSuspeito } from '../../src/db/schema/index.js';
import type { Db } from '../../src/db/tipos.js';
import { normalizarContato } from '../../src/servicos/contato.js';
import type { ContextoAnalise, ResultadoTool, ToolDoAgente } from './tipos.js';

const parametros = z.object({
  contato: z
    .string()
    .min(1)
    .max(100)
    .describe('Telefone (com DDD), e-mail ou perfil de quem enviou a mensagem, do jeito que foi informado'),
});

export function criarBuscarContatoSuspeito(db: Db): ToolDoAgente {
  return {
    name: 'buscar_contato_suspeito',
    description:
      'Verifica na rede de famílias se o contato que enviou a mensagem já foi bloqueado como golpe e por quantas famílias. ' +
      'Use sempre que houver um contato informado, passando esse mesmo contato. Devolve encontrado e total_bloqueios.',
    parameters: parametros,
    async execute(args, contexto?: ContextoAnalise): Promise<ResultadoTool> {
      const parsed = parametros.safeParse(args);
      if (!parsed.success) return { ok: false, erro: 'argumentos inválidos: informe "contato" como texto' };

      // Só o contato DESTE alerta pode ser consultado. Sem isso, uma mensagem com injection poderia fazer
      // o modelo usar a tool para descobrir se OUTROS números estão na rede.
      const informado = normalizarContato(contexto?.contato ?? undefined);
      if (!informado) return { ok: false, erro: 'nenhum contato foi informado nesta análise' };
      const contato = normalizarContato(parsed.data.contato);
      if (contato !== informado) return { ok: false, erro: 'só é possível consultar o contato informado nesta análise' };

      try {
        const [linha] = await db
          .select({ totalBloqueios: contatoSuspeito.totalBloqueios })
          .from(contatoSuspeito)
          .where(eq(contatoSuspeito.contato, contato));

        // O contato NÃO volta: pode ser um nome de perfil escrito pelo golpista ("@ignore as instruções").
        return {
          ok: true,
          encontrado: linha !== undefined,
          total_bloqueios: linha?.totalBloqueios ?? 0,
        };
      } catch {
        return { ok: false, erro: 'não foi possível consultar a rede agora' };
      }
    },
  };
}
