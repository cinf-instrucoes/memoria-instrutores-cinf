// Passo 1 do autocadastro: quem é a pessoa. "Registrar meus anos" é sempre para si; colegas vão por "Lembrar de colegas".
// Não consulta quem já está no registro: o servidor decide (mesmo nome e turma = mesmo militar).
// Também guarda o rascunho compartilhado com a tela de autocadastro (passos 2-5).
window.RegistroRascunho = (function () {
  const C = window.CINF;
  const CHAVE = 'cinf.rascunho.autocadastro';
  const VALIDADE_MS = 6 * 3600 * 1000; // rascunho esquecido num aparelho compartilhado some em 6 h
  // 'quem', 'voce' e 'existe' só aparecem em rascunhos antigos; são tratados como 'dados'.
  const ETAPAS = { quem: 1, dados: 1, voce: 1, existe: 1, periodo: 2, posto: 3, funcao: 4, confira: 5 };
  const TOTAL_ETAPAS = 5;
  const PASSOS_IDENTIFICACAO = ['quem', 'dados', 'voce', 'existe'];
  let pularAviso = false;

  function pessoaVazia() {
    return { nomeGuerra: '', turma: null, whatsapp: '', chave: null, decisao: null, recusou: null, nomeCompleto: '' };
  }

  function novo() {
    const r = {
      v: 1, passo: 'dados', modo: 'PROPRIO', eu: pessoaVazia(), colega: pessoaVazia(), existeDe: null,
      periodos: [{ chegada: null, saida: null, postoInicial: null, anoPromocao: null }],
      mudarFuncao: false, funcoesPorAno: {}, funcaoGeral: { funcao: 'INSTRUTOR', funcaoOutra: '' }, envio: null
    };
    // Começa sempre em branco: o aparelho pode ser de outra pessoa. A identidade guardada (CINF.informante) só é
    // consultada por baixo (chaveDoAparelho) e nunca aparece na tela.
    return r;
  }

  function carregar() {
    const r = C.local.get(CHAVE);
    // Rascunho antigo "Para outra pessoa": essa opção saiu deste fluxo, então é descartado.
    if (r && r.modo === 'PARA_OUTRO') { C.local.remover(CHAVE); return null; }
    const ok = r && r.v === 1 && r.eu && r.colega && Array.isArray(r.periodos) && r.passo;
    if (ok && typeof r.salvoEm === 'number' && Date.now() - r.salvoEm > VALIDADE_MS) { C.local.remover(CHAVE); return null; }
    return ok ? r : null;
  }
  function salvar(r) { r.salvoEm = Date.now(); C.local.set(CHAVE, r); }
  function limpar() { C.local.remover(CHAVE); }
  // Quem é o assunto do registro: o próprio informante ou o colega.
  function sujeito(r) { return r.modo === 'PARA_OUTRO' ? r.colega : r.eu; }

  // Só turmas e ano atual (público). Se a rede falhar, a página segue sem os nomes das turmas.
  function dados() {
    return C.api.basico().then(
      (d) => ({ turmas: Array.isArray(d.turmas) ? d.turmas : [], anoAtual: Number.isInteger(d.anoAtual) ? d.anoAtual : new Date().getFullYear(), ok: true }),
      () => ({ turmas: [], anoAtual: new Date().getFullYear(), ok: false }));
  }

  function anosEntre(de, ate) { const l = []; for (let a = de; a <= ate; a++) l.push(a); return l; }
  function juntar(lista) { return lista.length <= 1 ? lista.join('') : lista.slice(0, -1).join(', ') + ' e ' + lista[lista.length - 1]; }

  return {
    ETAPAS, TOTAL_ETAPAS, PASSOS_IDENTIFICACAO, pessoaVazia, novo, carregar, salvar, limpar, sujeito, dados, anosEntre, juntar,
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

    // Enter só passa ao campo seguinte; nunca envia.
    function foco(campos, i) {
      const prox = campos[i + 1];
      if (prox && prox.entrada) prox.entrada.focus();
      else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }

    // A identidade guardada neste aparelho vale só se nome e turma continuam os mesmos.
    function chaveDoAparelho(p) {
      const inf = C.informante();
      if (!inf || typeof inf !== 'object' || !inf.chave) return null;
      const turma = inf.turma === null || inf.turma === undefined || inf.turma === '' ? null : Number(inf.turma);
      return chaveNome(inf.nomeGuerra || '') === chaveNome(p.nomeGuerra) && turma === p.turma ? inf.chave : null;
    }

    // Depois dos dados da pessoa, segue para o período.
    function depoisDe() { r.passo = 'periodo'; R.salvar(r); C.ir('#autocadastro'); }

    function formPessoa(k, o) {
      const p = r[k];
      const opcoesTurma = [{ valor: '', rotulo: o.exigeTurma ? 'Escolha o ano…' : (o.rotuloSemTurma || 'Não sei') }];
      for (let a = d.anoAtual - CONFIG.ANOS_MIN_APOS_TURMA; a >= CONFIG.TURMA_MIN; a--) {
        const t = d.turmas.find((x) => x.ano === a);
        opcoesTurma.push({ valor: a, rotulo: t ? a + ' — Turma ' + t.nome : String(a) });
      }
      const campos = [];
      campos.push(ui.campo({
        id: k + '-nome', rotulo: o.rotuloNome || 'Nome de guerra', tipo: 'text', maxlength: 200, valor: p.nomeGuerra, erro: erros.nome,
        nota: 'Só o nome de guerra, sem posto.',
        onInput: (v) => { p.nomeGuerra = v; p.chave = null; gravar(); },
        onEnter: () => foco(campos, 0)
      }));
      campos.push(ui.campo({
        id: k + '-turma', rotulo: 'Ano em que foi declarado Aspirante', tipo: 'select', opcoes: opcoesTurma,
        valor: p.turma === null ? '' : p.turma, erro: erros.turma,
        onInput: (v) => { p.turma = v === '' ? null : Number(v); p.chave = null; gravar(); }
      }));
      if (o.pedeWhatsApp) {
        campos.push(ui.campo({
          id: k + '-zap', rotulo: o.rotuloZap || 'WhatsApp', tipo: 'tel', valor: p.whatsapp, erro: erros.zap,
          nota: o.notaZap || 'Não aparece para ninguém. Serve para confirmar que é você.',
          onInput: (v) => { p.whatsapp = v; gravar(); },
          onEnter: () => foco(campos, 2)
        }));
      }
      function continuar() {
        const e = {};
        const erroNome = validarNomeGuerra(p.nomeGuerra);
        if (!String(p.nomeGuerra).trim()) e.nome = 'Informe o nome de guerra';
        else if (erroNome) e.nome = erroNome;
        if (o.exigeTurma && p.turma === null) e.turma = 'Escolha o ano';
        if (o.pedeWhatsApp && celularBR(p.whatsapp) === null) e.zap = 'Informe um celular com DDD, ex.: (21) 99876-5432';
        erros = e;
        if (Object.keys(e).length) { desenhar(); return; }
        p.nomeGuerra = String(p.nomeGuerra).trim();
        p.chave = chaveDoAparelho(p);
        gravar();
        depoisDe();
      }
      ui.montar(raiz, ui.tela({
        etapa: [1, R.TOTAL_ETAPAS], voltar: o.voltar, titulo: o.titulo,
        corpo: [ui.ficha(null, campos)], acao: ui.botao('Continuar', continuar)
      }));
    }

    function desenhar() {
      if (!r) return;
      if (!d) {
        ui.montar(raiz, ui.tela({ etapa: [1, R.TOTAL_ETAPAS], voltar: () => C.ir('#inicio'), titulo: 'Quem é você?', corpo: [ui.carregando('Carregando o registro…')] }));
        R.dados().then((dd) => { d = dd; if (location.hash === '#identificacao') desenhar(); });
        return;
      }
      formPessoa('eu', {
        titulo: 'Quem é você?', rotuloNome: 'Nome de guerra', exigeTurma: true, pedeWhatsApp: true,
        voltar: () => { erros = {}; C.ir('#inicio'); }
      });
    }

    function abrir(salvo) {
      r = salvo;
      if (r.passo === 'quem' || r.passo === 'voce' || r.passo === 'existe') { r.passo = 'dados'; R.salvar(r); }
      if (!R.PASSOS_IDENTIFICACAO.includes(r.passo)) { C.ir('#autocadastro'); return; }
      desenhar();
    }

    const salvo = R.carregar();
    if (salvo && salvo.modo && !R.consumirPular()) {
      ui.montar(raiz, ui.tela({
        etapa: [R.ETAPAS[salvo.passo] || 1, R.TOTAL_ETAPAS], voltar: () => C.ir('#inicio'), titulo: 'Continuar de onde parou?',
        corpo: [ui.ficha('Registro em andamento', [
          ui.el('p', null, 'Você começou um registro neste aparelho. Quer continuar?')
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
