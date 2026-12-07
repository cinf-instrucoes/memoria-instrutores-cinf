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
    const LIMITE_DECIDIR = 10;
    const el = ui.el;

    const SITUACAO = {
      cmt: { classe: 'cel-cmt', texto: 'Cmt registrado' },
      instrutores: { classe: 'cel-instrutores', texto: 'só instrutores registrados' },
      vazio: { classe: 'cel-vazio', texto: 'nada registrado' },
      fora: { classe: 'cel-fora', texto: 'ainda não chegou' }
    };

    function tela(corpo, direita, acao) {
      ui.montar(raiz, ui.tela({ larga: true, marca: MARCA, direita, rodape: RODAPE, titulo: 'Visão geral do registro', corpo, acao }));
    }

    function painel(titulo, filhos, extra) {
      return el('section', { class: 'painel' + (extra ? ' ' + extra : '') }, el('h2', { class: 'painel-titulo' }, titulo), filhos);
    }

    function kpi(rotulo, valor, tom) {
      return el('div', { class: 'kpi' + (tom ? ' kpi-' + tom : '') },
        el('span', { class: 'kpi-rotulo' }, rotulo),
        el('span', { class: 'kpi-valor' }, String(valor)));
    }

    function barras(decadas) {
      return painel('Cmt do Curso identificado, por década', el('div', { class: 'barras' }, decadas.map((d) => {
        const texto = d.comCmt + '/' + d.total;
        return el('div', { class: 'barra-linha' },
          el('span', { class: 'barra-rotulo' }, d.rotulo),
          el('progress', { class: 'barra', max: d.total || 1, value: d.comCmt, 'aria-label': d.rotulo + ': Cmt identificado em ' + d.comCmt + ' de ' + d.total + ' anos' }, texto),
          el('span', { class: 'barra-valor', 'aria-hidden': 'true' }, texto));
      })));
    }

    function regua(decadas) {
      const cab = el('tr', null, el('td', { class: 'regua-canto' }),
        Array.from({ length: 10 }, (_, i) => el('th', { scope: 'col', class: 'regua-digito', 'aria-label': 'final ' + i }, String(i))));
      const linhas = decadas.map((d) => el('tr', null,
        el('th', { scope: 'row', class: 'regua-decada' }, d.rotulo),
        d.anos.map((a) => {
          const s = SITUACAO[a.situacao];
          return el('td', { class: 'cel ' + s.classe, 'aria-label': a.situacao === 'fora' ? null : 'ano ' + a.ano + ': ' + s.texto, 'aria-hidden': a.situacao === 'fora' ? 'true' : null });
        })));
      const legenda = el('ul', { class: 'legenda' },
        el('li', null, el('span', { class: 'cel cel-cmt', 'aria-hidden': 'true' }), 'Cmt registrado'),
        el('li', null, el('span', { class: 'cel cel-instrutores', 'aria-hidden': 'true' }), 'só instrutores'),
        el('li', null, el('span', { class: 'cel cel-vazio', 'aria-hidden': 'true' }), 'nada ainda'));
      return painel('Régua de anos', [
        el('table', { class: 'regua' }, el('caption', { class: 'so-leitor' }, 'Anos por década, de 1990 até hoje'), el('thead', null, cab), el('tbody', null, linhas)),
        legenda
      ]);
    }

    function decidir(r) {
      const lista = r.itens.length
        ? el('ul', { class: 'decidir' }, r.itens.map((x) => el('li', { class: 'decidir-item' },
          el('div', { class: 'decidir-texto' }, el('span', { class: 'decidir-nome' }, x.rotulo), el('span', { class: 'decidir-ano' }, String(x.ano))),
          ui.selo(x.status, false))))
        : el('p', null, 'Nada para decidir agora.');
      const mais = r.total > r.itens.length ? el('p', { class: 'campo-nota' }, 'E mais ' + (r.total - r.itens.length) + ' no quadro completo.') : null;
      return painel('Para decidir', [lista, mais], 'painel-largo');
    }

    function desenhar(d) {
      const quadro = montarQuadro(d.publico, C.ANO_INICIAL, d.anoAtual);
      const cob = resumoCobertura(quadro);
      const st = contagemStatus(d.publico);
      const decadas = porDecada(quadro);
      tela([
        el('div', { class: 'kpis' }, [
          kpi('Anos com Cmt', cob.anosComCmt + '/' + cob.anos),
          kpi('Militares', cob.militares),
          kpi('A confirmar', st.pendente, 'ambar'),
          kpi('Informações diferentes', st.divergente, 'vermelho')
        ]),
        el('div', { class: 'painel-grade' }, [barras(decadas), regua(decadas), decidir(paraDecidir(quadro, LIMITE_DECIDIR))]),
        el('div', { class: 'gestor-acao' }, ui.botao('Ver o quadro completo', () => C.ir('#quadro/' + encodeURIComponent(chave))))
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
