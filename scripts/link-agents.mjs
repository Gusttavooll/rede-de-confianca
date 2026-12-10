// Liga .claude/skills e .claude/agents às pastas reais em .agents/.
// Motivo: o Claude Code lê .claude/, mas o projeto guarda skills e subagents em .agents/
// (estrutura pedida na rubrica). No Windows usamos "junction", que não exige administrador;
// em Linux/macOS é um symlink comum. Roda sozinho no `npm install` (script "prepare").
import { existsSync, lstatSync, mkdirSync, symlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const links = ['skills', 'agents'];

mkdirSync(join(root, '.claude'), { recursive: true });

for (const name of links) {
  const target = join(root, '.agents', name);
  const link = join(root, '.claude', name);

  if (existsSync(link) || isBrokenLink(link)) {
    continue;
  }

  symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir');
  console.log(`link criado: .claude/${name} -> .agents/${name}`);
}

function isBrokenLink(path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}
