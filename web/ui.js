// Componentes: o único lugar que cria elementos do DOM. Todo texto entra por textContent/createTextNode.
const ui = (function () {
  const RODAPE = 'Iniciativa de ex-instrutores · registro colaborativo, não oficial';
  const MARCA = 'ESAO · CURSO DE INFANTARIA';

  function anexar(pai, filho) {
    if (filho === null || filho === undefined || filho === false) return;
    if (Array.isArray(filho)) { filho.forEach((f) => anexar(pai, f)); return; }
    if (typeof filho === 'string' || typeof filho === 'number') { pai.appendChild(document.createTextNode(String(filho))); return; }
    pai.appendChild(filho);
  }

  function el(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    Object.keys(attrs || {}).forEach((k) => {
      const v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'class') e.className = v;
      else if (v === true) e.setAttribute(k, '');
      else e.setAttribute(k, String(v));
    });
    filhos.forEach((f) => anexar(e, f));
    return e;
  }

  function botao(texto, onClick, opcoes) {
    const o = opcoes || {};
    const tipo = o.tipo || 'principal';
    return el('button', {
      type: 'button', class: 'botao botao-' + tipo, disabled: !!o.desabilitado,
      onclick: (ev) => { if (onClick) onClick(ev); }
    }, texto);
  }

  function escolhas(opcoes, selecionados, onMudar, config) {
    const multi = !!(config && config.multi);
    let atual = (selecionados || []).slice();
    const caixa = el('div', { class: 'escolhas', role: multi ? 'group' : 'radiogroup' });
    const botoes = opcoes.map((op) => {
      const marca = el('span', { class: 'escolha-marca', 'aria-hidden': 'true' });
      const b = el('button', {
        type: 'button', class: 'botao botao-escolha', role: multi ? 'checkbox' : 'radio',
        onclick: () => {
          if (multi) atual = atual.includes(op.valor) ? atual.filter((v) => v !== op.valor) : atual.concat([op.valor]);
          else atual = [op.valor];
          pintar();
          if (onMudar) onMudar(atual.slice());
        }
      }, marca, el('span', { class: 'escolha-texto' }, op.rotulo, op.desc ? el('span', { class: 'escolha-desc' }, op.desc) : null));
      caixa.appendChild(b);
      return { b, marca, valor: op.valor };
    });
    function pintar() {
      botoes.forEach((x) => {
        const sel = atual.includes(x.valor);
        x.b.setAttribute('aria-checked', sel ? 'true' : 'false');
        x.marca.textContent = sel ? '✓' : '';
      });
    }
    pintar();
    return caixa;
  }

  function campo(c) {
    const comum = {
      id: c.id, 'aria-invalid': c.erro ? 'true' : null, maxlength: c.maxlength || null,
      'aria-describedby': (c.erro || c.nota) ? c.id + '-msg' : null
    };
    let entrada;
    if (c.tipo === 'select') {
      entrada = el('select', comum, (c.opcoes || []).map((o) => el('option', { value: String(o.valor) }, o.rotulo)));
      if (c.valor !== undefined && c.valor !== null) entrada.value = String(c.valor);
      entrada.addEventListener('change', () => { if (c.onInput) c.onInput(entrada.value); });
    } else {
      entrada = el('input', Object.assign({
        type: c.tipo === 'tel' ? 'tel' : 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
        inputmode: c.tipo === 'tel' ? 'tel' : null
      }, comum));
      entrada.value = c.valor === undefined || c.valor === null ? '' : String(c.valor);
      entrada.addEventListener('input', () => { if (c.onInput) c.onInput(entrada.value); });
      entrada.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && c.onEnter) { ev.preventDefault(); c.onEnter(entrada.value); } });
    }
    const msgs = [];
    if (c.nota) msgs.push(el('p', { class: 'campo-nota' }, c.nota));
    if (c.erro) msgs.push(erro(c.erro));
    const caixa = el('div', { class: 'campo', 'data-erro': c.erro ? '1' : null },
      el('label', { for: c.id }, c.rotulo), entrada,
      msgs.length ? el('div', { id: c.id + '-msg' }, msgs) : null);
    caixa.entrada = entrada;
    return caixa;
  }

  function ficha(titulo, filhos) {
    return el('section', { class: 'ficha' },
      titulo ? el('h2', { class: 'rotulo-secao' }, titulo) : null,
      filhos);
  }

  function selo(status, autodeclarado) {
    const partes = [];
    if (status && ROTULOS_STATUS[status]) {
      partes.push(el('span', { class: 'selo selo-' + status.toLowerCase() }, ROTULOS_STATUS[status]));
    }
    if (autodeclarado) partes.push(el('span', { class: 'selo selo-autodeclarado' }, ROTULO_AUTODECLARADO));
    return el('span', { class: 'selos' }, partes);
  }

  function erro(msg) { return el('div', { class: 'msg msg-erro', role: 'alert' }, msg); }
  function aviso(msg) { return el('div', { class: 'msg msg-aviso', role: 'status' }, msg); }
  function carregando(texto) { return el('p', { class: 'carregando', role: 'status' }, texto || 'Carregando…'); }

  // Linha do quadro: rótulo + conteúdo. destaque = filete dourado (Cmt, QEMA 2).
  function linha(rotulo, conteudo, destaque) {
    return el('div', { class: 'linha' + (destaque ? ' linha-destaque' : '') },
      rotulo ? el('span', { class: 'linha-rotulo' }, rotulo) : null,
      el('span', { class: 'linha-valor' }, conteudo));
  }
  function divisor(texto) { return el('div', { class: 'divisor' }, texto); }
  // Faixa tracejada de lacuna com ação opcional ("Você sabe? ›").
  function lacuna(texto, acao) {
    return el('div', { class: 'lacuna' }, el('span', { class: 'lacuna-texto' }, '⚠ ' + texto), acao || null);
  }

  // Ação secundária: linha numerada ("02 Lembrar de colegas"), separada das outras por filetes.
  function listaAcoes(itens) {
    return el('div', { class: 'lista-acoes' }, itens.map((it) =>
      el('button', { type: 'button', class: 'acao-linha', onclick: () => it.onClick() },
        el('span', { class: 'acao-num', 'aria-hidden': 'true' }, it.numero),
        el('span', { class: 'acao-texto' }, it.texto),
        el('span', { class: 'acao-seta', 'aria-hidden': 'true' }, '→'))));
  }

  // o.marca / o.direita: barra do topo (padrão: ESAO · CURSO DE INFANTARIA + etapa); o.rodape: texto do rodapé;
  // o.larga: tela de duas colunas em telas largas.
  function tela(o) {
    const direita = o.direita || (o.etapa ? 'ETAPA ' + o.etapa[0] + '/' + o.etapa[1] : null);
    const barra = el('header', { class: 'barra-topo' },
      el('span', { class: 'marca' }, o.marca || MARCA),
      direita ? el('span', { class: 'etapa' }, direita) : null);
    const conteudo = el('main', { class: 'conteudo' },
      o.voltar ? botao('‹ Voltar', o.voltar, { tipo: 'voltar' }) : null,
      o.titulo ? el('h1', { class: 'titulo', tabindex: '-1' }, o.titulo) : null,
      o.corpo);
    return el('div', { class: 'tela' + (o.larga ? ' tela-larga' : '') }, barra, conteudo,
      el('footer', { class: 'rodape' }, o.rodape || RODAPE),
      o.acao ? el('div', { class: 'barra-acao' }, o.acao) : null);
  }

  // Troca o conteúdo de um contêiner por um nó.
  function montar(raiz, no) {
    while (raiz.firstChild) raiz.removeChild(raiz.firstChild);
    raiz.appendChild(no);
    // Troca de tela: o foco vai ao primeiro campo inválido ou, se não houver, ao título.
    if (raiz.id === 'app') {
      // A vitrine tem um campo inválido de demonstração: não deve roubar o foco.
      const alvo = location.hash === '#vitrine' ? null : raiz.querySelector('[aria-invalid="true"]');
      if (alvo) { alvo.focus({ preventScroll: true }); alvo.scrollIntoView({ block: 'nearest' }); return; }
      window.scrollTo(0, 0);
      const h = raiz.querySelector('.titulo');
      if (h) h.focus({ preventScroll: true });
    }
  }

  return { RODAPE, MARCA, el, tela, listaAcoes, botao, escolhas, campo, ficha, selo, erro, aviso, carregando, linha, divisor, lacuna, montar };
})();
