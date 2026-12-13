// Lista de tools entregue ao modelo pelo loop (backend/agent/loop.ts).
import type { Db } from '../../src/db/tipos.js';
import { criarBuscarContatoSuspeito } from './buscar_contato_suspeito.js';
import { consultar_padroes_golpe } from './consultar_padroes_golpe.js';
import type { ToolDoAgente } from './tipos.js';
import { verificar_links } from './verificar_links.js';

export function criarTools(db: Db): ToolDoAgente[] {
  return [criarBuscarContatoSuspeito(db), consultar_padroes_golpe, verificar_links];
}
