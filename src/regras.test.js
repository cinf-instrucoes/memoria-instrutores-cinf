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
