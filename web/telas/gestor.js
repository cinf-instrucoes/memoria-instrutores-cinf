// Painel do gestor (#gestor/<chave>): visão geral do registro, só leitura.
// O servidor confere a chave; recusada, a tela mostra só "Acesso restrito", sem nenhum dado.
window.TelaGestor = {
  render(raiz, params) {
    const C = window.CINF;
    const chave = typeof params.chave === 'string' ? params.chave : '';
    if (!chave) { C.ir('#inicio'); return; }
    const ancora = location.hash;
    const vigente = () => location.hash === ancora;
    const MARCA = 'MEMÓRIA DOS INSTRUTORES · PAINEL DO GESTOR';
    const RODAPE = 'Painel interno · não divulgar este link';
    const el = ui.el;

    function tela(corpo, direita, acao) {
      ui.montar(raiz, ui.tela({ larga: true, marca: MARCA, direita, rodape: RODAPE, titulo: 'Registros', corpo, acao }));
    }

    function kpi(rotulo, valor, tom) {
      return el('div', { class: 'kpi' + (tom ? ' kpi-' + tom : '') },
        el('span', { class: 'kpi-rotulo' }, rotulo),
        el('span', { class: 'kpi-valor' }, String(valor)));
    }

    const SITUACOES = [
      { valor: '', rotulo: 'Todas' },
      { valor: 'CONFIRMADO', rotulo: ROTULOS_STATUS.CONFIRMADO },
      { valor: 'PENDENTE', rotulo: ROTULOS_STATUS.PENDENTE },
      { valor: 'DIVERGENTE', rotulo: ROTULOS_STATUS.DIVERGENTE }
    ];

    function tabela(linhas) {
      if (!linhas.length) return el('p', { class: 'campo-nota' }, 'Nenhum registro com esses filtros.');
      const cab = ['Ano', 'Posto', 'Nome', 'Turma', 'Função', 'Situação'];
      return el('div', { class: 'tabela-rolagem' }, el('table', { class: 'tabela-registro' },
        el('thead', null, el('tr', null, cab.map((c) => el('th', { scope: 'col' }, c)))),
        el('tbody', null, linhas.map((l) => el('tr', null,
          el('td', null, String(l.ano)),
          el('td', null, l.posto),
          el('td', null, l.nome),
          el('td', null, l.turma == null ? '—' : String(l.turma)),
          el('td', null, l.funcao),
          el('td', null, ui.selo(l.status, l.autodeclarado)))))));
    }

    function baixar(linhas) {
      const blob = new Blob([csvDoRegistro(linhas)], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const h = new Date();
      const dois = (n) => String(n).padStart(2, '0');
      const a = el('a', { href: url, download: 'registro-cinf-' + h.getFullYear() + '-' + dois(h.getMonth() + 1) + '-' + dois(h.getDate()) + '.csv' });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function desenhar(d) {
      const st = contagemStatus(d.publico);
      const todas = linhasDoRegistro(d.publico);
      const anos = Array.from(new Set(todas.map((l) => l.ano))).sort((a, b) => b - a);
      const f = { ano: null, nome: '', status: '' };
      let filtradas = todas;
      const contagem = el('p', { class: 'campo-nota', role: 'status' });
      const lista = el('div', { class: 'tabela-lista' });

      function redesenhar() {
        filtradas = filtrarLinhas(todas, f);
        contagem.textContent = 'Mostrando ' + filtradas.length + ' de ' + todas.length + ' registros';
        lista.replaceChildren(tabela(filtradas));
      }

      const campoAno = ui.campo({ id: 'f-ano', rotulo: 'Ano', tipo: 'select',
        opcoes: [{ valor: '', rotulo: 'Todos' }].concat(anos.map((a) => ({ valor: a, rotulo: String(a) }))),
        onInput: (v) => { f.ano = v === '' ? null : Number(v); redesenhar(); } });
      const campoNome = ui.campo({ id: 'f-nome', rotulo: 'Nome', tipo: 'text', onInput: (v) => { f.nome = v; redesenhar(); } });
      campoNome.entrada.setAttribute('placeholder', 'Parte do nome');
      const campoSit = ui.campo({ id: 'f-situacao', rotulo: 'Situação', tipo: 'select', opcoes: SITUACOES,
        onInput: (v) => { f.status = v; redesenhar(); } });
      redesenhar();

      tela([
        el('div', { class: 'kpis' }, [
          kpi('Registros', st.total),
          kpi('Militares', d.publico.militares.length),
          kpi('A confirmar', st.pendente, 'ambar'),
          kpi('Informações diferentes', st.divergente, 'vermelho')
        ]),
        el('div', { class: 'filtros' }, [campoAno, campoNome, campoSit]),
        contagem,
        lista,
        el('div', { class: 'gestor-acao' }, [
          ui.botao('Baixar (CSV)', () => baixar(filtradas)),
          ui.botao('Ver o quadro por ano', () => C.ir('#quadro/' + encodeURIComponent(chave)))
        ])
      ], C.ANO_INICIAL + ' — ' + d.anoAtual);
    }

    function carregar() {
      tela([ui.carregando('Carregando o registro…')], C.ANO_INICIAL + ' — …');
      C.api.dados(chave).then((d) => {
        if (vigente()) desenhar(d);
      }, (e) => {
        if (!vigente()) return;
        if (e && e.message === 'ACESSO_RESTRITO') { C.acessoRestrito(raiz); return; }
        tela([ui.erro('Sem conexão com o registro. Tente de novo em instantes.')], null, ui.botao('Tentar de novo', carregar));
      });
    }

    carregar();
  }
};
