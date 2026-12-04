const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path');
const WEB = path.join(__dirname, '..', 'web');

function arquivos(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return arquivos(p);
    return /\.js$/.test(e.name) || e.name === 'index.html' ? [p] : [];
  });
}

test('web_nao_usa_innerHTML', () => {
  assert.ok(fs.existsSync(WEB), 'web/ não encontrado');
  const lista = arquivos(WEB);
  assert.ok(lista.length > 0, 'web/ sem arquivos .js nem index.html');
  const proibidos = /innerHTML|outerHTML|insertAdjacentHTML|document\.write/;
  lista.forEach((f) => {
    const rel = path.relative(WEB, f);
    const txt = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(txt, proibidos, rel + ' usa API de HTML cru');
    if (rel === 'config.js') return;
    const urls = (txt.match(/https?:\/\/[^\s'"`)<>]*/g) || []).filter((u) => !u.startsWith('https://wa.me/'));
    assert.deepEqual(urls, [], rel + ' contém URL externa');
  });
});
