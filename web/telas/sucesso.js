// Registro gravado (#sucesso): lê cinf.sucesso = {gravados, enviados, aConfirmar, avisar:[{id, rotulo, token|null, avisado}], proximo}.
// "Avisar" grava marcarAvisado ANTES de o link do WhatsApp abrir; ao voltar, o item aparece como "avisado ✓".
window.TelaSucesso = {
  render(raiz) {
    const C = window.CINF;
    const CHAVE = 'cinf.sucesso';
    const bruto = C.local.get(CHAVE);
    const valido = bruto && typeof bruto === 'object' && Array.isArray(bruto.avisar) &&
      Number.isFinite(bruto.gravados) && Number.isFinite(bruto.aConfirmar);
    if (!valido) { C.ir('#inicio'); return; }
    let estado = bruto;
    const proximo = typeof estado.proximo === 'string' && /^#(inicio|colegas)(\/\d{4})?$/.test(estado.proximo) ? estado.proximo : '#inicio';
    const idDe = (a) => a.id || a.token;
    const itens = estado.avisar.filter((a) => a && typeof idDe(a) === 'string' && typeof a.rotulo === 'string' && (a.token === null || a.token === undefined || typeof a.token === 'string'));
    const listaEl = ui.el('div', { class: 'pilha' });

    function limpar(c) { while (c.firstChild) c.removeChild(c.firstChild); }
    // Com link pessoal só para quem é novo no registro; os demais recebem o link geral (quem avisa não vê a diferença).
    const linkAviso = (a) => linkWhatsApp(textoPedidoConfirmacao(a.rotulo, a.token ? urlConfirmacao(C.URL_SITE, a.token) : C.URL_SITE));

    function avisar(a) {
      // Grava antes de abrir: o link (âncora real, target _blank) abre depois deste handler.
      estado = marcarAvisado(estado, idDe(a));
      C.local.set(CHAVE, estado);
      // Redesenha depois: tirar a âncora do DOM durante o clique cancelaria a navegação.
      setTimeout(pintar, 400);
    }

    function itemEl(a) {
      const atual = (estado.avisar.find((x) => idDe(x) === idDe(a)) || a);
      const ancora = (texto, tipo) => ui.el('a', {
        class: 'botao botao-' + tipo, href: linkAviso(a), target: '_blank', rel: 'noopener', onclick: () => avisar(a)
      }, texto);
      if (atual.avisado) {
        return ui.el('div', { class: 'pessoa' },
          ui.el('div', { class: 'pessoa-linha' }, ui.el('span', { class: 'pessoa-nome' }, a.rotulo), ui.el('span', { class: 'ok-linha' }, 'avisado ✓')),
          ancora('Avisar ' + a.rotulo + ' de novo', 'secundario'));
      }
      return ancora('Avisar ' + a.rotulo, 'principal-claro');
    }

    function pintar() {
      if (!listaEl.isConnected) return;
      limpar(listaEl);
      itens.forEach((a) => listaEl.appendChild(itemEl(a)));
    }

    const plural = estado.gravados === 1;
    const resumo = 'Gravado: ' + estado.gravados + (plural ? ' registro; ' : ' registros; ') + estado.aConfirmar + (estado.aConfirmar === 1 ? ' ficou a confirmar.' : ' ficaram a confirmar.');
    const ficha = [ui.el('p', { role: 'status' }, estado.jaRecebido ? 'Este envio já tinha sido recebido.' : resumo)];
    if (estado.aConfirmar > 0 || itens.length) {
      ficha.push(ui.el('p', { class: 'campo-nota' }, 'Os colegas que você lembrou ficam "a confirmar" até que eles mesmos ou dois colegas confirmem.'));
    }
    const corpo = [ui.ficha('REGISTRO GRAVADO', ficha)];
    if (itens.length) {
      corpo.push(ui.ficha('Avise os colegas', [listaEl]));
      const grupo = linkWhatsApp(textoAvisoGrupo(itens.map((a) => a.rotulo), C.URL_SITE));
      corpo.push(ui.el('a', { class: 'botao botao-secundario', href: grupo, target: '_blank', rel: 'noopener' }, 'Mandar uma mensagem só no grupo da turma'));
    }
    ui.montar(raiz, ui.tela({
      titulo: 'Obrigado', corpo,
      acao: ui.botao('Continuar', () => { C.local.remover(CHAVE); C.ir(proximo); })
    }));
    pintar();
  }
};
