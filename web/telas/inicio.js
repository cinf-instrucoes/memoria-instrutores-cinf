window.TelaInicio = {
  render(raiz) {
    const C = window.CINF;
    C.local.remover('cinf.retorno'); // voltar ao início cancela um retorno pendente para #colegas
    let anoAbertura = null;
    const contador = ui.el('p', { class: 'registro-barra', role: 'status' }, '▸ CARREGANDO…');
    const aviso = ui.el('div', null);

    function abrirColegas() {
      const ir = (ano) => C.ir('#colegas/' + ano);
      if (anoAbertura !== null) { ir(anoAbertura); return; }
      C.api.dados().then((d) => {
        anoAbertura = anoDeAbertura(montarQuadro(d.publico, C.ANO_INICIAL, d.anoAtual));
        ir(anoAbertura);
      }).catch(() => {
        ui.montar(aviso, ui.erro('Sem conexão com o registro. Tente de novo em instantes.'));
      });
    }

    ui.montar(raiz, ui.tela({
      titulo: 'Quem foi instrutor do C Inf?',
      corpo: [
        ui.ficha(null, [
          contador,
          ui.el('p', null, 'Ajude a completar a história do Curso de Infantaria. Leva poucos minutos.')
        ]),
        aviso,
        ui.el('div', { class: 'acoes-inicio' }, [
          ui.botao('Registrar meus anos', () => C.ir('#identificacao')),
          ui.botao('Lembrar de colegas', abrirColegas, { tipo: 'secundario' }),
          ui.botao('Ver o quadro por ano', () => C.ir('#quadro'), { tipo: 'secundario' })
        ])
      ]
    }));

    C.api.dados().then((d) => {
      if (!contador.isConnected) return;
      const q = montarQuadro(d.publico, C.ANO_INICIAL, d.anoAtual);
      const r = resumoCobertura(q);
      anoAbertura = anoDeAbertura(q);
      contador.textContent = '▸ ' + r.militares + ' MILITARES · ' + r.anosComCmt + '/' + r.anos + ' ANOS C/ CMT';
    }).catch(() => {
      if (!contador.isConnected) return;
      contador.textContent = '▸ REGISTRO INDISPONÍVEL';
      ui.montar(aviso, ui.aviso('Não foi possível carregar o registro agora. Verifique sua conexão.'));
    });
  }
};
