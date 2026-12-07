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

// Dois links: o registro completo (?acao=dados) só é pedido pelas telas do gestor, sempre com a chave.
test('só gestor.js e quadro.js pedem api.dados(, e sempre com a chave', () => {
  const TELAS = path.join(WEB, 'telas');
  fs.readdirSync(TELAS).filter((n) => /\.js$/.test(n)).forEach((n) => {
    const txt = fs.readFileSync(path.join(TELAS, n), 'utf8');
    const chamadas = txt.match(/api\.dados\([^)]*\)/g) || [];
    if (n === 'gestor.js' || n === 'quadro.js') {
      assert.ok(chamadas.length > 0, n + ' deveria pedir os dados com a chave');
      chamadas.forEach((c) => assert.equal(c, 'api.dados(chave)', n));
    } else {
      assert.deepEqual(chamadas, [], n + ' não pode pedir o registro completo');
      assert.doesNotMatch(txt, /\.publico\b|acao=dados/, n + ' não pode depender do registro completo');
    }
  });
});

test('api: dados manda a chave codificada e recusa sem chave; basico é público', () => {
  const app = fs.readFileSync(path.join(WEB, 'app.js'), 'utf8');
  assert.match(app, /'\?acao=dados&chave=' \+ encodeURIComponent\(chave\)/);
  assert.match(app, /'\?acao=basico'/);
  assert.match(app, /new Error\('ACESSO_RESTRITO'\)/);
  assert.doesNotMatch(app, /'\?acao=dados'\)/);
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /contestar\.js/);
});

test('quem preenche não vê corroborar nem contestar', () => {
  const TELAS = path.join(WEB, 'telas');
  fs.readdirSync(TELAS).filter((n) => /\.js$/.test(n)).forEach((n) => {
    const txt = fs.readFileSync(path.join(TELAS, n), 'utf8');
    assert.doesNotMatch(txt, /Eu servi com ele|CORROBORAR|CONTESTAR|TelaContestar|Isso está errado/, n);
  });
});
