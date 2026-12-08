const test = require('node:test'); const assert = require('node:assert/strict'); const c = require('./core.js');
test('normalizarNomeGuerra', () => {
  assert.equal(c.normalizarNomeGuerra('  maj.  silva '), 'SILVA');
  assert.equal(c.normalizarNomeGuerra('Ten Cel Araújo'), 'ARAÚJO');
  assert.equal(c.normalizarNomeGuerra('Cap'), 'CAP');
});
test('normalizarWhatsApp', () => {
  assert.equal(c.normalizarWhatsApp('(21) 99876-5432'), '5521998765432');
  assert.equal(c.normalizarWhatsApp('+55 21 99876-5432'), '5521998765432');
  assert.equal(c.normalizarWhatsApp('123'), null);
  assert.equal(c.normalizarWhatsApp('021 99876-5432'), '5521998765432');
});
test('validarItem', () => {
  const ok = { nomeGuerra:'SILVA', turma:1998, ano:2009, postos:['Cap'], funcoes:['INSTRUTOR'] };
  const v = (i, exigeTurma = true) => c.validarItem(i, { exigeTurma }, 2026);
  assert.deepEqual(v(ok).erros, []);
  assert.deepEqual(v({ ...ok, turma:null }, false).erros, []);
  assert.match(v({ ...ok, turma:null }).erros[0], /Aspirante/);
  assert.match(v({ ...ok, ano:1989 }).erros[0], /ano/i);
  assert.match(v({ ...ok, ano:2002 }).erros[0], /turma/i);
  assert.deepEqual(v({ ...ok, postos:['Cap','Maj'] }).erros, []);
  assert.match(v({ ...ok, postos:['Cap','TC'] }).erros[0], /posto/i);
  assert.match(v({ ...ok, funcoes:['OUTRA'] }).erros[0], /descreva/i);
  assert.equal(v({ ...ok, ano:2004 }).avisos.length, 1);
  assert.equal(v({ ...ok, ano:2012, funcoes:['CMT'] }).avisos.length, 1);
});
test('validarItem: limites de ano e turma (R10)', () => {
  const ok = { nomeGuerra:'SILVA', turma:1998, ano:2009, postos:['Cap'], funcoes:['INSTRUTOR'] };
  const v = (i) => c.validarItem(i, { exigeTurma: true }, 2026);
  assert.match(v({ ...ok, ano:2027 }).erros[0], /ano/i);
  assert.match(v({ ...ok, turma:1959 }).erros[0], /turma/i);
  assert.match(v({ ...ok, turma:2027, ano:2027 }).erros.join('|'), /turma/i);
});
test('validarProgressao', () => {
  assert.deepEqual(c.validarProgressao([{ano:2008,postos:['Cap']},{ano:2009,postos:['Cap','Maj']},{ano:2010,postos:['Maj']}]), []);
  assert.equal(c.validarProgressao([{ano:2010,postos:['Cap']},{ano:2009,postos:['Maj']}]).length, 1);
});
test('parecidos', () => {
  assert.equal(c.parecidos('SOUZA','Sousa'), true);
  assert.equal(c.parecidos('SILVA','SILVA NETO'), true);
  assert.equal(c.parecidos('LUIZ','LUIS'), true);
  assert.equal(c.parecidos('SILVA','COSTA'), false);
});
test('separarLista mantém nome composto', () => {
  assert.deepEqual(c.separarLista('Cap Silva, Maj. Costa; TC Lima e Silva\nRocha\n'), [
    { posto:'Cap', nomeGuerra:'SILVA' }, { posto:'Maj', nomeGuerra:'COSTA' },
    { posto:'TC', nomeGuerra:'LIMA E SILVA' }, { posto:null, nomeGuerra:'ROCHA' }]);
});
test('rotulo e rotuloCurto (R2)', () => {
  assert.equal(c.rotulo(['Cap'], 'LIMA', null), 'Cap LIMA');
  assert.equal(c.rotulo(['Cap','Maj'], 'SILVA', 1998), 'Cap/Maj SILVA (T 1998)');
  assert.equal(c.rotuloCurto(['TC'], 'COSTA'), 'TC COSTA');
});
test('postoSeguinte e constantes', () => {
  assert.equal(c.postoSeguinte('Cap'), 'Maj');
  assert.equal(c.postoSeguinte('Cel'), null);
  assert.equal(c.CONFIG.ANO_INICIAL, 1990);
});

test('validarNomeGuerra', () => {
  assert.equal(c.validarNomeGuerra('Li'), null);
  assert.match(c.validarNomeGuerra('A'), /2 letras/);
  assert.match(c.validarNomeGuerra('   '), /2 letras/);
  assert.match(c.validarNomeGuerra('x'.repeat(201)), /200/);
  const ok = { nomeGuerra:'SILVA', turma:1998, ano:2009, postos:['Cap'], funcoes:['INSTRUTOR'] };
  assert.match(c.validarItem({ ...ok, nomeGuerra:'A' }, { exigeTurma:true }, 2026).erros[0], /2 letras/);
});

test('celular_formatos_aceitos_e_recusados', () => {
  const ok = '5521998765432';
  ['(21) 99876-5432', '+55 21 99876-5432', '021 99876-5432', '5521998765432', ' 21 9 9876 5432 '].forEach((s) => assert.equal(c.celularBR(s), ok, s));
  assert.equal(c.celularBR('11987654321'), '5511987654321');
  assert.equal(c.celularBR('55998765432'), '5555998765432');   // DDD 55 (RS), sem +55
  [null, undefined, '', '123', '(21) 3876-5432', '21 88765-4321', '(20) 99876-5432', '(23) 99876-5432',
   '99999999999', '(21) 99999-9999', '+1 415 555 0100', '552199876543210'].forEach((s) => assert.equal(c.celularBR(s), null, String(s)));
});
