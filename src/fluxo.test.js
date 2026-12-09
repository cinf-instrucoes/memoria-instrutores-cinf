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
test('informanteDoAparelho_formato_e_modo_derivado', () => {
  const r = f.informanteDoAparelho({ modo: 'PROPRIO', nomeGuerra: 'EU', turma: '2000', whatsapp: '5511999999999', chave: null }, ['m9', 3]);
  assert.deepEqual(r, { modo: 'PARA_OUTRO', nomeGuerra: 'EU', turma: 2000, whatsapp: '5511999999999', chave: null, identidadesNoAparelho: ['m9'] });
  assert.equal(f.informanteDoAparelho({ modo: 'PARA_OUTRO', nomeGuerra: 'EU', turma: null, whatsapp: 'w', chave: 'm1' }, null).modo, 'PROPRIO');
  assert.deepEqual(Object.keys(f.informanteDoAparelho({}, [])).sort(), ['chave', 'identidadesNoAparelho', 'modo', 'nomeGuerra', 'turma', 'whatsapp']);
});

test('estadoSucesso_marca_jaRecebido', () => {
  assert.equal(f.estadoSucesso({ ok: true, itens: [] }, 2).jaRecebido, true);
  assert.equal(f.estadoSucesso({ ok: true, itens: [{ ok: true }] }, 1).jaRecebido, false);
});

// ---- achados do QA (7/12/2026) ----
const L = (nomeGuerra, extra = {}) => ({ nomeGuerra, posto:'Cap', funcao:'INSTRUTOR', turma:null, ...extra });
test('sucesso_de_colegas_e_igual_para_novo_e_ja_lembrado', () => {
  const itens = [{ nomeGuerra:'LIMA', turma:null, ano:2009, postos:['Cap'], funcoes:['INSTRUTOR'] },
    { nomeGuerra:'VIEGAS', turma:null, ano:2009, postos:['Cap'], funcoes:['INSTRUTOR'] }];
  // LIMA já existia (sem token); VIEGAS é novo (com token): a tela mostra a mesma coisa.
  const e = f.estadoSucesso({ ok:true, itens:[{ok:true},{ok:true}], avisar:[{ rotulo:'Cap VIEGAS', token:'t9' }] }, 2, itens);
  assert.equal(e.gravados, 2); assert.equal(e.aConfirmar, 2);
  assert.deepEqual(e.avisar.map(a => a.rotulo), ['Cap LIMA', 'Cap VIEGAS']);
  assert.equal(e.avisar[0].token, null); assert.equal(e.avisar[1].token, 't9');
  assert.notEqual(e.avisar[0].id, e.avisar[1].id);
  const m = f.marcarAvisado(e, e.avisar[0].id);
  assert.deepEqual(m.avisar.map(a => a.avisado), [true, false]);
});
test('sucesso_de_colegas_so_conta_itens_gravados_e_junta_mesma_pessoa', () => {
  const it = (nome, ano) => ({ nomeGuerra:nome, turma:null, ano, postos:['Maj'], funcoes:['INSTRUTOR'] });
  const e = f.estadoSucesso({ ok:true, itens:[{ok:true},{ok:true},{ok:false,erros:['x']}], avisar:[] }, 3, [it('COSTA',2009), it('COSTA',2010), it('ROCHA',2009)]);
  assert.equal(e.aConfirmar, 2); assert.deepEqual(e.avisar.map(a => a.rotulo), ['Maj COSTA']);
});
test('periodo_antes_de_turma_mais_5_e_erro_na_hora', () => {
  assert.match(f.validarPeriodos([P(2009, 2010)], 2026, 2005).erros.join(), /2010 ou depois/);
  assert.deepEqual(f.validarPeriodos([P(2010, 2011)], 2026, 2005).erros, []);
  assert.deepEqual(f.validarPeriodos([P(2009, 2010)], 2026, null).erros, []);
});
test('lista_junta_repetidas_identicas', () => {
  const r = f.conferirLista([L('ECO'), L('Eco'), L('LIMA')]);
  assert.deepEqual(r.descartar, [1]); assert.deepEqual(r.erros, {});
});
test('lista_barra_mesmo_nome_com_dados_diferentes', () => {
  const r = f.conferirLista([L('COSTA', { posto:'Maj' }), L('LIMA'), L('COSTA')]);
  assert.deepEqual(r.descartar, []);
  assert.match(r.erros[0], /dados diferentes/); assert.match(r.erros[2], /dados diferentes/); assert.equal(r.erros[1], undefined);
  // duas turmas diferentes = duas pessoas
  assert.deepEqual(f.conferirLista([L('SILVA', { turma:1995 }), L('SILVA', { turma:1998 })]).erros, {});
});
test('lista_barra_nome_curto_e_longo_e_ignora_gravadas_e_vazias', () => {
  const r = f.conferirLista([L('A'), L('x'.repeat(201)), L('   '), L('ECO', { estado:'GRAVADA' }), L('ECO')]);
  assert.match(r.erros[0], /2 letras/); assert.match(r.erros[1], /200/);
  assert.equal(r.erros[2], undefined); assert.equal(r.erros[4], undefined); assert.deepEqual(r.descartar, []);
});
test('funcoes_do_periodo_sem_geral_e_instrutor', () => {
  assert.deepEqual(f.funcoesDoPeriodo([2008, 2009], undefined), {});
  assert.deepEqual(f.funcoesDoPeriodo([2008, 2009], { funcao: 'INSTRUTOR', funcaoOutra: '' }), {});
});
test('funcoes_do_periodo_aplica_a_todos_os_anos', () => {
  assert.deepEqual(f.funcoesDoPeriodo([2008, 2009], { funcao: 'QEMA2', funcaoOutra: '' }),
    { 2008: { funcoes: ['QEMA2'] }, 2009: { funcoes: ['QEMA2'] } });
  assert.deepEqual(f.funcoesDoPeriodo([2010], { funcao: 'OUTRA', funcaoOutra: ' Instrutor-chefe ' }),
    { 2010: { funcoes: ['OUTRA'], funcaoOutra: 'Instrutor-chefe' } });
});

test('precisa_identificar_para_lembrar', () => {
  assert.equal(f.precisaIdentificarParaLembrar(null), true);
  assert.equal(f.precisaIdentificarParaLembrar({ nomeGuerra: 'EU', whatsapp: '2133334444' }), true);
  assert.equal(f.precisaIdentificarParaLembrar({ chave: null, whatsapp: '5521998765432' }), false);
});
test('identidade_para_lembrar_sem_registro', () => {
  assert.deepEqual(f.identidadeParaLembrar(null, ' maj silva ', '(21) 99876-5432'),
    { modo: 'PARA_OUTRO', nomeGuerra: 'SILVA', turma: null, whatsapp: '5521998765432', chave: null });
});
test('identidade_para_lembrar_preserva_chave', () => {
  const ant = { modo: 'PROPRIO', nomeGuerra: 'ROCHA', turma: 1995, whatsapp: '', chave: 'm_rocha' };
  assert.deepEqual(f.identidadeParaLembrar(ant, 'OUTRO', '21998765432'), { ...ant, whatsapp: '5521998765432' });
});

test('ordem_das_funcoes_segue_a_spec', () => {
  assert.deepEqual(f.ORDEM_FUNCOES, ['INSTRUTOR', 'QEMA2', 'CMT', 'OUTRA']);
  assert.deepEqual([...f.ORDEM_FUNCOES].sort(), Object.keys(FUNCOES).sort());
});
