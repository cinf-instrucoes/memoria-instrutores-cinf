const test = require('node:test'); const assert = require('node:assert/strict'); const q = require('./quadro.js');

const mil = (chave, nomeGuerra, turma = null) => ({ chave, nomeGuerra, turma });
const pas = (id, chave, ano, extra = {}) => ({
  id, chave, ano, postos: ['Cap'], funcoes: ['INSTRUTOR'], funcaoOutra: '', status: 'CONFIRMADO',
  autodeclarado: false, nCorroboracoes: 0, corroboradoPor: [], ...extra
});
const pub = (militares, passagens) => ({ militares, passagens });
const ano = (quadro, a) => quadro.find((x) => x.ano === a);

test('reexporta rotulo e rotuloCurto', () => {
  assert.equal(q.rotulo(['Cap', 'Maj'], 'SILVA', 1998), 'Cap/Maj SILVA (T 1998)');
  assert.equal(q.rotulo(['Cap'], 'LIMA', null), 'Cap LIMA');
  assert.equal(q.rotuloCurto(['TC'], 'COSTA'), 'TC COSTA');
});

test('montarQuadro: ordem decrescente e lacunas de ano vazio', () => {
  const quadro = q.montarQuadro(pub([], []), 2008, 2010);
  assert.deepEqual(quadro.map((x) => x.ano), [2010, 2009, 2008]);
  assert.deepEqual(quadro[0].lacunas, ['CMT', 'QEMA2', 'INSTRUTORES']);
  assert.deepEqual(quadro[0].alertas, []);
});

test('montarQuadro: prioridade, status e rótulos', () => {
  const p = pub(
    [mil('a', 'COSTA', 1990), mil('b', 'LIMA'), mil('c', 'SOUZA'), mil('d', 'PINTO'), mil('e', 'REIS')],
    [
      pas('1', 'a', 2009, { postos: ['TC'], funcoes: ['INSTRUTOR', 'CMT'], nCorroboracoes: 2, autodeclarado: true }),
      pas('2', 'b', 2009, { funcoes: ['QEMA2'] }),
      pas('3', 'c', 2009),
      pas('4', 'd', 2009, { status: 'PENDENTE', funcoes: ['CMT'] }),
      pas('5', 'e', 2009, { status: 'DIVERGENTE', funcoes: ['INSTRUTOR'] }),
      pas('6', 'e', 2009, { funcoes: ['OUTRA'], funcaoOutra: 'x' })
    ]
  );
  const a = ano(q.montarQuadro(p, 2009, 2009), 2009);
  assert.equal(a.cmt.length, 1);
  assert.deepEqual(a.cmt[0], { passagemId: '1', chave: 'a', rotulo: 'TC COSTA (T 1990)', status: 'CONFIRMADO',
    rotuloStatus: 'confirmado', autodeclarado: true, nCorroboracoes: 2 });
  assert.deepEqual(a.qema2.map((x) => x.chave), ['b']);
  assert.deepEqual(a.instrutores.map((x) => x.chave), ['c']);
  assert.deepEqual(a.outros.map((x) => x.chave), ['e']);
  assert.deepEqual(a.aConfirmar.map((x) => x.passagemId).sort(), ['4', '5']);
  assert.equal(a.aConfirmar.find((x) => x.passagemId === '5').rotuloStatus, 'há informações diferentes');
  assert.deepEqual(a.lacunas, []);
});

test('montarQuadro: PENDENTE fica fora da lista de Cmt e gera lacuna', () => {
  const p = pub([mil('d', 'PINTO')], [pas('4', 'd', 2009, { status: 'PENDENTE', funcoes: ['CMT'] })]);
  const a = ano(q.montarQuadro(p, 2009, 2009), 2009);
  assert.deepEqual(a.cmt, []);
  assert.ok(a.lacunas.includes('CMT'));
});

test('montarQuadro: alerta de 2 Cmt e 2 QEMA 2', () => {
  const p = pub([mil('a', 'A'), mil('b', 'B'), mil('c', 'C'), mil('d', 'D')], [
    pas('1', 'a', 2009, { funcoes: ['CMT'] }), pas('2', 'b', 2009, { funcoes: ['CMT'] }),
    pas('3', 'c', 2009, { funcoes: ['QEMA2'] }), pas('4', 'd', 2009, { funcoes: ['QEMA2'] })
  ]);
  const a = ano(q.montarQuadro(p, 2009, 2009), 2009);
  assert.deepEqual(a.alertas, ['2 Cmt do Curso registrados em 2009', '2 QEMA 2 registrados em 2009']);
});

test('resumoAno: três formatos', () => {
  const ms = [mil('a', 'COSTA'), mil('b', 'LIMA')];
  const completo = [pas('1', 'a', 2009, { postos: ['TC'], funcoes: ['CMT'] }), pas('2', 'b', 2009, { postos: ['Maj'], funcoes: ['QEMA2'] })];
  for (let i = 0; i < 6; i++) { ms.push(mil('i' + i, 'I' + i)); completo.push(pas('x' + i, 'i' + i, 2009)); }
  let quadro = q.montarQuadro(pub(ms, completo), 2009, 2009);
  assert.equal(q.resumoAno(quadro, 2009), 'Em 2009: Cmt TC COSTA, QEMA 2 Maj LIMA, 6 instrutores.');
  quadro = q.montarQuadro(pub([mil('b', 'LIMA'), mil('i0', 'I')], [completo[1], pas('y', 'i0', 2009)]), 2009, 2009);
  assert.equal(q.resumoAno(quadro, 2009), 'Em 2009: Cmt não registrado, QEMA 2 Maj LIMA, 1 instrutor.');
  quadro = q.montarQuadro(pub([], []), 2009, 2009);
  assert.equal(q.resumoAno(quadro, 2009), 'Ninguém registrado ainda em 2009.');
});

test('resumoAno: vários Cmt, QEMA 2 ausente, zero instrutores', () => {
  const p = pub([mil('a', 'A'), mil('b', 'B')], [pas('1', 'a', 2009, { funcoes: ['CMT'] }), pas('2', 'b', 2009, { funcoes: ['CMT'] })]);
  assert.equal(q.resumoAno(q.montarQuadro(p, 2009, 2009), 2009),
    'Em 2009: Cmt Cap A e Cap B, QEMA 2 não registrado, 0 instrutores.');
});

test('sugerirParaAno: SOUZA de 2010 sim, SOUZA de 2015 não', () => {
  const p = pub([mil('a', 'SOUZA'), mil('b', 'SOUZA'), mil('c', 'LIMA')], [
    pas('1', 'a', 2010), pas('2', 'a', 2012), pas('3', 'b', 2015), pas('4', 'c', 2009)
  ]);
  const r = q.sugerirParaAno('Sousa', 2009, p);
  assert.deepEqual(r, [{ chave: 'a', rotulo: 'Cap SOUZA', anos: [2010, 2012] }]);
});

test('sugerirParaAno: ano inclusivo, exato primeiro, máximo 5', () => {
  const ms = [mil('x', 'SILVA1'), mil('e', 'SILVA')];
  const ps = [pas('1', 'x', 2008), pas('2', 'e', 2009)];
  for (let i = 0; i < 6; i++) { ms.push(mil('s' + i, 'SILVA ' + i)); ps.push(pas('p' + i, 's' + i, 2009)); }
  const r = q.sugerirParaAno('Silva', 2009, pub(ms, ps));
  assert.equal(r.length, 5);
  assert.equal(r[0].chave, 'e');
});

test('continuaram: estava em ano-1 e não está em ano', () => {
  const p = pub([mil('a', 'A'), mil('b', 'B'), mil('c', 'C')], [
    pas('1', 'a', 2009, { postos: ['Cap', 'Maj'] }), pas('2', 'b', 2009), pas('3', 'b', 2010), pas('4', 'c', 2008)
  ]);
  assert.deepEqual(q.continuaram(2010, p), [{ chave: 'a', rotulo: 'Cap/Maj A', postos: ['Cap', 'Maj'] }]);
});

test('postoMaisComum', () => {
  const ms = [mil('a', 'A'), mil('b', 'B'), mil('c', 'C'), mil('d', 'D')];
  const p = pub(ms, [
    pas('1', 'a', 2009, { postos: ['Maj'] }), pas('2', 'b', 2009, { postos: ['Maj'] }),
    pas('3', 'c', 2009, { postos: ['Cap'] }), pas('4', 'd', 2009, { postos: ['TC'], funcoes: ['CMT'] }),
    pas('5', 'd', 2012, { postos: ['TC'] })
  ]);
  assert.equal(q.postoMaisComum(2009, p), 'Maj');
  assert.equal(q.postoMaisComum(2011, p), 'TC');
  assert.equal(q.postoMaisComum(2000, p), 'Cap');
  assert.equal(q.postoMaisComum(2000, pub([], [])), 'Cap');
});

test('anoDeAbertura e resumoCobertura', () => {
  const p = pub([mil('a', 'A'), mil('b', 'B'), mil('c', 'C')], [
    pas('1', 'a', 2009, { funcoes: ['CMT'] }), pas('2', 'b', 2009, { funcoes: ['QEMA2'] }), pas('3', 'c', 2009),
    pas('4', 'a', 2010, { funcoes: ['CMT'], status: 'PENDENTE' })
  ]);
  const quadro = q.montarQuadro(p, 2008, 2010);
  assert.equal(q.anoDeAbertura(quadro), 2010);
  assert.equal(q.anoDeAbertura(q.montarQuadro(p, 2009, 2009)), 2009);
  assert.deepEqual(q.resumoCobertura(quadro), { anos: 3, anosComCmt: 1, anosComQema2: 1, militares: 3, aConfirmar: 1, anosSemCmt: [2010, 2008] });
});

test('porDecada: situação por ano, totais e anos fora do quadro', () => {
  const p = pub([mil('a', 'A'), mil('b', 'B'), mil('c', 'C')], [
    pas('1', 'a', 1999, { funcoes: ['CMT'] }), pas('2', 'b', 2000), pas('3', 'c', 2001, { funcoes: ['CMT'], status: 'PENDENTE' }),
    pas('4', 'a', 2002, { funcoes: ['QEMA2'] })
  ]);
  const d = q.porDecada(q.montarQuadro(p, 1998, 2003));
  assert.deepEqual(d.map((x) => x.rotulo), ['1990s', '2000s']);
  assert.equal(d[0].anos.length, 10);
  assert.deepEqual([d[0].total, d[0].comCmt], [2, 1]); // 1998 e 1999
  assert.deepEqual([d[1].total, d[1].comCmt], [4, 0]); // 2000 a 2003
  assert.deepEqual(d[0].anos.slice(7).map((x) => x.situacao), ['fora', 'vazio', 'cmt']);
  assert.deepEqual(d[1].anos.slice(0, 5).map((x) => x.situacao), ['instrutores', 'vazio', 'instrutores', 'vazio', 'fora']);
  assert.equal(d[1].anos[9].ano, 2009);
  assert.deepEqual(q.porDecada([]), []);
});

test('contagemStatus conta por status', () => {
  const p = pub([mil('a', 'A')], [
    pas('1', 'a', 2000), pas('2', 'a', 2001, { status: 'PENDENTE' }), pas('3', 'a', 2002, { status: 'PENDENTE' }),
    pas('4', 'a', 2003, { status: 'DIVERGENTE' }), pas('5', 'a', 2004, { status: 'REJEITADO' })
  ]);
  assert.deepEqual(q.contagemStatus(p), { total: 5, confirmado: 1, pendente: 2, divergente: 1, rejeitado: 1 });
  assert.deepEqual(q.contagemStatus(pub([], [])), { total: 0, confirmado: 0, pendente: 0, divergente: 0, rejeitado: 0 });
});

test('paraDecidir: divergentes primeiro, depois a confirmar, com limite e total', () => {
  const p = pub([mil('a', 'A'), mil('b', 'B'), mil('c', 'C')], [
    pas('1', 'a', 2001, { status: 'PENDENTE' }), pas('2', 'b', 2003, { status: 'PENDENTE' }),
    pas('3', 'c', 2000, { status: 'DIVERGENTE' }), pas('4', 'a', 2002)
  ]);
  const quadro = q.montarQuadro(p, 2000, 2003);
  const r = q.paraDecidir(quadro, 2);
  assert.equal(r.total, 3);
  assert.deepEqual(r.itens.map((x) => x.passagemId), ['3', '2']);
  assert.deepEqual(r.itens[0], { passagemId: '3', rotulo: 'Cap C', ano: 2000, status: 'DIVERGENTE', rotuloStatus: 'há informações diferentes' });
  assert.equal(q.paraDecidir(quadro, 10).itens.length, 3);
  assert.deepEqual(q.paraDecidir([], 10), { itens: [], total: 0 });
});
