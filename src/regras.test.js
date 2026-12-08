const test = require('node:test'); const assert = require('node:assert/strict'); const r = require('./regras.js');

const WA = '21998765432';
function mkCtx() {
  let p = 0, m = 0, t = 0;
  return { agora: '2026-12-03T12:00:00Z', anoAtual: 2026,
    gerarId: () => 'p' + (++p), gerarChave: () => 'm' + (++m), gerarToken: () => 't' + (++t) };
}
function congelar(o) {
  if (o && typeof o === 'object') { Object.values(o).forEach(congelar); Object.freeze(o); }
  return o;
}
// Estado congelado: qualquer mutação em regras.js ('use strict') lança erro.
function est({ militares = [], passagens = [], informantes = [], idsEnvio = [] } = {}) {
  return congelar({ militares, passagens, informantes, idsEnvio });
}
const mil = (chave, nomeGuerra, turma = null) =>
  ({ chave, nomeGuerra, turma, nomeCompleto: '', token: 'tok-' + chave, criadoEm: '', criadoPor: '' });
const pas = (id, chave, ano, status = 'PENDENTE', extra = {}) => ({
  id, chave, ano, postos: ['Cap'], funcoes: ['INSTRUTOR'], funcaoOutra: '', status, informadoPor: 'm9',
  corroboradoPor: [], confirmadoPor: status === 'CONFIRMADO' ? 'AUTODECLARADO' : '', nota: '',
  criadoEm: '', atualizadoEm: '', ...extra
});
const inf = (chave, extra = {}) =>
  ({ modo: 'PROPRIO', nomeGuerra: 'X', turma: null, whatsapp: WA, chave, identidadesNoAparelho: [], ...extra });
const item = (extra) => ({ nomeGuerra: 'LIMA', turma: null, ano: 2009, postos: ['Cap'], funcoes: ['INSTRUTOR'], ...extra });
// Aplica um Resultado a um estado (como fará o Apps Script) para encadear envios.
function aplicar(e, res, idEnvio) {
  const alt = new Map(res.passagensAlteradas.map((p) => [p.id, p]));
  return est({
    militares: e.militares.concat(res.militaresNovos),
    passagens: e.passagens.map((p) => alt.get(p.id) || p).concat(res.passagensNovas),
    informantes: e.informantes.slice(),
    idsEnvio: idEnvio ? e.idsEnvio.concat([idEnvio]) : e.idsEnvio.slice()
  });
}
const reg = (informante, itens, idEnvio = 'e1') => ({ tipo: 'REGISTRAR', idEnvio, informante, itens });
const corr = (informante, passagemIds) => ({ tipo: 'CORROBORAR', idEnvio: 'e2', informante, passagemIds });

// Estado-base: LIMA (m2, sem turma) PENDENTE em 2009 informado por m9; colegas com anos diversos.
function base(extraPassagens = [], x1 = {}) {
  return est({
    militares: [mil('m2', 'LIMA'), mil('m6', 'SOUZA', 1997), mil('m7', 'COSTA', 2005), mil('m8', 'ALVES', 1999), mil('m9', 'REIS', 1996)],
    passagens: [pas('x1', 'm2', 2009, 'PENDENTE', x1), pas('x6', 'm6', 2008, 'CONFIRMADO'), pas('x7', 'm7', 2015, 'CONFIRMADO'),
      pas('x8', 'm8', 2010, 'CONFIRMADO'), pas('x9', 'm9', 2009, 'CONFIRMADO')].concat(extraPassagens)
  });
}

test('idInformante', () => {
  assert.equal(r.idInformante(inf('m3')), 'm3');
  assert.equal(r.idInformante(inf(null)), 'w:5521998765432');
});

test('podeCorroborar: ano ± 1 inclusivo, ignora REJEITADO', () => {
  const ps = [pas('a', 'm8', 2010, 'CONFIRMADO'), pas('b', 'm7', 2009, 'REJEITADO')];
  assert.equal(r.podeCorroborar('m8', 2009, ps), true);
  assert.equal(r.podeCorroborar('m8', 2010, ps), true);
  assert.equal(r.podeCorroborar('m8', 2008, ps), false);
  assert.equal(r.podeCorroborar('m7', 2009, ps), false);
  assert.equal(r.podeCorroborar(null, 2009, ps), false);
});

test('resolverMilitar', () => {
  const e = est({ militares: [mil('m2', 'LIMA'), mil('m3', 'SOUZA', 1998), mil('m4', 'SOUZA', 1998)],
    passagens: [pas('x1', 'm2', 2009)] });
  assert.deepEqual(r.resolverMilitar(item({ nomeGuerra: 'Cap Lima', ano: 2010 }), e), { chave: 'm2', ambiguo: false });
  assert.deepEqual(r.resolverMilitar(item({ ano: 2015 }), e), { chave: null, ambiguo: false });
  assert.deepEqual(r.resolverMilitar(item({ nomeGuerra: 'SOUZA', turma: 1998 }), e), { chave: null, ambiguo: true });
});

test('whatsapp_invalido', () => {
  const res = r.aplicarSubmissao(est(), reg(inf('m2', { whatsapp: '123' }), [item({ chave: 'm2' })]), mkCtx());
  assert.equal(res.ok, false);
  assert.deepEqual(res.erros, ['Informe um WhatsApp válido']);
});

test('whatsapp_fixo_e_recusado_na_entrada', () => {
  const res = r.aplicarSubmissao(est(), reg(inf('m2', { whatsapp: '2133334444' }), [item({ chave: 'm2' })]), mkCtx());
  assert.equal(res.ok, false);
  assert.deepEqual(res.erros, ['Informe um WhatsApp válido']);
});

test('whatsapp_com_zero_na_frente_vale_no_servidor', () => {
  const res = r.aplicarSubmissao(est(), reg(inf(null, { nomeGuerra: 'SILVA', turma: 1998, whatsapp: '021 99876-5432' }), [item({ nomeGuerra: 'Silva', turma: 1998, ano: 2008 })]), mkCtx());
  assert.equal(res.ok, true);
  assert.equal(res.informantesAtualizados[0].whatsapp, '5521998765432');
});

test('autocadastro_primeira_vez', () => {
  const e = est();
  const i = inf(null, { nomeGuerra: 'SILVA', turma: 1998 });
  const res = r.aplicarSubmissao(e, reg(i, [item({ nomeGuerra: 'Silva', turma: 1998, ano: 2008 }), item({ nomeGuerra: 'SILVA', turma: 1998, ano: 2009 })]), mkCtx());
  assert.equal(res.ok, true);
  assert.equal(res.informanteChave, 'm1');
  assert.equal(res.militaresNovos.length, 1);
  assert.equal(res.passagensNovas.length, 2);
  res.passagensNovas.forEach((p) => { assert.equal(p.status, 'CONFIRMADO'); assert.equal(p.confirmadoPor, 'AUTODECLARADO'); assert.equal(p.chave, 'm1'); assert.equal(p.informadoPor, 'm1'); });
  assert.deepEqual(res.avisar, []);
  const pub = r.paraPublico(aplicar(e, res));
  assert.equal(pub.passagens.length, 2);
  assert.ok(pub.passagens.every((p) => p.autodeclarado === true));
});

test('terceiro_fica_pendente_e_gera_aviso', () => {
  const res = r.aplicarSubmissao(est(), reg(inf('m9'), [item()]), mkCtx());
  assert.equal(res.ok, true);
  assert.equal(res.militaresNovos.length, 1);
  assert.equal(res.militaresNovos[0].turma, null);
  assert.equal(res.militaresNovos[0].nomeGuerra, 'LIMA');
  assert.equal(res.passagensNovas[0].status, 'PENDENTE');
  assert.equal(res.passagensNovas[0].informadoPor, 'm9');
  assert.deepEqual(res.avisar, [{ rotulo: 'Cap LIMA', token: 't1' }]);
  assert.equal(res.informanteChave, null);
});

test('linha_invalida_nao_bloqueia_validas', () => {
  const i = inf(null, { nomeGuerra: 'SILVA', turma: 1998 });
  const it = (ano) => item({ nomeGuerra: 'SILVA', turma: 1998, ano });
  const res = r.aplicarSubmissao(est(), reg(i, [it(2008), it(1985), it(2009)]), mkCtx());
  assert.equal(res.itens[1].ok, false);
  assert.match(res.itens[1].erros.join('|'), /ano/);
  assert.equal(res.itens[0].ok, true);
  assert.equal(res.passagensNovas.length, 2);
  assert.equal(res.ok, true);
});

test('colega_sem_turma_por_dois_informantes_e_o_mesmo', () => {
  const res = r.aplicarSubmissao(base(), reg(inf('m8'), [item({ nomeGuerra: 'Lima' })]), mkCtx());
  assert.equal(res.ok, true);
  assert.equal(res.militaresNovos.length, 0);
  assert.equal(res.passagensNovas.length, 0);
  assert.equal(res.passagensAlteradas.length, 1);
  assert.deepEqual(res.passagensAlteradas[0].corroboradoPor, ['m8']);
  assert.equal(res.passagensAlteradas[0].status, 'PENDENTE');
});

test('autocadastro_em_conflito_vira_divergencia', () => {
  const res = r.aplicarSubmissao(base(), reg(inf('m2', { nomeGuerra: 'LIMA', turma: 2000 }),
    [item({ chave: 'm2', turma: 2000, postos: ['Maj'], funcoes: ['QEMA2'] })]), mkCtx());
  assert.equal(res.ok, true);
  assert.equal(res.passagensNovas.length, 1);
  assert.equal(res.passagensNovas[0].status, 'DIVERGENTE');
  const x1 = res.passagensAlteradas.find((p) => p.id === 'x1');
  assert.equal(x1.status, 'DIVERGENTE');
  assert.ok(res.passagensNovas.concat(res.passagensAlteradas).every((p) => p.status !== 'CONFIRMADO'));
});

test('autocadastro_igual_confirma_pendente', () => {
  const res = r.aplicarSubmissao(base(), reg(inf('m2', { nomeGuerra: 'LIMA', turma: 2000 }),
    [item({ chave: 'm2', turma: 2000 })]), mkCtx());
  assert.equal(res.ok, true);
  assert.equal(res.passagensNovas.length, 0);
  assert.equal(res.passagensAlteradas[0].id, 'x1');
  assert.equal(res.passagensAlteradas[0].status, 'CONFIRMADO');
  assert.equal(res.passagensAlteradas[0].confirmadoPor, 'AUTODECLARADO');
});

test('corroboracao_exige_ano_em_comum', () => {
  const e = base();
  const r7 = r.aplicarSubmissao(e, corr(inf('m7'), ['x1']), mkCtx());
  assert.equal(r7.ok, true);
  assert.equal(r7.passagensAlteradas.length, 0);
  assert.match(r7.avisos.join('|'), /2009/);
  const r8 = r.aplicarSubmissao(e, corr(inf('m8'), ['x1']), mkCtx());
  assert.equal(r8.passagensAlteradas.length, 1);
  assert.deepEqual(r8.passagensAlteradas[0].corroboradoPor, ['m8']);
  assert.equal(r8.passagensAlteradas[0].status, 'PENDENTE');
});

test('duas_corroboracoes_confirmam', () => {
  let e = base();
  e = aplicar(e, r.aplicarSubmissao(e, corr(inf('m8'), ['x1']), mkCtx()));
  const res = r.aplicarSubmissao(e, corr(inf('m6'), ['x1']), mkCtx());
  const x1 = res.passagensAlteradas[0];
  assert.deepEqual(x1.corroboradoPor, ['m8', 'm6']);
  assert.equal(x1.status, 'CONFIRMADO');
  assert.equal(x1.confirmadoPor, 'CORROBORACAO');
});

test('corroborar_divergente_mantem_status', () => {
  const res = r.aplicarSubmissao(base([], { status: 'DIVERGENTE' }), corr(inf('m8'), ['x1']), mkCtx());
  assert.equal(res.passagensAlteradas[0].status, 'DIVERGENTE');
  assert.deepEqual(res.passagensAlteradas[0].corroboradoPor, ['m8']);
});

test('informante_nao_corrobora_o_que_informou', () => {
  const e = base();
  const rc = r.aplicarSubmissao(e, corr(inf('m9'), ['x1']), mkCtx());
  assert.equal(rc.passagensAlteradas.length, 0);
  assert.match(rc.avisos.join('|'), /2009/);
  const rr = r.aplicarSubmissao(e, reg(inf('m9'), [item()]), mkCtx());
  assert.equal(rr.ok, true);
  assert.equal(rr.passagensAlteradas.length, 0);
  assert.equal(rr.passagensNovas.length, 0);
  assert.equal(rr.itens[0].avisos.length, 1);
  // o próprio militar e quem já corroborou também são ignorados
  assert.equal(r.aplicarSubmissao(e, corr(inf('m2'), ['x1']), mkCtx()).passagensAlteradas.length, 0);
  const e2 = base([], { corroboradoPor: ['m8'] });
  assert.equal(r.aplicarSubmissao(e2, corr(inf('m8'), ['x1']), mkCtx()).passagensAlteradas.length, 0);
});

test('corroborar_autodeclarado_tira_selo', () => {
  let e = base([], { status: 'CONFIRMADO', confirmadoPor: 'AUTODECLARADO', informadoPor: 'm2' });
  assert.equal(r.paraPublico(e).passagens.find((p) => p.id === 'x1').autodeclarado, true);
  e = aplicar(e, r.aplicarSubmissao(e, corr(inf('m8'), ['x1']), mkCtx()));
  const p = r.paraPublico(e).passagens.find((q) => q.id === 'x1');
  assert.equal(p.autodeclarado, false);
  assert.equal(p.nCorroboracoes, 1);
  assert.equal(p.status, 'CONFIRMADO');
});

const conf = (informante, souEu, decisoes, token = 'tok-m2') => ({ tipo: 'CONFIRMAR', idEnvio: 'e3', informante, token, souEu, decisoes });

test('confirmar_sou_eu_aceita', () => {
  const res = r.aplicarSubmissao(base(), conf(inf(null, { nomeGuerra: 'LIMA' }), true, [{ passagemId: 'x1', aceita: true }]), mkCtx());
  assert.equal(res.ok, true);
  assert.equal(res.informanteChave, 'm2');
  assert.equal(res.passagensAlteradas[0].status, 'CONFIRMADO');
  assert.equal(res.passagensAlteradas[0].confirmadoPor, 'AUTODECLARADO');
});

test('confirmar_sou_eu_alterando_vira_divergente', () => {
  const res = r.aplicarSubmissao(base(), conf(inf(null), true, [{ passagemId: 'x1', aceita: true, postos: ['Maj'], funcoes: ['INSTRUTOR'] }]), mkCtx());
  assert.equal(res.passagensAlteradas[0].status, 'DIVERGENTE');
  assert.match(res.passagensAlteradas[0].nota, /Correção pelo próprio: /);
  assert.match(res.passagensAlteradas[0].nota, /Maj/);
});

test('confirmar_recusa_vira_divergente', () => {
  const res = r.aplicarSubmissao(base(), conf(inf(null), true, [{ passagemId: 'x1', aceita: false }]), mkCtx());
  assert.equal(res.passagensAlteradas[0].status, 'DIVERGENTE');
  assert.match(res.passagensAlteradas[0].nota, /Recusado pelo link/);
});

test('confirmar_nao_sou_eu_vira_corroboracao', () => {
  const res = r.aplicarSubmissao(base(), conf(inf('m8'), false, [{ passagemId: 'x1', aceita: true }]), mkCtx());
  assert.equal(res.ok, true);
  assert.deepEqual(res.passagensAlteradas[0].corroboradoPor, ['m8']);
  assert.equal(res.passagensAlteradas[0].status, 'PENDENTE');
});

test('confirmar_token_invalido', () => {
  const res = r.aplicarSubmissao(base(), conf(inf(null), true, [{ passagemId: 'x1', aceita: true }], 'nao-existe'), mkCtx());
  assert.equal(res.ok, false);
  assert.deepEqual(res.erros, ['Link de confirmação inválido']);
  assert.equal(res.passagensAlteradas.length, 0);
});

test('contestar_marca_divergente', () => {
  const res = r.aplicarSubmissao(base(), { tipo: 'CONTESTAR', idEnvio: 'e4', informante: inf('m8'), passagemId: 'x1', motivo: 'ANO', texto: 'Foi 2010' }, mkCtx());
  assert.equal(res.ok, true);
  const p = res.passagensAlteradas[0];
  assert.equal(p.status, 'DIVERGENTE');
  assert.match(p.nota, /ANO/);
  assert.match(p.nota, /Foi 2010/);
  assert.match(p.nota, /m8/);
});

test('idEnvio_repetido_e_ignorado', () => {
  const e = est({ idsEnvio: ['e1'] });
  const res = r.aplicarSubmissao(e, reg(inf('m9'), [item()], 'e1'), mkCtx());
  assert.equal(res.ok, true);
  assert.deepEqual([res.militaresNovos, res.passagensNovas, res.passagensAlteradas, res.informantesAtualizados, res.avisar, res.alertas], [[], [], [], [], [], []]);
});

test('progressao_ignora_pendentes_de_terceiros', () => {
  const e = est({ militares: [mil('m2', 'LIMA', 1995)], passagens: [pas('x1', 'm2', 2005, 'PENDENTE', { postos: ['Maj'] })] });
  const res = r.aplicarSubmissao(e, reg(inf('m2', { nomeGuerra: 'LIMA', turma: 1995 }), [item({ chave: 'm2', turma: 1995, ano: 2006 })]), mkCtx());
  assert.equal(res.itens[0].ok, true);
  assert.equal(res.passagensNovas[0].status, 'CONFIRMADO');
});

test('progressao_invalida_no_proprio_envio', () => {
  const i = inf('m2', { nomeGuerra: 'LIMA', turma: 1995 });
  const res = r.aplicarSubmissao(est({ militares: [mil('m2', 'LIMA', 1995)] }),
    reg(i, [item({ chave: 'm2', turma: 1995, ano: 2009, postos: ['Maj'] }), item({ chave: 'm2', turma: 1995, ano: 2010 })]), mkCtx());
  assert.equal(res.itens[0].ok, false);
  assert.equal(res.itens[1].ok, false);
  assert.match(res.itens[0].erros.join('|'), /posto/);
  assert.match(res.itens[1].erros.join('|'), /posto/);
  assert.equal(res.passagensNovas.length, 0);
  assert.equal(res.ok, false);
});

test('chave_inexistente_e_erro_do_item', () => {
  const res = r.aplicarSubmissao(est(), reg(inf('m9'), [item({ chave: 'm77' })]), mkCtx());
  assert.equal(res.itens[0].ok, false);
  assert.equal(res.ok, false);
});

test('para_outra_pessoa_fica_pendente', () => {
  const i = inf(null, { modo: 'PARA_OUTRO', nomeGuerra: 'ROCHA', turma: 2001 });
  const res = r.aplicarSubmissao(est(), reg(i, [item({ nomeGuerra: 'SILVA', turma: 1998 })]), mkCtx());
  assert.equal(res.ok, true);
  assert.equal(res.informanteChave, null);
  assert.equal(res.militaresNovos.length, 1);
  assert.equal(res.militaresNovos[0].nomeGuerra, 'SILVA');
  assert.equal(res.passagensNovas[0].status, 'PENDENTE');
  assert.equal(res.passagensNovas[0].informadoPor, 'w:5521998765432');
  assert.deepEqual(res.avisar, [{ rotulo: 'Cap SILVA (T 1998)', token: 't1' }]);
});

test('para_outra_pessoa_com_mesmo_nome_nao_e_proprio', () => {
  const i = inf(null, { modo: 'PARA_OUTRO', nomeGuerra: 'SILVA', turma: 1998 });
  const res = r.aplicarSubmissao(est(), reg(i, [item({ nomeGuerra: 'SILVA', turma: 1998 })]), mkCtx());
  assert.equal(res.informanteChave, null);
  assert.equal(res.passagensNovas[0].status, 'PENDENTE');
});

test('possivel_duplicata', () => {
  const e = est({ militares: [mil('m3', 'SOUZA', 1998), mil('m4', 'SOUZA', 1998)] });
  const res = r.aplicarSubmissao(e, reg(inf('m9'), [item({ nomeGuerra: 'SOUZA', turma: 1998 })]), mkCtx());
  assert.equal(res.militaresNovos.length, 1);
  assert.ok(res.alertas.some((a) => a.tipo === 'POSSIVEL_DUPLICATA'));
});

test('alerta_whatsapp_com_duas_identidades', () => {
  const e = est({ militares: [mil('m2', 'LIMA'), mil('m3', 'SOUZA', 1999)],
    informantes: [{ whatsapp: '5521998765432', chave: 'm3', nomeGuerra: 'SOUZA', turma: 1999, modo: 'PROPRIO' }] });
  const res = r.aplicarSubmissao(e, reg(inf('m2', { nomeGuerra: 'LIMA', turma: 2000 }), [item({ chave: 'm2', turma: 2000 })]), mkCtx());
  assert.equal(res.ok, true);
  assert.ok(res.alertas.some((a) => a.tipo === 'WHATSAPP_MULTIPLAS_IDENTIDADES'));
  assert.equal(res.passagensNovas.length, 1);
});

test('alerta_aparelho_com_duas_identidades', () => {
  const e = est({ militares: [mil('m2', 'LIMA'), mil('m3', 'SOUZA', 1999)] });
  const res = r.aplicarSubmissao(e, reg(inf('m2', { nomeGuerra: 'LIMA', turma: 2000, identidadesNoAparelho: ['m2', 'm3'] }),
    [item({ chave: 'm2', turma: 2000 })]), mkCtx());
  assert.equal(res.ok, true);
  assert.ok(res.alertas.some((a) => a.tipo === 'APARELHO_MULTIPLAS_IDENTIDADES'));
  assert.ok(!res.alertas.some((a) => a.tipo === 'WHATSAPP_MULTIPLAS_IDENTIDADES'));
  assert.equal(res.passagensNovas.length, 1);
});

test('mesclar_militares', () => {
  const e = est({
    militares: [mil('m2', 'LIMA'), mil('m5', 'LIMA', 2000)],
    passagens: [pas('x1', 'm2', 2009, 'PENDENTE', { corroboradoPor: ['m8'] }), pas('x2', 'm5', 2009, 'PENDENTE', { corroboradoPor: ['m6'] }),
      pas('x3', 'm5', 2012, 'PENDENTE', { postos: ['Maj'] })]
  });
  const { passagensAlteradas: alt } = r.mesclarMilitares(e, 'm2', 'm5', mkCtx());
  const by = (id) => alt.find((p) => p.id === id);
  assert.equal(by('x2').status, 'REJEITADO');
  assert.match(by('x2').nota, /Duplicata mesclada/);
  assert.deepEqual(by('x1').corroboradoPor.slice().sort(), ['m6', 'm8']);
  assert.equal(by('x3').chave, 'm2');
  assert.equal(e.passagens[2].chave, 'm5');
});

test('mesclar_militares_valores_diferentes_divergem', () => {
  const e = est({ militares: [mil('m2', 'LIMA'), mil('m5', 'LIMA')],
    passagens: [pas('x1', 'm2', 2009), pas('x2', 'm5', 2009, 'PENDENTE', { postos: ['Maj'] })] });
  const { passagensAlteradas: alt } = r.mesclarMilitares(e, 'm2', 'm5', mkCtx());
  assert.equal(alt.find((p) => p.id === 'x1').status, 'DIVERGENTE');
  assert.equal(alt.find((p) => p.id === 'x2').status, 'DIVERGENTE');
  assert.equal(alt.find((p) => p.id === 'x2').chave, 'm2');
});

test('paraPublico_nao_vaza', () => {
  const e = est({
    militares: [{ chave: 'm2', nomeGuerra: 'LIMA', turma: 2000, nomeCompleto: 'JOAO DE LIMA', token: 't1', criadoEm: '', criadoPor: 'w:5521998765432' }],
    passagens: [pas('x1', 'm2', 2009, 'PENDENTE', { nota: 'segredo', informadoPor: 'w:5521998765432' }), pas('x2', 'm2', 2010, 'REJEITADO')],
    informantes: [{ whatsapp: '5521998765432', chave: 'm2', nomeGuerra: 'LIMA', turma: 2000, modo: 'PROPRIO' }]
  });
  const pub = r.paraPublico(e);
  const s = JSON.stringify(pub);
  ['whatsapp', 't1', 'nota', 'segredo', 'JOAO', '998765432', 'informadoPor'].forEach((x) => assert.ok(!s.includes(x), x));
  assert.deepEqual(pub.passagens.map((p) => p.id), ['x1']);
  assert.deepEqual(pub.militares, [{ chave: 'm2', nomeGuerra: 'LIMA', turma: 2000 }]);
});

test('paraPublico_nao_vaza_whatsapp_de_corroborador', () => {
  const e = est({ militares: [mil('m2', 'LIMA')],
    passagens: [pas('x1', 'm2', 2009, 'PENDENTE', { corroboradoPor: ['m8', 'w:5521912345678'] })] });
  const pub = r.paraPublico(e);
  const s = JSON.stringify(pub);
  assert.ok(!s.includes('w:'));
  assert.ok(!s.includes('21912345678'));
  assert.equal(pub.passagens[0].nCorroboracoes, 2);
  assert.deepEqual(pub.passagens[0].corroboradoPor, ['m8']);
});

test('mesclar_preserva_confirmacao_da_duplicata', () => {
  const e = est({ militares: [mil('m2', 'LIMA'), mil('m5', 'LIMA', 2000)],
    passagens: [pas('x1', 'm2', 2009, 'PENDENTE'), pas('x2', 'm5', 2009, 'CONFIRMADO', { confirmadoPor: 'AUTODECLARADO', informadoPor: 'm5' })] });
  const { passagensAlteradas: alt } = r.mesclarMilitares(e, 'm2', 'm5', mkCtx());
  const by = (id) => alt.find((p) => p.id === id);
  assert.equal(by('x1').status, 'CONFIRMADO');
  assert.equal(by('x1').confirmadoPor, 'AUTODECLARADO');
  assert.equal(by('x2').status, 'REJEITADO');
  assert.match(by('x2').nota, /Duplicata mesclada/);
});

test('mesclar_curador_e_o_mais_forte', () => {
  const e = est({ militares: [mil('m2', 'LIMA'), mil('m5', 'LIMA')],
    passagens: [pas('x1', 'm2', 2009, 'CONFIRMADO', { confirmadoPor: 'AUTODECLARADO' }),
      pas('x2', 'm5', 2009, 'CONFIRMADO', { confirmadoPor: 'CURADOR:a@b.c' })] });
  const { passagensAlteradas: alt } = r.mesclarMilitares(e, 'm2', 'm5', mkCtx());
  assert.equal(alt.find((p) => p.id === 'x1').confirmadoPor, 'CURADOR:a@b.c');
  const e2 = est({ militares: [mil('m2', 'LIMA'), mil('m5', 'LIMA')],
    passagens: [pas('x1', 'm2', 2009, 'CONFIRMADO', { confirmadoPor: 'CURADOR:a@b.c' }),
      pas('x2', 'm5', 2009, 'CONFIRMADO', { confirmadoPor: 'AUTODECLARADO' })] });
  assert.equal(r.mesclarMilitares(e2, 'm2', 'm5', mkCtx()).passagensAlteradas.find((p) => p.id === 'x1').confirmadoPor, 'CURADOR:a@b.c');
});

test('autocadastro_com_homonimo_gera_alerta_sem_vincular', () => {
  const e = est({ militares: [mil('m2', 'LIMA')], passagens: [pas('x1', 'm2', 2009)] });
  const i = inf(null, { nomeGuerra: 'Lima', turma: 1999 });
  const res = r.aplicarSubmissao(e, reg(i, [item({ nomeGuerra: 'LIMA', turma: 1999, ano: 2012 })]), mkCtx());
  assert.equal(res.ok, true);
  assert.equal(res.militaresNovos.length, 1);
  assert.equal(res.informanteChave, 'm1');
  assert.equal(res.passagensNovas[0].chave, 'm1');
  assert.ok(res.alertas.some((a) => a.tipo === 'POSSIVEL_DUPLICATA' && /m2/.test(a.detalhe)));
});

test('autocadastro_sem_homonimo_nao_gera_alerta', () => {
  const e = est({ militares: [mil('m2', 'LIMA', 1990)] });
  const res = r.aplicarSubmissao(e, reg(inf(null, { nomeGuerra: 'LIMA', turma: 1999 }), [item({ turma: 1999, ano: 2012 })]), mkCtx());
  assert.ok(!res.alertas.some((a) => a.tipo === 'POSSIVEL_DUPLICATA'));
});

// ---- Correções da revisão final ----
const WAID = 'w:5521998765432';

test('I1a: PROPRIO com chave pública de militar criado pelo mesmo informante gera AUTOCONFIRMACAO_SUSPEITA (sem bloquear)', () => {
  const m2 = Object.assign(mil('m2', 'LIMA', 1999), { criadoPor: WAID });
  const e = est({ militares: [m2, mil('m9', 'REIS')], passagens: [pas('x9', 'm9', 2009, 'CONFIRMADO')] });
  const res = r.aplicarSubmissao(e, reg(inf('m2', { nomeGuerra: 'LIMA', turma: 1999 }), [item({ chave: 'm2', turma: 1999, ano: 2012 })]), mkCtx());
  assert.equal(res.ok, true);
  assert.equal(res.passagensNovas[0].status, 'CONFIRMADO');
  const a = res.alertas.filter((x) => x.tipo === 'AUTOCONFIRMACAO_SUSPEITA');
  assert.equal(a.length, 1);
  assert.ok(!/5521998765432/.test(a[0].detalhe), 'detalhe não pode conter WhatsApp');
  assert.match(a[0].detalhe, /m2/);
});

test('I1a: sem alerta quando o WhatsApp já está ligado à chave, ou no autocadastro', () => {
  const m2 = Object.assign(mil('m2', 'LIMA', 1999), { criadoPor: WAID });
  const ligado = { whatsapp: '5521998765432', chave: 'm2', nomeGuerra: 'LIMA', turma: 1999, modo: 'PROPRIO' };
  const e = est({ militares: [m2], informantes: [ligado] });
  const res = r.aplicarSubmissao(e, reg(inf('m2', { nomeGuerra: 'LIMA', turma: 1999 }), [item({ chave: 'm2', turma: 1999, ano: 2012 })]), mkCtx());
  assert.equal(res.passagensNovas[0].status, 'CONFIRMADO');
  assert.ok(!res.alertas.some((x) => x.tipo === 'AUTOCONFIRMACAO_SUSPEITA'));
  const auto = r.aplicarSubmissao(est(), reg(inf(null, { nomeGuerra: 'LIMA', turma: 1999 }), [item({ turma: 1999, ano: 2012 })]), mkCtx());
  assert.ok(!auto.alertas.some((x) => x.tipo === 'AUTOCONFIRMACAO_SUSPEITA'));
});

test('I1b: CONFIRMAR souEu pelo mesmo informante que criou o militar (token do avisar) gera alerta', () => {
  // Terceiro registra LIMA e recebe o token em `avisar`.
  const e0 = est({ militares: [mil('m9', 'REIS')], passagens: [pas('x9', 'm9', 2009, 'CONFIRMADO')] });
  const res1 = r.aplicarSubmissao(e0, reg(inf('m9', { modo: 'PARA_OUTRO' }), [item({ nomeGuerra: 'LIMA' })]), mkCtx());
  assert.equal(res1.avisar.length, 1);
  const e1 = aplicar(e0, res1, 'e1');
  const novo = e1.militares.find((m) => m.nomeGuerra === 'LIMA');
  assert.equal(novo.token, res1.avisar[0].token);
  const pid = e1.passagens.find((p) => p.chave === novo.chave).id;
  const res2 = r.aplicarSubmissao(e1, conf(inf('m9', { modo: 'PARA_OUTRO' }), true, [{ passagemId: pid, aceita: true }], novo.token), mkCtx());
  assert.equal(res2.passagensAlteradas[0].status, 'CONFIRMADO');
  const a = res2.alertas.filter((x) => x.tipo === 'AUTOCONFIRMACAO_SUSPEITA');
  assert.equal(a.length, 1);
  assert.ok(!/5521998765432/.test(a[0].detalhe));
  // Outra pessoa (outro WhatsApp, sem relação com o registro) confirmando: sem alerta.
  const res3 = r.aplicarSubmissao(e1, conf(inf(null, { whatsapp: '21911112222' }), true, [{ passagemId: pid, aceita: true }], novo.token), mkCtx());
  assert.ok(!res3.alertas.some((x) => x.tipo === 'AUTOCONFIRMACAO_SUSPEITA'));
});

test('I1b: CONFIRMAR souEu por quem informou a passagem (informadoPor) gera alerta', () => {
  const res = r.aplicarSubmissao(base([], { informadoPor: WAID }), conf(inf(null), true, [{ passagemId: 'x1', aceita: true }]), mkCtx());
  assert.equal(res.passagensAlteradas[0].status, 'CONFIRMADO');
  assert.ok(res.alertas.some((x) => x.tipo === 'AUTOCONFIRMACAO_SUSPEITA'));
});

test('D4: CONFIRMAR souEu sem alterações não limpa passagem DIVERGENTE', () => {
  const e = base([], { status: 'DIVERGENTE', nota: 'Contestação (ANO): foi 2010 — por m8' });
  const res = r.aplicarSubmissao(e, conf(inf(null), true, [{ passagemId: 'x1', aceita: true }]), mkCtx());
  const p = res.passagensAlteradas.find((x) => x.id === 'x1');
  assert.equal(p.status, 'DIVERGENTE');
  assert.equal(p.confirmadoPor, '');
  assert.match(p.nota, /Contestação \(ANO\)/);
  assert.match(p.nota, /Confirmado pelo próprio/);
});

test('R3: PARA_OUTRO com chave existente mantém alerta WHATSAPP_MULTIPLAS_IDENTIDADES', () => {
  const e = est({ militares: [mil('m2', 'LIMA'), mil('m3', 'SOUZA', 1999), mil('m9', 'REIS')], passagens: [pas('x9', 'm9', 2009, 'CONFIRMADO')],
    informantes: [{ whatsapp: '5521998765432', chave: 'm3', nomeGuerra: 'SOUZA', turma: 1999, modo: 'PROPRIO' }] });
  const res = r.aplicarSubmissao(e, reg(inf('m9', { modo: 'PARA_OUTRO' }), [item({ nomeGuerra: 'LIMA', chave: 'm2' })]), mkCtx());
  assert.equal(res.ok, true);
  assert.ok(res.alertas.some((a) => a.tipo === 'WHATSAPP_MULTIPLAS_IDENTIDADES'));
});

test('funcaoOutra diferente não corrobora nem confirma', () => {
  const outra = (txt) => ({ funcoes: ['OUTRA'], funcaoOutra: txt });
  const e = base([], outra('Chefe da Seção'));
  const res = r.aplicarSubmissao(e, reg(inf('m8', { modo: 'PARA_OUTRO' }), [item({ chave: 'm2', funcoes: ['OUTRA'], funcaoOutra: 'Adjunto' })]), mkCtx());
  assert.equal(res.passagensNovas.length, 1);
  assert.equal(res.passagensNovas[0].status, 'DIVERGENTE');
  assert.equal(res.passagensAlteradas.find((p) => p.id === 'x1').status, 'DIVERGENTE');
  // Mesma função (caixa/espaços diferentes) continua corroborando.
  const ok = r.aplicarSubmissao(e, reg(inf('m8', { modo: 'PARA_OUTRO' }), [item({ chave: 'm2', funcoes: ['OUTRA'], funcaoOutra: '  chefe da seção ' })]), mkCtx());
  assert.equal(ok.passagensNovas.length, 0);
  assert.deepEqual(ok.passagensAlteradas[0].corroboradoPor, ['m8']);
  // CONFIRMAR souEu sem alterar valores aceita uma passagem OUTRA.
  const c = r.aplicarSubmissao(e, conf(inf(null), true, [{ passagemId: 'x1', aceita: true }]), mkCtx());
  assert.equal(c.passagensAlteradas[0].status, 'CONFIRMADO');
});

test('normalizarEstado: planilha com strings', () => {
  const bruto = { militares: [{ chave: 'm2', nomeGuerra: 'LIMA', turma: '' }, { chave: 'm3', nomeGuerra: 'X', turma: '1998' }],
    passagens: [Object.assign(pas('x1', 'm2', '2009'), { postos: 'Cap/Maj', funcoes: 'INSTRUTOR', corroboradoPor: 'm8;m7' }),
      Object.assign(pas('x2', 'm3', 2010), { corroboradoPor: '' })],
    informantes: [{ whatsapp: '5521998765432', chave: 'm2', nomeGuerra: 'LIMA', turma: '', modo: 'PROPRIO' }], idsEnvio: ['e1'] };
  const copia = JSON.stringify(bruto);
  const e = r.normalizarEstado(bruto);
  assert.equal(JSON.stringify(bruto), copia);
  assert.equal(e.militares[0].turma, null);
  assert.equal(e.militares[1].turma, 1998);
  assert.equal(e.passagens[0].ano, 2009);
  assert.deepEqual(e.passagens[0].postos, ['Cap', 'Maj']);
  assert.deepEqual(e.passagens[0].funcoes, ['INSTRUTOR']);
  assert.deepEqual(e.passagens[0].corroboradoPor, ['m8', 'm7']);
  assert.deepEqual(e.passagens[1].corroboradoPor, []);
  assert.equal(e.informantes[0].turma, null);
  assert.deepEqual(e.idsEnvio, ['e1']);
  // Já correto: inalterado.
  const ok = est({ militares: [mil('m2', 'LIMA', 1999)], passagens: [pas('x1', 'm2', 2009)] });
  assert.deepEqual(r.normalizarEstado(ok), ok);
});

test('normalizarSubmissao: strings e vazios', () => {
  const bruta = { tipo: 'REGISTRAR', idEnvio: 'e1', informante: inf(null, { turma: '1998' }),
    itens: [{ nomeGuerra: 'LIMA', turma: '', ano: '2009', postos: 'Cap/Maj', funcoes: 'INSTRUTOR' }] };
  const copia = JSON.stringify(bruta);
  const s = r.normalizarSubmissao(bruta);
  assert.equal(JSON.stringify(bruta), copia);
  assert.equal(s.informante.turma, 1998);
  assert.equal(s.itens[0].turma, null);
  assert.equal(s.itens[0].ano, 2009);
  assert.deepEqual(s.itens[0].postos, ['Cap', 'Maj']);
  assert.deepEqual(s.itens[0].funcoes, ['INSTRUTOR']);
  const certa = reg(inf('m2'), [item({ chave: 'm2' })]);
  assert.deepEqual(r.normalizarSubmissao(certa), certa);
});

test('Review Focus 4 com turma "" vinda de planilha', () => {
  const bruto = { militares: [{ chave: 'm2', nomeGuerra: 'LIMA', turma: '', nomeCompleto: '', token: 'tok-m2', criadoEm: '', criadoPor: '' },
    { chave: 'm8', nomeGuerra: 'ALVES', turma: '1999', nomeCompleto: '', token: 'tok-m8', criadoEm: '', criadoPor: '' }],
    passagens: [Object.assign(pas('x1', 'm2', '2009'), { postos: 'Cap', funcoes: 'INSTRUTOR', corroboradoPor: '' }),
      Object.assign(pas('x8', 'm8', '2010', 'CONFIRMADO'), { postos: 'Cap', funcoes: 'INSTRUTOR', corroboradoPor: '' })],
    informantes: [], idsEnvio: [] };
  const e = congelar(r.normalizarEstado(bruto));
  const res = r.aplicarSubmissao(e, conf(inf('m8'), false, [{ passagemId: 'x1', aceita: true }]), mkCtx());
  assert.equal(res.ok, true);
  assert.deepEqual(res.passagensAlteradas[0].corroboradoPor, ['m8']);
  assert.equal(res.passagensAlteradas[0].status, 'PENDENTE');
});

test('paraPublico: omite militares sem passagem visível', () => {
  const e = est({ militares: [mil('m1', 'A'), mil('m2', 'B'), mil('m3', 'C')],
    passagens: [pas('p1', 'm1', 2009, 'CONFIRMADO'), pas('p2', 'm2', 2009, 'REJEITADO')] });
  const pub = r.paraPublico(e);
  assert.deepEqual(pub.militares.map((m) => m.chave), ['m1']);
});

// ---------- Dois links: nada de terceiros nas respostas; reenvio devolve a chave do próprio ----------

const WA_OUTRO = '21911112222';
const regInf = (chave, extra = {}) => ({ whatsapp: '55' + WA, chave, nomeGuerra: 'SILVA', turma: 1998, modo: 'PROPRIO', ...extra });

test('reenvio_proprio_sem_chave_devolve_a_chave_do_informante', () => {
  const e = congelar({ militares: [mil('m5', 'SILVA', 1998)], passagens: [], informantes: [regInf('m5')], idsEnvio: ['e1'],
    whatsappDosEnvios: { e1: '55' + WA } });
  const res = r.aplicarSubmissao(e, reg(inf(null, { nomeGuerra: 'SILVA', turma: 1998 }), [item({ nomeGuerra: 'SILVA', turma: 1998 })]), mkCtx());
  assert.equal(res.ok, true);
  assert.equal(res.informanteChave, 'm5');
  assert.deepEqual([res.militaresNovos, res.passagensNovas, res.passagensAlteradas, res.informantesAtualizados, res.avisar, res.alertas, res.itens],
    [[], [], [], [], [], [], []]);
});

test('reenvio_nao_devolve_chave_para_outro_modo_whatsapp_diferente_ou_ambiguo', () => {
  const base5 = { militares: [], passagens: [], idsEnvio: ['e1'] };
  const sub = (i) => reg(i, [item()]);
  // PARA_OUTRO
  let e = congelar({ ...base5, informantes: [regInf('m5')], whatsappDosEnvios: { e1: '55' + WA } });
  assert.equal(r.aplicarSubmissao(e, sub(inf(null, { modo: 'PARA_OUTRO' })), mkCtx()).informanteChave, null);
  // já tem chave: nada a recuperar
  assert.equal(r.aplicarSubmissao(e, sub(inf('m9')), mkCtx()).informanteChave, null);
  // o envio original foi de outro WhatsApp (alguém reusando um idEnvio para descobrir a chave de terceiros)
  e = congelar({ ...base5, informantes: [regInf('m5')], whatsappDosEnvios: { e1: '55' + WA_OUTRO } });
  assert.equal(r.aplicarSubmissao(e, sub(inf(null)), mkCtx()).informanteChave, null);
  // sem o WhatsApp do envio original
  e = congelar({ ...base5, informantes: [regInf('m5')] });
  assert.equal(r.aplicarSubmissao(e, sub(inf(null)), mkCtx()).informanteChave, null);
  // WhatsApp desconhecido
  e = congelar({ ...base5, informantes: [regInf('m5', { whatsapp: '55' + WA_OUTRO })], whatsappDosEnvios: { e1: '55' + WA } });
  assert.equal(r.aplicarSubmissao(e, sub(inf(null)), mkCtx()).informanteChave, null);
  // registro PARA_OUTRO não conta; duas chaves para o mesmo WhatsApp: ambíguo
  e = congelar({ ...base5, informantes: [regInf('m5', { modo: 'PARA_OUTRO' })], whatsappDosEnvios: { e1: '55' + WA } });
  assert.equal(r.aplicarSubmissao(e, sub(inf(null)), mkCtx()).informanteChave, null);
  e = congelar({ ...base5, informantes: [regInf('m5'), regInf('m6')], whatsappDosEnvios: { e1: '55' + WA } });
  assert.equal(r.aplicarSubmissao(e, sub(inf(null)), mkCtx()).informanteChave, null);
  e = congelar({ ...base5, informantes: [regInf('m5'), regInf('m5'), regInf(null)], whatsappDosEnvios: { e1: '55' + WA } });
  assert.equal(r.aplicarSubmissao(e, sub(inf(null)), mkCtx()).informanteChave, 'm5');
});

test('colega_progressao_contra_dados_confirmados_nao_revela_anos_de_terceiros', () => {
  // LIMA (m2) confirmado como Maj em 2010; um estranho diz Cap em 2011.
  const e = est({ militares: [mil('m2', 'LIMA')], passagens: [pas('x1', 'm2', 2010, 'CONFIRMADO', { postos: ['Maj'] })] });
  const res = r.aplicarSubmissao(e, reg(inf(null, { modo: 'PARA_OUTRO', whatsapp: WA_OUTRO }), [item({ ano: 2011 })]), mkCtx());
  assert.equal(res.itens[0].ok, true);
  assert.deepEqual(res.itens[0].erros, []);
  assert.doesNotMatch(JSON.stringify(res.itens), /2010|Maj/);
  assert.equal(res.passagensNovas.length, 1);
  assert.equal(res.passagensNovas[0].chave, 'm2');
  assert.ok(res.alertas.some((a) => a.tipo === 'PROGRESSAO_INCOERENTE' && /m2/.test(a.detalhe)));
});

test('colega_igual_sem_poder_corroborar_nao_gera_aviso', () => {
  const e = base();
  const res = r.aplicarSubmissao(e, reg(inf(null, { modo: 'PARA_OUTRO', whatsapp: WA_OUTRO }), [item()]), mkCtx());
  assert.equal(res.itens[0].ok, true);
  assert.deepEqual(res.itens[0].avisos, []);
  assert.equal(res.passagensAlteradas.length, 0);
});
