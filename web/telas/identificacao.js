// Passos 1-2 do autocadastro: para quem é o registro e quem é a pessoa (inclui "É você?" quando o nome já existe).
// Também guarda o rascunho compartilhado com a tela de autocadastro (passos 3-6).
window.RegistroRascunho = (function () {
  const C = window.CINF;
  const CHAVE = 'cinf.rascunho.autocadastro';
  const ETAPAS = { quem: 1, dados: 2, voce: 2, existe: 2, periodo: 3, posto: 4, funcao: 5, confira: 6 };
  const PASSOS_IDENTIFICACAO = ['quem', 'dados', 'voce', 'existe'];
  let pularAviso = false;

  function pessoaVazia() {
    return { nomeGuerra: '', turma: null, whatsapp: '', chave: null, decisao: null, recusou: null, nomeCompleto: '' };
  }

  function novo() {
    const r = {
      v: 1, passo: 'quem', modo: null, eu: pessoaVazia(), colega: pessoaVazia(), existeDe: null,
      periodos: [{ chegada: null, saida: null, postoInicial: null, anoPromocao: null }],
      mudarFuncao: false, funcoesPorAno: {}, envio: null
    };
    const inf = C.informante();
    if (inf && typeof inf === 'object') {
      r.eu.nomeGuerra = typeof inf.nomeGuerra === 'string' ? inf.nomeGuerra : '';
      r.eu.turma = Number.isInteger(inf.turma) ? inf.turma : null;
      r.eu.whatsapp = typeof inf.whatsapp === 'string' ? inf.whatsapp : '';
      r.eu.chave = inf.chave || null;
    }
    return r;
  }

  function carregar() {
    const r = C.local.get(CHAVE);
    return r && r.v === 1 && r.eu && r.colega && Array.isArray(r.periodos) && r.passo ? r : null;
  }
  function salvar(r) { C.local.set(CHAVE, r); }
  function limpar() { C.local.remover(CHAVE); }
  // Quem é o assunto do registro: o próprio informante ou o colega.
  function sujeito(r) { return r.modo === 'PARA_OUTRO' ? r.colega : r.eu; }

  // Dados do registro; se a rede falhar a página segue sem turmas nem verificação de nome repetido.
  function dados() {
    return C.api.dados().then(
      (d) => ({ publico: d.publico, turmas: d.turmas || [], anoAtual: d.anoAtual, ok: true }),
      () => ({ publico: null, turmas: [], anoAtual: new Date().getFullYear(), ok: false }));
  }

  function anosEntre(de, ate) { const l = []; for (let a = de; a <= ate; a++) l.push(a); return l; }
  function juntar(lista) { return lista.length <= 1 ? lista.join('') : lista.slice(0, -1).join(', ') + ' e ' + lista[lista.length - 1]; }

  return {
    ETAPAS, PASSOS_IDENTIFICACAO, pessoaVazia, novo, carregar, salvar, limpar, sujeito, dados, anosEntre, juntar,
    pular() { pularAviso = true; },
    consumirPular() { const v = pularAviso; pularAviso = false; return v; }
  };
})();

window.TelaIdentificacao = {
  render(raiz) {
    const C = window.CINF;
    const R = window.RegistroRascunho;
    let r = null;
    let d = null;
    let erros = {};

    function irPara(passo) { r.passo = passo; R.salvar(r); desenhar(); }
    function gravar() { R.salvar(r); }
    function chaveDe() { return r.modo === 'PARA_OUTRO' ? 'colega' : 'eu'; }

    // Enter só passa ao campo seguinte; nunca envia.
    function foco(campos, i) {
      const prox = campos[i + 1];
      if (prox && prox.entrada) prox.entrada.focus();
      else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }

    function achar(k) {
      const p = r[k];
      if (!d || !d.publico || p.chave || p.turma === null || !String(p.nomeGuerra).trim()) return null;
      const m = identidadeExistente(String(p.nomeGuerra).trim(), p.turma, d.publico);
      return m && m.chave !== p.recusou ? m : null;
    }

    // Depois dos dados de uma pessoa: pergunta "É você?" se o nome já existe; senão segue.
    function depoisDe(k) {
      if (achar(k)) { r.existeDe = k; irPara('existe'); return; }
      if (k === 'colega') { irPara('voce'); return; }
      r.passo = 'periodo'; R.salvar(r); C.ir('#autocadastro');
    }

    function passoQuem() {
      const btn = ui.botao('Continuar', () => { if (r.modo) irPara('dados'); }, { desabilitado: !r.modo });
      ui.montar(raiz, ui.tela({
        etapa: [1, 6], voltar: () => C.ir('#inicio'), titulo: 'Para quem é este registro?',
        corpo: [ui.escolhas([
          { valor: 'PROPRIO', rotulo: 'Para mim' },
          { valor: 'PARA_OUTRO', rotulo: 'Para outra pessoa' }
        ], r.modo ? [r.modo] : [], (v) => { r.modo = v[0]; gravar(); btn.disabled = false; })],
        acao: btn
      }));
    }

    function formPessoa(k, o) {
      const p = r[k];
      const opcoesTurma = [{ valor: '', rotulo: o.exigeTurma ? 'Escolha o ano…' : 'Não sei' }];
      for (let a = d.anoAtual - CONFIG.ANOS_MIN_APOS_TURMA; a >= CONFIG.TURMA_MIN; a--) {
        const t = d.turmas.find((x) => x.ano === a);
        opcoesTurma.push({ valor: a, rotulo: t ? a + ' — Turma ' + t.nome : String(a) });
      }
      const campos = [];
      campos.push(ui.campo({
        id: k + '-nome', rotulo: 'Nome de guerra', tipo: 'text', maxlength: 200, valor: p.nomeGuerra, erro: erros.nome,
        nota: 'Só o nome de guerra, sem posto.',
        onInput: (v) => { p.nomeGuerra = v; p.chave = null; p.decisao = null; p.recusou = null; gravar(); },
        onEnter: () => foco(campos, 0)
      }));
      campos.push(ui.campo({
        id: k + '-turma', rotulo: 'Ano em que foi declarado Aspirante', tipo: 'select', opcoes: opcoesTurma,
        valor: p.turma === null ? '' : p.turma, erro: erros.turma,
        onInput: (v) => { p.turma = v === '' ? null : Number(v); p.chave = null; p.decisao = null; p.recusou = null; gravar(); }
      }));
      if (o.pedeWhatsApp) {
        campos.push(ui.campo({
          id: k + '-zap', rotulo: 'WhatsApp', tipo: 'tel', valor: p.whatsapp, erro: erros.zap,
          nota: 'Não aparece para ninguém. Serve para confirmar que é você.',
          onInput: (v) => { p.whatsapp = v; gravar(); },
          onEnter: () => foco(campos, 2)
        }));
      }
      function continuar() {
        const e = {};
        if (!String(p.nomeGuerra).trim()) e.nome = 'Informe o nome de guerra';
        if (o.exigeTurma && p.turma === null) e.turma = 'Escolha o ano';
        if (o.pedeWhatsApp && normalizarWhatsApp(p.whatsapp) === null) e.zap = 'Informe um WhatsApp válido';
        erros = e;
        if (Object.keys(e).length) { desenhar(); return; }
        p.nomeGuerra = String(p.nomeGuerra).trim();
        gravar();
        depoisDe(k);
      }
      ui.montar(raiz, ui.tela({
        etapa: [2, 6], voltar: o.voltar, titulo: o.titulo,
        corpo: [ui.ficha(null, campos)], acao: ui.botao('Continuar', continuar)
      }));
    }

    function passoExiste() {
      const k = r.existeDe;
      const p = r[k];
      const m = achar(k);
      if (!m) { depoisDe(k); return; }
      const proprio = k === 'eu';
      const anos = m.anos.length ? ', instrutor em ' + R.juntar(m.anos) : '';
      const pergunta = 'Já existe ' + m.rotulo + anos + '. ' + (proprio ? 'É você?' : 'É essa pessoa?');
      const extra = ui.el('div', null);
      const btn = ui.botao('Continuar', () => {
        if (p.decisao === 'SIM') { p.chave = m.chave; p.nomeCompleto = ''; gravar(); depoisDe(k); return; }
        if (p.decisao === 'NAO') {
          if (!String(p.nomeCompleto).trim()) { mostrarNome('Informe o nome completo'); return; }
          p.recusou = m.chave; p.nomeCompleto = String(p.nomeCompleto).trim(); gravar(); depoisDe(k);
        }
      }, { desabilitado: !p.decisao });
      function mostrarNome(msg) {
        if (p.decisao !== 'NAO') { ui.montar(extra, ui.el('span', null)); return; }
        ui.montar(extra, ui.campo({
          id: k + '-completo', rotulo: 'Nome completo', tipo: 'text', maxlength: 500, valor: p.nomeCompleto, erro: msg,
          nota: 'Serve só para diferenciar duas pessoas com o mesmo nome. Não aparece para ninguém.',
          onInput: (v) => { p.nomeCompleto = v; gravar(); }, onEnter: () => document.activeElement.blur()
        }));
      }
      mostrarNome();
      ui.montar(raiz, ui.tela({
        etapa: [2, 6], voltar: () => irPara(k === 'colega' ? 'dados' : (r.modo === 'PARA_OUTRO' ? 'voce' : 'dados')),
        titulo: proprio ? 'É você?' : 'É essa pessoa?',
        corpo: [
          ui.ficha(null, [ui.el('p', null, pergunta)]),
          ui.escolhas([{ valor: 'SIM', rotulo: 'Sim' }, { valor: 'NAO', rotulo: 'Não' }], p.decisao ? [p.decisao] : [], (v) => {
            p.decisao = v[0]; gravar(); btn.disabled = false; mostrarNome();
          }),
          extra
        ],
        acao: btn
      }));
    }

    function desenhar() {
      if (!r) return;
      if (r.passo === 'quem') { passoQuem(); return; }
      if (!d) {
        ui.montar(raiz, ui.tela({ etapa: [2, 6], voltar: () => irPara('quem'), titulo: 'Quem é você?', corpo: [ui.carregando('Carregando o registro…')] }));
        R.dados().then((dd) => { d = dd; if (location.hash === '#identificacao') desenhar(); });
        return;
      }
      if (r.passo === 'existe') { passoExiste(); return; }
      if (r.passo === 'voce') {
        formPessoa('eu', {
          titulo: 'E você, quem é?', exigeTurma: true, pedeWhatsApp: true,
          voltar: () => { erros = {}; irPara('dados'); }
        });
        return;
      }
      const k = chaveDe();
      formPessoa(k, {
        titulo: k === 'eu' ? 'Quem é você?' : 'Quem é o colega?',
        exigeTurma: k === 'eu', pedeWhatsApp: k === 'eu',
        voltar: () => { erros = {}; irPara('quem'); }
      });
    }

    function abrir(salvo) {
      r = salvo;
      if (!R.PASSOS_IDENTIFICACAO.includes(r.passo)) { C.ir('#autocadastro'); return; }
      desenhar();
    }

    const salvo = R.carregar();
    if (salvo && salvo.modo && !R.consumirPular()) {
      const p = R.sujeito(salvo);
      const quem = String(p.nomeGuerra).trim();
      ui.montar(raiz, ui.tela({
        etapa: [R.ETAPAS[salvo.passo] || 1, 6], voltar: () => C.ir('#inicio'), titulo: 'Continuar de onde parou?',
        corpo: [ui.ficha('Registro em andamento', [
          ui.el('p', null, 'Você começou um registro neste aparelho' + (quem ? ' (' + quem + ')' : '') + '. Quer continuar?')
        ])],
        acao: [
          ui.botao('Continuar', () => abrir(salvo)),
          ui.botao('Começar de novo', () => { R.limpar(); abrir(R.novo()); }, { tipo: 'secundario' })
        ]
      }));
    } else {
      abrir(salvo && salvo.modo ? salvo : R.novo());
    }
    R.dados().then((dd) => { if (!d) { d = dd; } });
  }
};
