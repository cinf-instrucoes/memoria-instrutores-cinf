// Início de quem preenche: só convida e leva ao registro. Não consulta o servidor.
window.TelaInicio = {
  render(raiz) {
    const C = window.CINF;
    C.local.remover('cinf.retorno'); // voltar ao início cancela um retorno pendente para #colegas

    ui.montar(raiz, ui.tela({
      larga: true,
      corpo: ui.el('div', { class: 'inicio' },
        ui.el('div', { class: 'inicio-texto' },
          ui.el('h1', { class: 'titulo', tabindex: '-1' }, 'Você foi instrutor do C Inf?'),
          ui.el('p', { class: 'lede' }, 'Registre seus anos e lembre de colegas. Leva poucos minutos.')),
        ui.el('div', { class: 'inicio-acoes' },
          ui.botao('Registrar meus anos', () => C.ir('#identificacao')),
          ui.listaAcoes([{ numero: '02', texto: 'Lembrar de colegas', onClick: () => C.ir('#colegas') }])))
    }));
  }
};
