const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const vm = require('node:vm');

// Os módulos rodam no navegador e no Apps Script como scripts soltos num escopo global compartilhado
// (sem `require`/`module`). Aqui os carregamos assim, nas duas ordens de carga.
const ARQUIVOS = ['core.js', 'periodo.js', 'regras.js', 'quadro.js', 'mensagens.js', 'backend.js'];
const ORDENS = {
  navegador: ARQUIVOS.concat(['fluxo.js']), // fluxo.js só existe no navegador (não vai para o Apps Script)
  'Apps Script (alfabética)': ARQUIVOS.slice().sort()
};
const fonte = (nome) => fs.readFileSync(path.join(__dirname, nome), 'utf8');
// Code.gs divide o escopo global com os módulos no Apps Script.
const CODE_GS = path.join('..', 'apps-script', 'Code.gs');

function carregar(ordem) {
  const ctx = vm.createContext({});
  ordem.forEach((nome) => vm.runInContext(fonte(nome), ctx, { filename: nome }));
  return ctx;
}

Object.keys(ORDENS).forEach((nomeOrdem) => {
  test('carregamento como scripts globais: ' + nomeOrdem + ' (cadeia completa)', () => {
    const ctx = carregar(ORDENS[nomeOrdem]);
    assert.equal(vm.runInContext('typeof require', ctx), 'undefined');
    ctx.estado = { militares: [], passagens: [], informantes: [], idsEnvio: [] };
    ctx.sub = { tipo: 'REGISTRAR', idEnvio: 'e1',
      informante: { modo: 'PROPRIO', nomeGuerra: 'Silva', turma: 1998, whatsapp: '21998765432', chave: null, identidadesNoAparelho: [] },
      itens: [{ nomeGuerra: 'Silva', turma: 1998, ano: 2010, postos: ['Cap'], funcoes: ['CMT'] }] };
    ctx.ctxRegras = { agora: '2026-12-03T12:00:00Z', anoAtual: 2026, gerarId: () => 'p1', gerarChave: () => 'm1', gerarToken: () => 't1' };
    const saida = vm.runInContext(`
      const res = aplicarSubmissao(estado, sub, ctxRegras);
      const novo = { militares: estado.militares.concat(res.militaresNovos), passagens: estado.passagens.concat(res.passagensNovas),
        informantes: [], idsEnvio: ['e1'] };
      const publico = paraPublico(novo);
      const quadro = montarQuadro(publico, 2009, 2011);
      const cob = resumoCobertura(quadro);
      ({ ok: res.ok, resumo: resumoAno(quadro, 2010), convite: textoConvite('https://x.test/', cob), cob });
    `, ctx);
    assert.equal(saida.ok, true);
    assert.equal(saida.resumo, 'Em 2010: Cmt Cap SILVA, QEMA 2 não registrado, 0 instrutores.');
    assert.match(saida.convite, /Já temos 1 militares e 1 de 3 anos com Cmt identificado/);
  });
});

test('nenhum nome top-level é declarado em dois arquivos', () => {
  const donos = new Map();
  ARQUIVOS.concat(['fluxo.js', CODE_GS]).forEach((nome) => {
    const re = /^(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm;
    let m;
    while ((m = re.exec(fonte(nome)))) {
      assert.ok(!donos.has(m[1]), m[1] + ' declarado em ' + donos.get(m[1]) + ' e em ' + nome);
      donos.set(m[1], nome);
    }
  });
  assert.ok(donos.size > 20);
});

test('auxiliares do Code.gs terminam com _ (exceto pontos de entrada, menu e gatilhos)', () => {
  const publicos = ['doGet', 'doPost', 'onOpen', 'curadoriaAprovar', 'curadoriaRejeitar', 'curadoriaMesclar',
    'curadoriaResolverAlerta', 'curadoriaMostrarLinkGestor', 'curadoriaTrocarChaveGestor', 'criarBackupDiario', 'prepararPlanilha', 'instalarGatilhoBackup'];
  const re = /^(?:function|const|let|var)\s+([A-Za-z_$][\w$]*)/gm;
  let m;
  const src = fonte(CODE_GS);
  while ((m = re.exec(src))) {
    assert.ok(m[1].endsWith('_') || publicos.indexOf(m[1]) >= 0, m[1] + ' deveria terminar com _');
  }
});

test('backend.js carrega como script global (sem APIs do Apps Script)', () => {
  const ctx = carregar(ORDENS['Apps Script (alfabética)']);
  const saida = vm.runInContext(`respostaPublica(processarSubmissao(estadoDasAbas({
      Militares: [CABECALHOS.Militares], Passagens: [CABECALHOS.Passagens], Informantes: [CABECALHOS.Informantes], Log: [CABECALHOS.Log]
    }), { tipo: 'CORROBORAR', idEnvio: 'e', informante: { modo: 'PARA_OUTRO', whatsapp: '21998765432' }, passagemIds: [] },
    criarCtx('2026-12-03T12:00:00Z', 2026, () => '0123456789abcdef')))`, ctx);
  assert.equal(saida.ok, true);
});
