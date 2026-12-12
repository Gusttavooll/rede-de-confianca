// Normaliza o contato de quem mandou a mensagem, para o mesmo número escrito de jeitos diferentes
// ("(11) 99999-0000", "+55 11 99999 0000") virar uma única entrada na rede de contatos suspeitos.
const SO_CARACTERES_DE_TELEFONE = /^[\d\s()+.-]+$/;

export function normalizarContato(contato: string | undefined): string | null {
  const texto = contato?.trim();
  if (!texto) return null;

  if (SO_CARACTERES_DE_TELEFONE.test(texto)) {
    let digitos = texto.replace(/\D/g, '');
    // Número brasileiro sem DDI (10 ou 11 dígitos com DDD): acrescenta o 55.
    if (digitos.length === 10 || digitos.length === 11) digitos = `55${digitos}`;
    return digitos.length >= 8 ? digitos : null;
  }

  // E-mail, @perfil etc.: compara sem diferenciar maiúsculas.
  return texto.toLowerCase();
}
