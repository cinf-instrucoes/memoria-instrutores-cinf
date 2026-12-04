// Rota não linkada (#vitrine): todos os componentes e estados, para conferir o visual e a segurança de texto.
window.TelaVitrine = {
  render(raiz) {
    const C = window.CINF;
    const MALICIOSO = '<img src=x onerror=alert(1)>';
    let sel1 = ['Maj'];
    let selN = ['CMT', 'INSTRUTOR'];
    let ultimo = ui.el('p', { class: 'texto-2' }, 'Nenhum toque ainda.');

    const selos = ui.el('div', { class: 'vitrine-grupo' },
      ['CONFIRMADO', 'PENDENTE', 'DIVERGENTE', 'REJEITADO'].map((s) => ui.el('div', null, ui.selo(s, false))),
      ui.el('div', null, ui.selo('PENDENTE', true)),
      ui.el('div', null, ui.selo(null, true)));

    const quadro = ui.ficha(null, [
      ui.el('div', { class: 'ficha-cabeca' }, ui.el('span', { class: 'ano-grande' }, '2009'), ui.selo('CONFIRMADO', false)),
      ui.linha('Cmt do curso', ['TC COSTA (T 1985) ', ui.selo('CONFIRMADO', false)], true),
      ui.linha('QEMA 2', ['Maj LIMA ', ui.selo('PENDENTE', false)], true),
      ui.divisor('Instrutores (3)'),
      ui.linha(null, ['Cap SILVA (T 1998) ', ui.selo('CONFIRMADO', true)]),
      ui.linha(null, [MALICIOSO + ' (T 1999) ', ui.selo('DIVERGENTE', false)]),
      ui.linha(null, ['Cap/Maj SOUZA (T 1998)']),
      ui.lacuna('Lacuna: QEMA 2 não registrado', ui.botao('Você sabe?', () => {}, { tipo: 'secundario' }))
    ]);

    ui.montar(raiz, ui.tela({
      titulo: 'Vitrine de componentes',
      etapa: [2, 6],
      voltar: () => C.ir('#inicio'),
      corpo: [
        ui.ficha('Selos de status', selos),
        ui.ficha('Quadro como ficha', quadro),
        ui.ficha('Escolha única (posto)', [
          ui.escolhas(['Cap', 'Maj', 'TC', 'Cel'].map((p) => ({ valor: p, rotulo: p })), sel1, (v) => { sel1 = v; ultimo.textContent = 'Posto: ' + v.join(); })
        ]),
        ui.ficha('Escolha múltipla (função)', [
          ui.escolhas([
            { valor: 'CMT', rotulo: 'Cmt do Curso', desc: 'Comandou o Curso de Infantaria' },
            { valor: 'INSTRUTOR', rotulo: 'Instrutor', desc: 'Instrutor do Curso de Infantaria' },
            { valor: 'OUTRA', rotulo: 'Outra' }
          ], selN, (v) => { selN = v; ultimo.textContent = 'Funções: ' + v.join(); }, { multi: true }),
          ultimo
        ]),
        ui.ficha('Campos', [
          ui.campo({ id: 'v-nome', rotulo: 'Nome de guerra', tipo: 'text', valor: MALICIOSO, nota: 'Só o nome de guerra, sem posto.', onInput: () => {} }),
          ui.campo({ id: 'v-turma', rotulo: 'Ano em que foi declarado Aspirante', tipo: 'select', valor: '1998',
            opcoes: [{ valor: '1997', rotulo: '1997' }, { valor: '1998', rotulo: '1998' }], onInput: () => {} }),
          ui.campo({ id: 'v-zap', rotulo: 'Seu WhatsApp', tipo: 'tel', valor: '', erro: 'Informe um número com DDD.', onInput: () => {} })
        ]),
        ui.ficha('Sugestões de nome', [
          ui.el('div', { class: 'sugestoes' }, [
            ui.botao('Maj SOUZA (T 1998) · 2009–2010', () => {}, { tipo: 'sugestao' }),
            ui.botao(MALICIOSO + ' (T 1999) · 2011', () => {}, { tipo: 'sugestao' })
          ])
        ]),
        ui.ficha('Mensagens', [
          ui.erro('Nome já registrado com outra turma.'),
          ui.aviso('Confira os anos: a turma é de 1998 e o primeiro ano informado é 2000.'),
          ui.carregando('Enviando…')
        ]),
        ui.ficha('Botões', [
          ui.botao('Secundário', () => {}, { tipo: 'secundario' }),
          ui.botao('Secundário desabilitado', () => {}, { tipo: 'secundario', desabilitado: true })
        ])
      ],
      acao: [ui.botao('Botão principal', () => {}), ui.botao('Principal desabilitado', () => {}, { desabilitado: true })]
    }));
  }
};
