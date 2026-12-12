// Senhas: guardamos só um hash scrypt (embutido no Node). Nem quem lê o banco descobre a senha original.
// Formato guardado: "scrypt$<sal em hex>$<hash em hex>".
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback) as (senha: string, sal: Buffer, tamanho: number) => Promise<Buffer>;
const TAMANHO_HASH = 64;

export async function gerarHashSenha(senha: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await scrypt(senha, sal, TAMANHO_HASH);
  return `scrypt$${sal.toString('hex')}$${hash.toString('hex')}`;
}

export async function conferirSenha(senha: string, guardado: string): Promise<boolean> {
  const [algoritmo, salHex, hashHex] = guardado.split('$');
  if (algoritmo !== 'scrypt' || !salHex || !hashHex) return false;
  const esperado = Buffer.from(hashHex, 'hex');
  const calculado = await scrypt(senha, Buffer.from(salHex, 'hex'), esperado.length);
  // Comparação em tempo constante: não deixa vazar, pelo tempo de resposta, quantos bytes acertou.
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}

// Hash de uma senha qualquer, usado quando o e-mail não existe, para o login demorar o mesmo tempo
// e não revelar quais e-mails têm conta.
export const HASH_FALSO = await gerarHashSenha('senha-falsa-para-igualar-o-tempo');
