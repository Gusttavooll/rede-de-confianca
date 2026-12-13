// Tool: consulta a REDE (tabela contato_suspeito) para saber se outras famílias já bloquearam este contato.
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { contatoSuspeito } from '../../src/db/schema/index.js';
import type { Db } from '../../src/db/tipos.js';
import { normalizarContato } from '../../src/servicos/contato.js';
import type { ResultadoTool, ToolDoAgente } from './tipos.js';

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
      'Use sempre que houver um contato informado. Devolve encontrado, total_bloqueios e ultimo_bloqueio_em.',
    parameters: parametros,
    async execute(args): Promise<ResultadoTool> {
      const parsed = parametros.safeParse(args);
      if (!parsed.success) return { ok: false, erro: 'argumentos inválidos: informe "contato" como texto' };

      const contato = normalizarContato(parsed.data.contato);
      if (!contato) return { ok: false, erro: 'contato em formato não reconhecido' };

      try {
        const [linha] = await db
          .select({ totalBloqueios: contatoSuspeito.totalBloqueios, ultimoBloqueioEm: contatoSuspeito.ultimoBloqueioEm })
          .from(contatoSuspeito)
          .where(eq(contatoSuspeito.contato, contato));

        return {
          ok: true,
          contato,
          encontrado: linha !== undefined,
          total_bloqueios: linha?.totalBloqueios ?? 0,
          ultimo_bloqueio_em: linha?.ultimoBloqueioEm?.toISOString() ?? null,
        };
      } catch {
        return { ok: false, erro: 'não foi possível consultar a rede agora' };
      }
    },
  };
}
