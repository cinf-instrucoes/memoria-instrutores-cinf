// Quadro por ano (#quadro e #quadro/<ano>): a ficha do ano, busca por nome e filtro "Só o que falta".
// Só o ano aberto é desenhado; a busca é limitada e atrasada para não redesenhar tudo a cada tecla.
window.TelaQuadro = {
  render(raiz, params) {
    const C = window.CINF;
    const I = window.IdentidadeRapida;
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

    // ---------- pessoa ----------
    function pessoaEl(p, a) {
      const acoes = ui.el('div', { class: 'pessoa-acoes' });
      const inf = I.aparelho();
      const pode = I.identificado() && p.status === 'PENDENTE' && p.chave !== inf.chave && podeCorroborar(inf.chave, a, d.publico.passagens);
      const caixa = ui.el('div', { class: 'pessoa' },
        ui.el('div', { class: 'pessoa-linha' }, ui.el('span', { class: 'pessoa-nome' }, p.rotulo), ui.selo(p.status, p.autodeclarado)),
        acoes);
      if (pode) acoes.appendChild(botaoCorroborar(p, a));
      acoes.appendChild(ui.botao('Isso está errado / corrigir', () => {
        TelaContestar.abrir({ passagemId: p.passagemId, ano: a }, p.rotulo, () => { if (vigente()) montarTela(); });
      }, { tipo: 'secundario' }));
      return caixa;
    }

    function botaoCorroborar(p, a) {
      const envios = I.criarEnvios();
      let enviando = false;
      const rotuloBtn = 'Eu servi com ele em ' + a;
      const msg = ui.el('div', null);
      function aviso(no) { limpar(msg); msg.appendChild(no); }
      const btn = ui.botao(rotuloBtn, async () => {
        if (enviando) return;
        enviando = true; btn.disabled = true; btn.textContent = 'Enviando…';
        const sub = montarSubmissao('CORROBORAR', envios.idPara(p.passagemId), I.aparelho(), { passagemIds: [p.passagemId] });
        let res;
        try {
          res = await C.api.enviar(sub);
        } catch (e) {
          enviando = false; btn.disabled = false; btn.textContent = 'Tentar de novo';
          aviso(ui.erro(I.TEXTO_SEM_CONEXAO));
          return;
        }
        enviando = false;
        if (!res || res.ok === false) {
          btn.disabled = false; btn.textContent = rotuloBtn; envios.limpar();
          aviso(ui.erro(((res && res.erros) || []).join(' ') || 'Não foi possível enviar. Tente de novo.'));
          return;
        }
        const avisos = (res.avisos || []).filter((x) => typeof x === 'string');
        btn.textContent = avisos.length ? rotuloBtn : 'Obrigado ✓';
        btn.disabled = !avisos.length;
        aviso(avisos.length ? ui.aviso(avisos.join(' ')) : ui.el('p', { class: 'ok-linha', role: 'status' }, 'Obrigado. Seu apoio foi registrado.'));
      });
      return ui.el('div', { class: 'pilha' }, btn, msg);
    }

    // Lista limitada: o resto aparece sob demanda.
    function secao(titulo, lista, a, chaveSecao, alvo) {
      if (!lista.length) return;
      alvo.appendChild(ui.divisor('── ' + titulo + ' (' + lista.length + ') ──'));
      const k = a + '|' + chaveSecao;
      const n = mostrar[k] || LIMITE_SECAO;
      alvo.appendChild(ui.el('div', { class: 'pilha' }, lista.slice(0, n).map((p) => pessoaEl(p, a))));
      if (lista.length > n) {
        alvo.appendChild(ui.botao('Mostrar mais (' + (lista.length - n) + ')', () => { mostrar[k] = n + LIMITE_SECAO; pintarCorpo(); }, { tipo: 'secundario' }));
      }
    }

    function linhaDestaque(rotuloLinha, lista, a, textoLacuna) {
      if (!lista.length) {
        return ui.lacuna(textoLacuna, ui.botao('Você sabe? ›', () => C.ir('#colegas/' + a), { tipo: 'secundario' }));
      }
      return ui.el('div', { class: 'linha linha-destaque linha-pessoas' },
        ui.el('span', { class: 'linha-rotulo' }, rotuloLinha),
        ui.el('div', { class: 'linha-valor pilha' }, lista.map((p) => pessoaEl(p, a))));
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
      if (!I.identificado() && a.aConfirmar.some((p) => p.status === 'PENDENTE')) {
        f.push(ui.el('div', { class: 'pilha' },
          ui.el('p', { class: 'campo-nota' }, 'Para dizer que serviu com alguém, registre primeiro os seus anos.'),
          ui.botao('Registrar meus anos', () => C.ir('#identificacao'), { tipo: 'secundario' })));
      }
      f.push(linhaDestaque('CMT DO CURSO', a.cmt, a.ano, 'LACUNA: CMT NÃO REGISTRADO'));
      f.push(linhaDestaque('QEMA 2', a.qema2, a.ano, 'LACUNA: QEMA 2 NÃO REGISTRADO'));
      const resto = ui.el('div', { class: 'pilha' });
      if (!a.instrutores.length) {
        resto.appendChild(ui.lacuna('LACUNA: NENHUM INSTRUTOR REGISTRADO', ui.botao('Você sabe? ›', () => C.ir('#colegas/' + a.ano), { tipo: 'secundario' })));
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
        achados.slice(0, LIMITE_BUSCA).map((x) => ui.el('div', { class: 'pilha' }, ui.el('p', { class: 'ano-pequeno' }, String(x.ano)), pessoaEl(x.p, x.ano))));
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
        voltar: () => C.ir('#inicio'), titulo: 'Quadro por ano',
        corpo: [ui.ficha(null, [seletorEl, campoBusca, campoFalta]), corpoEl]
      }));
    }

    // ---------- carga ----------
    function carregar() {
      ui.montar(raiz, ui.tela({ voltar: () => C.ir('#inicio'), titulo: 'Quadro por ano', corpo: [ui.carregando('Carregando o registro…')] }));
      C.api.dados().then((dd) => {
        if (!vigente()) return;
        d = dd;
        quadro = montarQuadro(d.publico, C.ANO_INICIAL, d.anoAtual);
        const pedido = params.ano !== null && params.ano !== undefined && params.ano >= C.ANO_INICIAL && params.ano <= d.anoAtual ? params.ano : null;
        ano = pedido !== null ? pedido : anoDeAbertura(quadro);
        montarTela();
      }).catch(() => {
        if (!vigente()) return;
        ui.montar(raiz, ui.tela({
          voltar: () => C.ir('#inicio'), titulo: 'Quadro por ano',
          corpo: [ui.erro('Sem conexão com o registro. Tente de novo em instantes.')],
          acao: ui.botao('Tentar de novo', carregar)
        }));
      });
    }

    carregar();
  }
};
