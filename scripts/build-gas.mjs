// Copia os módulos puros de src/ para apps-script/*.gs (o Apps Script carrega todos os .gs num escopo global).
// Os .gs gerados não são versionados; Code.gs é escrito à mão e versionado.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODULOS = ['core', 'periodo', 'regras', 'quadro', 'mensagens', 'backend'];
const destino = join(raiz, 'apps-script');
mkdirSync(destino, { recursive: true });
for (const m of MODULOS) {
  copyFileSync(join(raiz, 'src', m + '.js'), join(destino, m + '.gs'));
  console.log('src/' + m + '.js -> apps-script/' + m + '.gs');
}
