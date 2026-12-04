// Monta _site/: web/ inteiro + módulos puros de src/ (sem testes). Mesmo artefato do servidor local e do GitHub Pages.
import { cpSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODULOS = ['core', 'periodo', 'regras', 'quadro', 'mensagens', 'fluxo'];
const saida = join(raiz, '_site');
rmSync(saida, { recursive: true, force: true });
cpSync(join(raiz, 'web'), saida, { recursive: true });
mkdirSync(join(saida, 'src'), { recursive: true });
for (const m of MODULOS) copyFileSync(join(raiz, 'src', m + '.js'), join(saida, 'src', m + '.js'));
console.log('_site/ pronto (' + MODULOS.length + ' módulos de src/)');
