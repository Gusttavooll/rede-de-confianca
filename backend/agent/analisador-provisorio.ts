// Analisador PROVISÓRIO, por palavras-chave. Existe só para a API funcionar de ponta a ponta
// antes do agente com LLM (loop.ts). Devolve o mesmo contrato (classificacaoSchema) que o agente vai devolver.
import { VALOR_MAXIMO, classificacaoSchema, type Analisador, type Classificacao } from './classificacao.js';

const SINAIS: { sinal: string; padrao: RegExp; desculpa?: string }[] = [
  {
    sinal: 'diz que trocou de número',
    padrao: /troquei de n[uú]mero|n[uú]mero novo|meu (celular|telefone) (quebrou|caiu|foi roubado)/,
    desculpa: 'troquei de número',
  },
  { sinal: 'pede dinheiro ou transferência', padrao: /\bpix\b|transfer|dep[oó]sito|boleto|empr[eé]st|me manda r\$/ },
  { sinal: 'cria urgência', padrao: /urgente|agora mesmo|hoje ainda|r[aá]pido|o quanto antes/ },
  {
    sinal: 'fala em nome do banco',
    padrao: /\bbanco\b|central|gerente|conta (foi )?bloqueada|compra suspeita/,
    desculpa: 'problema na conta do banco',
  },
  { sinal: 'pede segredo', padrao: /n[aã]o conta (pra|para) ningu[eé]m|segredo|n[aã]o liga/ },
  { sinal: 'pede código ou senha', padrao: /c[oó]digo|senha|token/ },
];

function detectarCanal(texto: string): Classificacao['canal'] {
  if (/whats|\bzap\b/.test(texto)) return 'whatsapp';
  if (/\bsms\b/.test(texto)) return 'sms';
  if (/liga[cç][aã]o|ligou|telefonou/.test(texto)) return 'ligacao';
  if (/e-?mail/.test(texto)) return 'email';
  if (/instagram|facebook|tiktok/.test(texto)) return 'rede_social';
  return 'outro';
}

// Aceita "R$ 1250", "R$ 1.250", "R$ 1250,50" e "R$ 1.250,50".
// A forma com pontos exige pelo menos um grupo de milhar; senão "1250" seria lido como "125".
function detectarValor(texto: string): number | null {
  const achado = /r\$\s?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2}))?(?!\d)/.exec(texto);
  if (!achado?.[1]) return null;
  const valor = Number(`${achado[1].replaceAll('.', '')}.${achado[2] ?? '00'}`);
  // Valor impossível de guardar: melhor não informar do que quebrar a gravação.
  return valor > 0 && valor <= VALOR_MAXIMO ? valor : null;
}

export const analisadorProvisorio: Analisador = async ({ mensagem }) => {
  const texto = mensagem.toLowerCase();
  const encontrados = SINAIS.filter((s) => s.padrao.test(texto));
  const sinais = encontrados.map((s) => s.sinal);
  const nivel_risco = sinais.length >= 2 ? 'alto' : sinais.length === 1 ? 'medio' : 'baixo';

  return classificacaoSchema.parse({
    canal: detectarCanal(texto),
    desculpa: encontrados.find((s) => s.desculpa)?.desculpa ?? null,
    valor_pedido: detectarValor(texto),
    nivel_risco,
    sinais,
  });
};
