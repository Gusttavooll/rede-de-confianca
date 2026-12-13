// Carrega os prompts de backend/agent/prompts/*.md (nunca escritos direto no código).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// No build, a pasta prompts/ é copiada para dist/agent/prompts (ver script "build").
const PASTA = new URL('./prompts/', import.meta.url);

export function carregarPrompt(nome: string): string {
  return readFileSync(fileURLToPath(new URL(`${nome}.md`, PASTA)), 'utf8');
}

// Preenche {{chave}} no modelo do prompt. Os valores entram UMA vez: um "{{contato}}" escrito
// dentro da mensagem do golpista não é substituído de novo.
export function preencherPrompt(modelo: string, valores: Record<string, string>): string {
  return modelo.replace(/\{\{(\w+)\}\}/g, (_, chave: string) => {
    const valor = valores[chave];
    if (valor === undefined) throw new Error(`Prompt sem valor para {{${chave}}}`);
    return valor;
  });
}

// Impede que um texto vindo do golpista "feche" a caixa de dados ou abra uma falsa: TODO sinal de
// menor/maior (inclusive as versões largas ＜ ＞) vira ‹ ›, então nenhuma variação de tag funciona.
// Não apaga nada do texto: o agente precisa VER a tentativa como sinal de golpe.
export function neutralizarMarcacao(texto: string): string {
  return texto.replace(/[<＜]/g, '‹').replace(/[>＞]/g, '›');
}
