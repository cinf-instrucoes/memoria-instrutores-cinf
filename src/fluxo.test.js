const test = require('node:test'); const assert = require('node:assert/strict');
const f = require('./fluxo.js'); // fluxo.js importa core/periodo/quadro no topo, no mesmo padrão de regras.js:
// if (typeof require === 'function' && typeof module !== 'undefined') { Object.assign(globalThis, require('./core.js'), ...); }
const P = (chegada, saida, anoPromocao = null) => ({ chegada, saida, postoInicial:'Cap', anoPromocao });
const eu = { nomeGuerra:'SILVA', turma:1998, chave:null };
test('periodos_sobrepostos', () => {
  assert.match(f.validarPeriodos([P(2008,2010), P(2010,2011)], 2026).erros.join(), /sobrepõem em 2010/);
  assert.deepEqual(f.validarPeriodos([P(2008,2009), P(2012,2012)], 2026).erros, []);
});
test('itens_do_autocadastro_com_funcao_por_ano', () => {
  const it = f.itensDoAutocadastro([P(2008,2010,2009)], { 2010:{ funcoes:['QEMA2'] } }, eu);
  assert.deepEqual(it.map(i => [i.ano, i.postos.join('/'), i.funcoes[0]]),
    [[2008,'Cap','INSTRUTOR'],[2009,'Cap/Maj','INSTRUTOR'],[2010,'Maj','QEMA2']]);
  assert.equal(it[0].nomeGuerra, 'SILVA'); assert.equal(it[0].turma, 1998);
});
test('linhas_ignoram_vazias_e_gravadas_e_resultado_por_linha', () => {
  const linhas = [{ nomeGuerra:'LIMA', posto:'Cap', funcao:'INSTRUTOR', turma:null, chave:null },
    { nomeGuerra:'  ', posto:'Cap', funcao:'INSTRUTOR', turma:null, chave:null },
    { nomeGuerra:'ROCHA', posto:'Maj', funcao:'INSTRUTOR', turma:null, chave:null, estado:'GRAVADA' },
    { nomeGuerra:'COSTA', posto:'Cap', funcao:'INSTRUTOR', turma:1960, chave:null }];
  const { itens, indices } = f.itensDasLinhas(linhas, 2009);
  assert.deepEqual(indices, [0, 3]); assert.equal(itens[0].ano, 2009);
  assert.deepEqual(itens[0], { nomeGuerra:'LIMA', turma:null, ano:2009, postos:['Cap'], funcoes:['INSTRUTOR'] });
  assert.deepEqual(itens[1], { nomeGuerra:'COSTA', turma:1960, ano:2009, postos:['Cap'], funcoes:['INSTRUTOR'] });
  assert.equal(f.itensDasLinhas([{ ...linhas[0], chave:'m9' }], 2009).itens[0].chave, 'm9');
  const r = f.aplicarResultado(linhas, indices, { itens:[{indice:0, ok:true, erros:[]}, {indice:1, ok:false, erros:['Turma inválida']}] });
  assert.equal(r[0].estado, 'GRAVADA'); assert.equal(r[3].estado, 'ERRO'); assert.equal(r[3].erro, 'Turma inválida');
  assert.equal(linhas[0].estado, undefined); // não altera a entrada
});
test('identidade_existente', () => {
  const pub = { militares:[{ chave:'m1', nomeGuerra:'SILVA', turma:1998 }],
    passagens:[{ chave:'m1', ano:2009, postos:['Cap'], funcoes:['INSTRUTOR'], status:'CONFIRMADO' }] };
  assert.deepEqual(f.identidadeExistente('Silva', 1998, pub).anos, [2009]);
  assert.equal(f.identidadeExistente('Silva', 1999, pub), null);
});
test('sucesso_marca_avisado', () => {
  const e = f.estadoSucesso({ itens:[{ok:true},{ok:true}], avisar:[{rotulo:'Cap LIMA', token:'t1'},{rotulo:'Maj COSTA', token:'t2'}] }, 2);
  assert.equal(e.gravados, 2); assert.equal(e.aConfirmar, 2);
  const m = f.marcarAvisado(e, 't1');
  assert.deepEqual(m.avisar.map(a => a.avisado), [true, false]); assert.equal(e.avisar[0].avisado, false);
});
test('decisoes_confirmacao', () => {
  assert.deepEqual(f.decisoesConfirmacao({ p1:'CERTO', p2:'NAO_FUI', p3:{ postos:['Maj'], funcoes:['INSTRUTOR'] } }), [
    { passagemId:'p1', aceita:true }, { passagemId:'p2', aceita:false },
    { passagemId:'p3', aceita:true, postos:['Maj'], funcoes:['INSTRUTOR'] }]);
});
test('retentativa_mantem_idEnvio', async () => {
  const vistos = []; let n = 0; const sub = { idEnvio: f.novoIdEnvio() };
  const r = await f.comRetentativa(() => { vistos.push(sub.idEnvio); return ++n < 3 ? Promise.reject(new Error('rede')) : Promise.resolve('ok'); }, [1,1,1], () => Promise.resolve());
  assert.equal(r, 'ok'); assert.equal(new Set(vistos).size, 1); assert.equal(vistos.length, 3);
});
test('retentativa_desiste_apos_3', async () => {
  let n = 0; const esperas = [];
  await assert.rejects(f.comRetentativa(() => { n++; return Promise.reject(new Error('e' + n)); }, [1000,3000,9000], (ms) => { esperas.push(ms); return Promise.resolve(); }), { message: 'e4' });
  assert.equal(n, 4); assert.deepEqual(esperas, [1000,3000,9000]);
});
test('armazenamento_tolera_storage_quebrado', () => {
  const quebrado = { getItem(){ throw new Error('x'); }, setItem(){ throw new Error('x'); }, removeItem(){ throw new Error('x'); } };
  const a = f.criarArmazenamento(quebrado);
  assert.equal(a.get('k'), null); assert.doesNotThrow(() => a.set('k', {a:1})); assert.doesNotThrow(() => a.remover('k'));
  const mem = {}; const ok = f.criarArmazenamento({ getItem:k => k in mem ? mem[k] : null, setItem:(k,v) => { mem[k] = v; }, removeItem:k => { delete mem[k]; } });
  ok.set('k', {a:1}); assert.deepEqual(ok.get('k'), {a:1});
});
test('periodos_absurdos_nao_travam', () => {
  const t0 = Date.now();
  [1e12, Infinity, 99999999].forEach((saida) => {
    const r = f.validarPeriodos([P(2008, saida), P(2008, saida)], 2026);
    assert.ok(r.erros.length > 0);
    assert.ok(!r.erros.some(e => /sobrepõem/.test(e)));
    assert.deepEqual(f.itensDoAutocadastro([P(2008, saida)], {}, eu, 2026), []);
  });
  assert.deepEqual(f.itensDoAutocadastro([P(1.5, 2000)], {}, eu, 2026), []);
  assert.ok(Date.now() - t0 < 500);
});
test('dividirEmLotes_50', () => {
  const itens = Array.from({ length: 60 }, (_, i) => ({ i })); const idx = itens.map((_, i) => i * 2);
  const l = f.dividirEmLotes(itens, idx, 50);
  assert.equal(l.length, 2); assert.equal(l[0].itens.length, 50); assert.equal(l[1].itens.length, 10);
  assert.equal(l[1].indices[0], 100); assert.deepEqual(f.dividirEmLotes([], [], 50), []);
});
test('envioJaRecebido_replay', () => {
  assert.equal(f.envioJaRecebido({ ok: true, itens: [] }, 3), true);
  assert.equal(f.envioJaRecebido({ ok: true, itens: [{ ok: true }] }, 1), false);
  assert.equal(f.envioJaRecebido({ ok: false, itens: [] }, 3), false);
  assert.equal(f.envioJaRecebido({ ok: true, itens: [] }, 0), false);
});
test('chaveJaUsada_ignora_a_propria_linha', () => {
  const a = { chave: 'm1' }; const b = { chave: null };
  assert.equal(f.chaveJaUsada([a, b], 'm1', b), true);
  assert.equal(f.chaveJaUsada([a, b], 'm1', a), false);
  assert.equal(f.chaveJaUsada([a, b], null, b), false);
});
test('informanteDoAparelho_formato_e_modo_derivado', () => {
  const r = f.informanteDoAparelho({ modo: 'PROPRIO', nomeGuerra: 'EU', turma: '2000', whatsapp: '5511999999999', chave: null }, ['m9', 3]);
  assert.deepEqual(r, { modo: 'PARA_OUTRO', nomeGuerra: 'EU', turma: 2000, whatsapp: '5511999999999', chave: null, identidadesNoAparelho: ['m9'] });
  assert.equal(f.informanteDoAparelho({ modo: 'PARA_OUTRO', nomeGuerra: 'EU', turma: null, whatsapp: 'w', chave: 'm1' }, null).modo, 'PROPRIO');
  assert.deepEqual(Object.keys(f.informanteDoAparelho({}, [])).sort(), ['chave', 'identidadesNoAparelho', 'modo', 'nomeGuerra', 'turma', 'whatsapp']);
});

test('chaveDoPublico_acha_pela_nome_e_turma', () => {
  const pub = { militares: [{ chave: 'k1', nomeGuerra: 'Lima', turma: 2010 }], passagens: [{ chave: 'k1', ano: 2012, postos: ['CAP'] }] };
  assert.equal(f.chaveDoPublico(' lima ', '2010', pub), 'k1');
  assert.equal(f.chaveDoPublico('Costa', 2010, pub), null);
  assert.equal(f.chaveDoPublico('Lima', 2010, null), null);
});
test('estadoSucesso_marca_jaRecebido', () => {
  assert.equal(f.estadoSucesso({ ok: true, itens: [] }, 2).jaRecebido, true);
  assert.equal(f.estadoSucesso({ ok: true, itens: [{ ok: true }] }, 1).jaRecebido, false);
});
