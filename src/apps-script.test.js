// Teste de integração do apps-script/Code.gs com serviços do Apps Script simulados em memória.
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const vm = require('node:vm'); const crypto = require('node:crypto');
const { CABECALHOS } = require('./backend.js');

const SRC = ['backend.js', 'core.js', 'mensagens.js', 'periodo.js', 'quadro.js', 'regras.js'];
const CODE = path.join(__dirname, '..', 'apps-script', 'Code.gs');

function faixa(aba, r, c, nr, nc) {
  return {
    getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => {
      const l = aba.dados[r - 1 + i];
      return l && l[c - 1 + j] !== undefined ? l[c - 1 + j] : '';
    })),
    setValues(v) {
      v.forEach((linha, i) => {
        while (aba.dados.length < r + i) aba.dados.push([]);
        linha.forEach((x, j) => { aba.dados[r - 1 + i][c - 1 + j] = x; });
      });
      return this;
    },
    setNumberFormat() { return this; }
  };
}
function criarAba(nome, dados) {
  const aba = {
    dados,
    getName: () => nome,
    getLastRow: () => aba.dados.length,
    getLastColumn: () => Math.max(0, ...aba.dados.map((l) => l.length)),
    getRange: (r, c, nr = 1, nc = 1) => faixa(aba, r, c, nr, nc),
    getDataRange: () => faixa(aba, 1, 1, aba.dados.length, aba.getLastColumn()),
    appendRow(l) { aba.dados.push(l.slice()); return aba; }
  };
  return aba;
}

function ambiente({ ordemPassagens, lockOcupado } = {}) {
  const abas = {};
  Object.keys(CABECALHOS).forEach((n) => { abas[n] = criarAba(n, [(n === 'Passagens' && ordemPassagens) || CABECALHOS[n].slice()]); });
  abas.Turmas.dados.push(['1998', 'Turma Teste']);
  const cache = new Map();
  const ctx = vm.createContext({
    console: { error() {}, log() {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (n) => abas[n] || null }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
    CacheService: { getScriptCache: () => ({ get: (k) => (cache.has(k) ? cache.get(k) : null), put: (k, v) => cache.set(k, v), remove: (k) => cache.delete(k) }) },
    LockService: { getScriptLock: () => ({ waitLock() { if (lockOcupado) throw new Error('timeout'); }, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ conteudo: s, setMimeType() { return this; } }) },
    Utilities: { formatDate: () => '2026', getUuid: () => crypto.randomUUID() }
  });
  // Mesma ordem do Apps Script (alfabética), com Code.gs primeiro.
  vm.runInContext(fs.readFileSync(CODE, 'utf8'), ctx, { filename: 'Code.gs' });
  SRC.forEach((n) => vm.runInContext(fs.readFileSync(path.join(__dirname, n), 'utf8'), ctx, { filename: n }));
  const post = (corpo) => JSON.parse(ctx.doPost({ postData: { contents: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) } }).conteudo);
  const get = (parameter) => JSON.parse(ctx.doGet({ parameter }).conteudo);
  const linhas = (n) => {
    const [cab, ...resto] = abas[n].dados;
    return resto.map((l) => Object.fromEntries(cab.map((h, i) => [h, l[i]])));
  };
  return { abas, cache, post, get, linhas };
}

const AUTO = { tipo: 'REGISTRAR', idEnvio: 'teste-1',
  informante: { modo: 'PROPRIO', nomeGuerra: 'Silva', turma: 1998, whatsapp: '21999990000', chave: null, identidadesNoAparelho: [] },
  itens: [{ nomeGuerra: 'Silva', turma: 1998, ano: 2010, postos: ['Cap'], funcoes: ['INSTRUTOR'] },
    { nomeGuerra: 'Lima', turma: null, ano: 2010, postos: ['Cap'], funcoes: ['INSTRUTOR'] }] };

test('doPost: autocadastro grava, responde só a whitelist e é idempotente', () => {
  const amb = ambiente();
  amb.cache.set('dados', 'velho');
  const r = amb.post(AUTO);
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(r).sort(), ['avisar', 'avisos', 'erros', 'informanteChave', 'itens', 'ok']);
  assert.match(r.informanteChave, /^m_[0-9a-f]{10}$/);
  assert.equal(r.avisar.length, 1);
  assert.equal(amb.cache.has('dados'), false);
  const ps = amb.linhas('Passagens');
  assert.equal(ps.length, 2);
  const propria = ps.find((p) => p.chave === r.informanteChave);
  assert.equal(propria.status, 'CONFIRMADO');
  assert.equal(propria.confirmado_por, 'AUTODECLARADO');
  assert.equal(propria.postos, 'Cap');
  assert.equal(amb.linhas('Militares').length, 2);
  assert.equal(amb.linhas('Informantes')[0].whatsapp, '5521999990000');
  assert.equal(amb.linhas('Log')[0].resultado, 'OK');

  const r2 = amb.post(AUTO);
  assert.equal(r2.ok, true);
  assert.equal(amb.linhas('Passagens').length, 2);
  assert.equal(amb.linhas('Militares').length, 2);
  assert.equal(amb.linhas('Log').length, 2);
});

test('doPost: recusado vai para o Log e o reenvio com o mesmo idEnvio é processado', () => {
  const amb = ambiente();
  const ruim = JSON.parse(JSON.stringify(AUTO));
  ruim.informante.whatsapp = '123';
  const r = amb.post(ruim);
  assert.equal(r.ok, false);
  assert.deepEqual(r.erros, ['Informe um WhatsApp válido']);
  assert.equal(amb.linhas('Passagens').length, 0);
  assert.match(amb.linhas('Log')[0].resultado, /^RECUSADO/);
  assert.equal(amb.post(AUTO).ok, true);
  assert.equal(amb.linhas('Passagens').length, 2);
});

test('doPost: JSON inválido e lock ocupado são recusados e registrados', () => {
  const amb = ambiente();
  assert.deepEqual(amb.post('{oops').erros, ['Envio inválido']);
  assert.equal(amb.linhas('Log')[0].json, '{oops');
  const ocupado = ambiente({ lockOcupado: true });
  const r = ocupado.post(AUTO);
  assert.equal(r.ok, false);
  assert.match(r.erros[0], /ocupado/);
  assert.equal(ocupado.linhas('Passagens').length, 0);
  assert.match(ocupado.linhas('Log')[0].resultado, /^RECUSADO/);
});

test('doPost: alertas vão para a aba Alertas e não para a resposta', () => {
  const amb = ambiente();
  const sub = JSON.parse(JSON.stringify(AUTO));
  sub.informante.identidadesNoAparelho = ['m_outro'];
  const r = amb.post(sub);
  assert.doesNotMatch(JSON.stringify(r), /APARELHO|5521/);
  assert.equal(amb.linhas('Alertas')[0].tipo, 'APARELHO_MULTIPLAS_IDENTIDADES');
  assert.equal(amb.linhas('Alertas')[0].resolvido, '');
});

test('doGet dados: público, com cache de 300 s invalidado pelo POST', () => {
  const amb = ambiente();
  amb.post(AUTO);
  const d = amb.get({ acao: 'dados' });
  assert.equal(d.ok, true);
  assert.equal(d.anoAtual, 2026);
  assert.deepEqual(d.turmas, [{ ano: 1998, nome: 'Turma Teste' }]);
  assert.equal(d.publico.passagens.length, 2);
  assert.doesNotMatch(JSON.stringify(d), /5521|token|informadoPor/);
  assert.ok(amb.cache.has('dados'));
  amb.cache.set('dados', JSON.stringify({ ok: true, doCache: true }));
  assert.equal(amb.get({ acao: 'dados' }).doCache, true);
  amb.post(Object.assign({}, AUTO, { idEnvio: 'outro' }));
  assert.equal(amb.cache.has('dados'), false);
});

test('doGet confirmacao: token válido e inválido; ação desconhecida', () => {
  const amb = ambiente();
  const r = amb.post(AUTO);
  const lima = amb.linhas('Militares').find((m) => m.nome_guerra === 'LIMA');
  assert.equal(r.avisar[0].token, lima.token);
  const c = amb.get({ acao: 'confirmacao', token: lima.token });
  assert.equal(c.ok, true);
  assert.deepEqual(Object.keys(c.militar).sort(), ['chave', 'nomeGuerra', 'turma']);
  assert.equal(c.passagens.length, 1);
  assert.equal(c.passagens[0].informadoPor, undefined);
  assert.equal(c.passagens[0].nota, undefined);
  assert.deepEqual(amb.get({ acao: 'confirmacao', token: 'x' }), { ok: false, erro: 'Link de confirmação inválido' });
  assert.equal(amb.get({ acao: 'outra' }).ok, false);
});

test('colunas fora da ordem do modelo: lê e grava pelo nome do cabeçalho', () => {
  const amb = ambiente({ ordemPassagens: CABECALHOS.Passagens.slice().reverse() });
  amb.post(AUTO);
  assert.equal(amb.abas.Passagens.dados[0][0], 'atualizado_em');
  const ps = amb.linhas('Passagens');
  assert.equal(ps.length, 2);
  assert.ok(ps.every((p) => p.ano === 2010 && p.funcoes === 'INSTRUTOR'));
  const contest = { tipo: 'CONTESTAR', idEnvio: 'c1', passagemId: ps[1].id, motivo: 'ANO', texto: 'Foi 2011',
    informante: Object.assign({}, AUTO.informante, { chave: null }) };
  assert.equal(amb.post(contest).ok, true);
  assert.equal(amb.linhas('Passagens').find((p) => p.id === ps[1].id).status, 'DIVERGENTE');
});
