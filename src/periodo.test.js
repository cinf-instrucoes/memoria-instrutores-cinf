const test = require('node:test'); const assert = require('node:assert/strict'); const p = require('./periodo.js');
test('periodo_com_promocao', () => {
  assert.deepEqual(p.periodoParaAnos({ chegada:2008, saida:2010, postoInicial:'Cap', anoPromocao:2009, funcao:'INSTRUTOR' }), [
    { ano:2008, postos:['Cap'], funcoes:['INSTRUTOR'] },
    { ano:2009, postos:['Cap','Maj'], funcoes:['INSTRUTOR'] },
    { ano:2010, postos:['Maj'], funcoes:['INSTRUTOR'] }]);
});
test('validarPeriodo', () => {
  const b = { chegada:2008, saida:2010, postoInicial:'Cap', anoPromocao:null, funcao:'INSTRUTOR' };
  assert.deepEqual(p.validarPeriodo(b, 2026).erros, []);
  assert.equal(p.validarPeriodo({ ...b, saida:2007 }, 2026).erros.length, 1);
  assert.equal(p.validarPeriodo({ ...b, anoPromocao:2012 }, 2026).erros.length, 1);
  assert.equal(p.validarPeriodo({ ...b, saida:2013 }, 2026).avisos.length, 1);
});
test('lacunasCurtas', () => {
  assert.deepEqual(p.lacunasCurtas([2008, 2010]), [2009]);
  assert.deepEqual(p.lacunasCurtas([2000, 2001, 2008]), []);
});
test('frase_agrupa_anos_consecutivos', () => {
  assert.equal(p.fraseRevisao([
    { ano:2008, postos:['Cap'], funcoes:['INSTRUTOR'] }, { ano:2009, postos:['Cap'], funcoes:['INSTRUTOR'] },
    { ano:2010, postos:['Maj'], funcoes:['QEMA2'] }], 1998),
    'Cap, Instrutor, em 2008 e 2009; Maj, QEMA 2, em 2010. Turma 1998.');
  assert.equal(p.fraseRevisao([
    { ano:2000, postos:['Cap'], funcoes:['INSTRUTOR'] }, { ano:2008, postos:['TC'], funcoes:['CMT'] }], null),
    'Cap, Instrutor, em 2000; TC, Cmt do Curso, em 2008. Turma não informada.');
  assert.equal(p.fraseRevisao([{ ano:2009, postos:['Cap','Maj'], funcoes:['OUTRA'], funcaoOutra:'Instrutor-chefe' }], 1998),
    'Cap/Maj, Instrutor-chefe, em 2009. Turma 1998.');
});
