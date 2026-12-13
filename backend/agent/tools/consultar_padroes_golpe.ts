// Tool: compara o texto com uma base de golpes conhecidos no Brasil e devolve o que bateu,
// com uma explicação simples e o jeito seguro de confirmar (para o guardião e a pessoa protegida).
import { z } from 'zod';
import type { ResultadoTool, ToolDoAgente } from './tipos.js';

type Padrao = { id: string; nome: string; indicios: RegExp; como_confirmar: string };

// Base própria, curta e explicável. Cada padrão diz COMO confirmar sem cair no golpe.
export const PADROES: Padrao[] = [
  {
    id: 'falso_parente',
    nome: 'Falso parente com número novo',
    indicios: /troquei de n[uú]mero|n[uú]mero novo|(celular|telefone) (quebrou|caiu|foi roubado|novo)|salva (esse|este) (n[uú]mero|contato)/,
    como_confirmar: 'Ligue para o número ANTIGO da pessoa (ou peça um áudio/vídeo ao vivo) antes de qualquer pagamento.',
  },
  {
    id: 'falsa_central',
    nome: 'Falsa central do banco',
    indicios: /central (do|de) (banco|cart[aã]o|seguran[cç]a)|conta (foi )?bloqueada|compra suspeita|gerente do banco|movimenta[cç][aã]o (estranha|suspeita)|cart[aã]o (foi )?clonado/,
    como_confirmar: 'Desligue e ligue você mesmo para o número que está atrás do cartão. Banco não pede senha, código nem transferência.',
  },
  {
    id: 'pedido_codigo',
    nome: 'Pedido de código ou senha',
    indicios: /c[oó]digo (de (verifica[cç][aã]o|seguran[cç]a)|que (chegou|vai chegar))|me (passa|manda|fala) o c[oó]digo|\bsenha\b|\btoken\b/,
    como_confirmar: 'Nunca passe código recebido por SMS ou senha para ninguém: isso dá acesso à sua conta ou ao seu WhatsApp.',
  },
  {
    id: 'urgencia_emergencia',
    nome: 'Emergência inventada',
    indicios: /sequestr|acidente|hospital|\bpreso\b|delegacia|advogado|fian[cç]a|cirurgia urgente/,
    como_confirmar: 'Desligue e ligue para o parente e para outra pessoa da família. Golpistas usam medo para apressar o pagamento.',
  },
  {
    id: 'premio_falso',
    nome: 'Prêmio ou benefício que cobra taxa',
    indicios: /ganhou|sorteado|pr[eê]mio|resgat(e|ar)|taxa (de )?(libera[cç][aã]o|entrega)|valores a receber|benef[ií]cio liberado/,
    como_confirmar: 'Ninguém cobra taxa para entregar prêmio. Valores a receber só se consultam em sites oficiais (gov.br, Banco Central).',
  },
  {
    id: 'cobranca_falsa',
    nome: 'Cobrança ou boleto falso',
    indicios: /boleto|d[ií]vida|protesto|nome (sujo|negativado)|conta de (luz|[aá]gua)|multa|pagamento (pendente|atrasado)|encomenda (retida|parada)|correios/,
    como_confirmar: 'Confira a cobrança no aplicativo ou site oficial da empresa, digitando o endereço você mesmo. Não pague pelo link recebido.',
  },
  {
    id: 'investimento_milagroso',
    nome: 'Investimento ou renda fácil',
    indicios: /lucro garantido|rend(e|imento) de \d+ ?%|dobr(a|ar) (o|seu) dinheiro|cripto|renda extra|ganhe r\$|trabalhe (de casa|curtindo)|curtir v[ií]deos/,
    como_confirmar: 'Promessa de lucro alto e garantido é golpe. Converse com a família antes de investir qualquer valor.',
  },
  {
    id: 'pix_errado',
    nome: 'Pix "por engano" para devolver',
    indicios: /pix (errado|por engano)|transferi (errado|por engano)|devolve (o|meu) pix/,
    como_confirmar:
      'Não faça um Pix novo para "devolver". Confira no aplicativo oficial do seu banco se o dinheiro entrou mesmo; se entrou, use a opção de devolução dentro daquela transação recebida ou fale com o banco.',
  },
];

const parametros = z.object({
  texto: z.string().min(1).max(5000).describe('O texto da mensagem suspeita (ou o trecho a comparar), exatamente como recebido'),
});

export const consultar_padroes_golpe: ToolDoAgente = {
  name: 'consultar_padroes_golpe',
  description:
    'Compara o texto com a base de golpes comuns no Brasil (falso parente, falsa central, código, prêmio, cobrança falsa etc.). ' +
    'Devolve os padrões encontrados com o nome do golpe e como confirmar com segurança. Use para toda mensagem analisada.',
  parameters: parametros,
  async execute(args): Promise<ResultadoTool> {
    const parsed = parametros.safeParse(args);
    if (!parsed.success) return { ok: false, erro: 'argumentos inválidos: informe "texto" (até 5000 caracteres)' };

    try {
      const texto = parsed.data.texto.toLowerCase();
      const encontrados = PADROES.filter((p) => p.indicios.test(texto)).map((p) => ({
        id: p.id,
        nome: p.nome,
        como_confirmar: p.como_confirmar,
      }));
      return { ok: true, total: encontrados.length, padroes: encontrados };
    } catch {
      return { ok: false, erro: 'falha ao comparar com os padrões' };
    }
  },
};
