// Quadro por ano (#quadro/<chave> e #quadro/<chave>/<ano>): só para o gestor, com a chave do link; somente leitura.
// A ficha do ano, busca por nome e filtro "Só o que falta". Sem chave aceita pelo servidor, nada é desenhado.
// Só o ano aberto é desenhado; a busca é limitada e atrasada para não redesenhar tudo a cada tecla.
window.TelaQuadro = {
  render(raiz, params) {
    const C = window.CINF;
    const chave = typeof params.chave === 'string' ? params.chave : '';
    if (!chave) { C.ir('#inicio'); return; }
    const voltar = () => C.ir('#gestor/' + encodeURIComponent(chave));
    const LIMITE_SECAO = 30;
    const LIMITE_BUSCA = 40;
    const ancora = location.hash;
    const vigente = () => location.hash === ancora;

    let d = null;
    let quadro = null;
    let ano = null;
    let soFalta = false;
    let busca = '';
    let temporizador = null;
    const mostrar = {}; // "ano|secao" -> quantas pessoas já liberadas
    const corpoEl = ui.el('div', { class: 'pilha' });
    const seletorEl = ui.el('div', null);

    const falta = (a) => a.lacunas.length > 0 || a.aConfirmar.length > 0;
    const visiveis = () => (soFalta ? quadro.filter(falta) : quadro);

    function limpar(c) { while (c.firstChild) c.removeChild(c.firstChild); }

    // ---------- pessoa (somente leitura) ----------
    function pessoaEl(p) {
      return ui.el('div', { class: 'pessoa' },
        ui.el('div', { class: 'pessoa-linha' }, ui.el('span', { class: 'pessoa-nome' }, p.rotulo), ui.selo(p.status, p.autodeclarado)));
    }

    // Lista limitada: o resto aparece sob demanda.
    function secao(titulo, lista, a, chaveSecao, alvo) {
      if (!lista.length) return;
      alvo.appendChild(ui.divisor('── ' + titulo + ' (' + lista.length + ') ──'));
      const k = a + '|' + chaveSecao;
      const n = mostrar[k] || LIMITE_SECAO;
      alvo.appendChild(ui.el('div', { class: 'pilha' }, lista.slice(0, n).map((p) => pessoaEl(p))));
      if (lista.length > n) {
        alvo.appendChild(ui.botao('Mostrar mais (' + (lista.length - n) + ')', () => { mostrar[k] = n + LIMITE_SECAO; pintarCorpo(); }, { tipo: 'secundario' }));
      }
    }

    function linhaDestaque(rotuloLinha, lista, a, textoLacuna) {
      if (!lista.length) {
        return ui.lacuna(textoLacuna, null);
      }
      return ui.el('div', { class: 'linha linha-destaque linha-pessoas' },
        ui.el('span', { class: 'linha-rotulo' }, rotuloLinha),
        ui.el('div', { class: 'linha-valor pilha' }, lista.map((p) => pessoaEl(p))));
    }

    // ---------- ficha do ano ----------
    function fichaDoAno(a) {
      const lista = visiveis();
      const i = lista.findIndex((x) => x.ano === a.ano);
      // A lista vem do ano mais recente ao mais antigo: "‹" vai ao ano anterior (mais antigo), "›" ao seguinte.
      const anterior = i >= 0 && i + 1 < lista.length ? lista[i + 1].ano : null;
      const seguinte = i > 0 ? lista[i - 1].ano : null;
      const ir = (x) => () => { ano = x; seletorPintar(); pintarCorpo(); };
      const nav = ui.el('div', { class: 'nav-ano' },
        ui.el('button', { type: 'button', class: 'botao botao-secundario', 'aria-label': 'Ano anterior', disabled: anterior === null, onclick: ir(anterior) }, '‹'),
        ui.el('button', { type: 'button', class: 'botao botao-secundario', 'aria-label': 'Próximo ano', disabled: seguinte === null, onclick: ir(seguinte) }, '›'));
      const f = [ui.el('div', { class: 'ficha-cabeca' }, ui.el('h2', { class: 'ano-grande' }, String(a.ano)), nav)];
      a.alertas.forEach((t) => f.push(ui.aviso(t)));
      f.push(linhaDestaque('CMT DO CURSO', a.cmt, a.ano, 'LACUNA: CMT NÃO REGISTRADO'));
      f.push(linhaDestaque('QEMA 2', a.qema2, a.ano, 'LACUNA: QEMA 2 NÃO REGISTRADO'));
      const resto = ui.el('div', { class: 'pilha' });
      if (!a.instrutores.length) {
        resto.appendChild(ui.lacuna('LACUNA: NENHUM INSTRUTOR REGISTRADO', null));
      } else {
        secao('INSTRUTORES', a.instrutores, a.ano, 'ins', resto);
      }
      secao('OUTROS', a.outros, a.ano, 'out', resto);
      secao('A CONFIRMAR', a.aConfirmar, a.ano, 'conf', resto);
      f.push(resto);
      return ui.ficha(null, f);
    }

    // ---------- busca ----------
    function resultadosBusca() {
      const termo = busca.trim();
      const alvo = chaveNome(termo);
      const chaves = new Set();
      d.publico.militares.forEach((m) => {
        if (parecidos(termo, m.nomeGuerra) || (alvo.length >= 2 && chaveNome(m.nomeGuerra).indexOf(alvo) >= 0)) chaves.add(m.chave);
      });
      const achados = [];
      quadro.forEach((a) => {
        [a.cmt, a.qema2, a.instrutores, a.outros, a.aConfirmar].forEach((l) => l.forEach((p) => {
          if (chaves.has(p.chave)) achados.push({ ano: a.ano, p });
        }));
      });
      return achados;
    }

    function pintarBusca() {
      const achados = resultadosBusca();
      limpar(corpoEl);
      if (!achados.length) { corpoEl.appendChild(ui.ficha(null, [ui.el('p', null, 'Ninguém encontrado com esse nome.')])); return; }
      const f = [ui.divisor('── RESULTADOS (' + achados.length + ') ──')].concat(
        achados.slice(0, LIMITE_BUSCA).map((x) => ui.el('div', { class: 'pilha' }, ui.el('p', { class: 'ano-pequeno' }, String(x.ano)), pessoaEl(x.p))));
      if (achados.length > LIMITE_BUSCA) f.push(ui.aviso('Mostrando ' + LIMITE_BUSCA + ' de ' + achados.length + '. Escreva mais do nome para refinar.'));
      corpoEl.appendChild(ui.ficha(null, f));
    }

    function pintarCorpo() {
      if (busca.trim()) { pintarBusca(); return; }
      limpar(corpoEl);
      const lista = visiveis();
      if (!lista.length) {
        corpoEl.appendChild(ui.ficha(null, [ui.el('p', null, 'Nenhum ano com lacuna ou registro a confirmar. Tudo certo por aqui.')]));
        return;
      }
      let a = lista.find((x) => x.ano === ano);
      if (!a) { a = lista[0]; ano = a.ano; seletorPintar(); }
      corpoEl.appendChild(fichaDoAno(a));
    }

    // ---------- controles ----------
    function seletorPintar() {
      const lista = visiveis();
      ui.montar(seletorEl, ui.campo({
        id: 'q-ano', rotulo: 'Ano', tipo: 'select',
        opcoes: lista.map((a) => ({ valor: a.ano, rotulo: String(a.ano) + (a.lacunas.length ? ' · falta ' + a.lacunas.length : '') })),
        valor: ano,
        onInput: (v) => { ano = Number(v); busca = ''; pintarCorpo(); }
      }));
    }

    function montarTela() {
      const campoBusca = ui.campo({
        id: 'q-busca', rotulo: 'Buscar nome', tipo: 'text', valor: busca,
        onInput: (v) => {
          busca = v;
          if (temporizador) clearTimeout(temporizador);
          temporizador = setTimeout(() => { temporizador = null; if (vigente()) pintarCorpo(); }, 250);
        },
        onEnter: () => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
      });
      const campoFalta = ui.escolhas([{ valor: 'falta', rotulo: 'Só o que falta', desc: 'Anos sem Cmt, QEMA 2 ou instrutores, ou com registros a confirmar' }],
        soFalta ? ['falta'] : [], (v) => {
          soFalta = v.includes('falta');
          const lista = visiveis();
          if (lista.length && !lista.some((x) => x.ano === ano)) ano = lista[0].ano;
          seletorPintar(); pintarCorpo();
        }, { multi: true });
      seletorPintar();
      pintarCorpo();
      ui.montar(raiz, ui.tela({
        voltar, titulo: 'Quadro por ano',
        corpo: [ui.ficha(null, [seletorEl, campoBusca, campoFalta]), corpoEl]
      }));
    }

    // ---------- carga ----------
    function carregar() {
      ui.montar(raiz, ui.tela({ voltar, titulo: 'Quadro por ano', corpo: [ui.carregando('Carregando o registro…')] }));
      C.api.dados(chave).then((dd) => {
        if (!vigente()) return;
        d = dd;
        quadro = montarQuadro(d.publico, C.ANO_INICIAL, d.anoAtual);
        const pedido = params.ano !== null && params.ano !== undefined && params.ano >= C.ANO_INICIAL && params.ano <= d.anoAtual ? params.ano : null;
        ano = pedido !== null ? pedido : anoDeAbertura(quadro);
        montarTela();
      }).catch((e) => {
        if (!vigente()) return;
        if (e && e.message === 'ACESSO_RESTRITO') { C.acessoRestrito(raiz); return; }
        ui.montar(raiz, ui.tela({
          voltar, titulo: 'Quadro por ano',
          corpo: [ui.erro('Sem conexão com o registro. Tente de novo em instantes.')],
          acao: ui.botao('Tentar de novo', carregar)
        }));
      });
    }

    carregar();
  }
};
