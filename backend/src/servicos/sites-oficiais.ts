// Sites oficiais verificados: endereços que pertencem de fato à empresa ou ao órgão.
// Estar aqui só garante QUEM é o dono do site, não que tudo dentro dele é seguro (um anúncio falso na OLX
// continua sendo golpe). Por isso a tela diz "site oficial" e lembra de desconfiar de pedidos de dinheiro.
//
// Cuidado ao acrescentar: só entra domínio cujo dono controla TODOS os endereços aceitos.
// - qualquerSubdominio: true só quando nenhum terceiro publica conteúdo num subdomínio (bancos).
// - Serviços onde qualquer pessoa cria página (sites.google.com, docs.google.com, blogspot) ficam de fora:
//   golpistas usam esses endereços justamente por parecerem oficiais.
// - wa.me fica de fora: abre conversa com QUALQUER número (é o link do golpe do falso parente).
// - Redirecionadores (google.com/url?q=...) são barrados na rota, não aqui.

type SiteOficial = {
  nome: string;
  dominios: string[];
  qualquerSubdominio: boolean;
  // Nome da marca no endereço, para pegar imitações ("olx-pagamento.com").
  marca: RegExp;
};

export const SITES_OFICIAIS: readonly SiteOficial[] = [
  { nome: 'YouTube', dominios: ['youtube.com', 'm.youtube.com', 'youtu.be'], qualquerSubdominio: false, marca: /youtube|youtu-be/ },
  { nome: 'OLX', dominios: ['olx.com.br'], qualquerSubdominio: false, marca: /(^|[.-])olx/ },
  { nome: 'Mercado Livre', dominios: ['mercadolivre.com.br', 'mercadolivre.com'], qualquerSubdominio: false, marca: /mercadolivre|mercado-livre/ },
  { nome: 'Google', dominios: ['google.com', 'google.com.br', 'accounts.google.com'], qualquerSubdominio: false, marca: /(^|[.-])google/ },
  { nome: 'WhatsApp', dominios: ['whatsapp.com', 'web.whatsapp.com'], qualquerSubdominio: false, marca: /whatsapp|whats-app|wa\.me\./ },
  { nome: 'Instagram', dominios: ['instagram.com'], qualquerSubdominio: false, marca: /instagram/ },
  { nome: 'Facebook', dominios: ['facebook.com', 'm.facebook.com'], qualquerSubdominio: false, marca: /facebook/ },
  // Caixa antes do gov.br: www.caixa.gov.br é "Caixa".
  { nome: 'Caixa', dominios: ['caixa.gov.br'], qualquerSubdominio: true, marca: /(^|[.-])caixa/ },
  // Só os endereços federais mais usados. O resto do .gov.br (milhares de prefeituras e órgãos, às vezes
  // invadidos para hospedar golpe) não ganha selo e passa pela IA.
  {
    nome: 'Governo Federal (gov.br)',
    dominios: ['gov.br', 'sso.acesso.gov.br', 'meu.inss.gov.br'],
    qualquerSubdominio: false,
    marca: /(^|[.-])(govbr|gov-br|inss)([.-]|$)|gov\.br\./,
  },
  { nome: 'Itaú', dominios: ['itau.com.br'], qualquerSubdominio: true, marca: /ita[uú]/ },
  { nome: 'Bradesco', dominios: ['bradesco.com.br'], qualquerSubdominio: true, marca: /bradesco/ },
  { nome: 'Banco do Brasil', dominios: ['bb.com.br'], qualquerSubdominio: true, marca: /bancodobrasil|banco-do-brasil/ },
  { nome: 'Nubank', dominios: ['nubank.com.br'], qualquerSubdominio: true, marca: /nubank/ },
  { nome: 'Santander', dominios: ['santander.com.br'], qualquerSubdominio: true, marca: /santander/ },
  { nome: 'Correios', dominios: ['correios.com.br'], qualquerSubdominio: true, marca: /correios/ },
  { nome: 'Serasa', dominios: ['serasa.com.br'], qualquerSubdominio: true, marca: /serasa/ },
];

function pertence(host: string, site: SiteOficial): boolean {
  return site.dominios.some(
    (d) => host === d || host === `www.${d}` || (site.qualquerSubdominio && host.endsWith(`.${d}`)),
  );
}

// Nome do site oficial dono do endereço, ou null.
export function siteOficial(host: string): string | null {
  return SITES_OFICIAIS.find((s) => pertence(host, s))?.nome ?? null;
}

// Usa o nome de um site oficial sem ser ele (ex.: "youtube-premios.com"). Devolve o site imitado.
export function siteImitado(host: string): SiteOficial | null {
  if (siteOficial(host)) return null;
  return SITES_OFICIAIS.find((s) => s.marca.test(host)) ?? null;
}
