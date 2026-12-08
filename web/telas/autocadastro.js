// Passos 3-6 do autocadastro: período, posto/promoção, função, revisão e envio. O rascunho vem de RegistroRascunho.
window.TelaAutocadastro = {
  render(raiz) {
    const C = window.CINF;
    const R = window.RegistroRascunho;
    const r = R.carregar();
    const sj = r ? R.sujeito(r) : null;
    if (!r || !r.modo || R.PASSOS_IDENTIFICACAO.includes(r.passo) || !String(sj.nomeGuerra).trim()) { C.ir('#identificacao'); return; }

    const TEXTO_SEM_CONEXAO = 'Sem conexão. Seus dados estão guardados neste aparelho — toque para tentar de novo.';
    let d = null;
    let enviando = false;

    const gravar = () => R.salvar(r);
    function irPara(passo) { r.passo = passo; gravar(); desenhar(); }
    function voltarParaIdentificacao() {
      r.passo = r.modo === 'PARA_OUTRO' ? 'voce' : 'dados';
      gravar(); R.pular(); C.ir('#identificacao');
    }
    const numeroOuNull = (v) => (v === '' ? null : Number(v));
    const pilha = (filhos) => ui.el('div', { class: 'pilha' }, filhos);
    function anosDoRegistro() {
      const s = new Set();
      r.periodos.forEach((p) => { if (p.chegada !== null && p.saida !== null) R.anosEntre(p.chegada, p.saida).forEach((a) => s.add(a)); });
      return Array.from(s).sort((a, b) => a - b);
    }

    // ---------- passo 3: período ----------
    function passoPeriodo() {
      const painel = ui.el('div', null);
      const lista = ui.el('div', { class: 'pilha' });
      const btn = ui.botao('Continuar', () => irPara('posto'), { desabilitado: true });
      const opcoesAno = [{ valor: '', rotulo: 'Escolha o ano…' }]
        .concat(R.anosEntre(CONFIG.ANO_INICIAL, d.anoAtual).map((a) => ({ valor: a, rotulo: String(a) })));

      let promocaoLimpa = false;
      // Mudou o período e a promoção ficou de fora: limpa na hora (a escolha é refeita no passo do posto).
      function ajustarPromocao(p) {
        if (p.anoPromocao !== null && ((p.chegada !== null && p.anoPromocao < p.chegada) || (p.saida !== null && p.anoPromocao > p.saida))) {
          p.anoPromocao = null; promocaoLimpa = true;
        }
      }
      function atualizar() {
        const completos = r.periodos.every((p) => p.chegada !== null && p.saida !== null);
        const v = completos ? validarPeriodos(r.periodos, d.anoAtual, sj.turma) : { erros: [], avisos: [] };
        const filhos = v.erros.map((e) => ui.erro(e)).concat(v.avisos.map((a) => ui.aviso(a)));
        if (promocaoLimpa) filhos.push(ui.aviso('A promoção que você tinha marcado ficou fora do período e foi retirada. Marque de novo no próximo passo, se for o caso.'));
        btn.disabled = !(completos && v.erros.length === 0);
        ui.montar(painel, pilha(filhos));
      }
      function desenharLista() {
        ui.montar(lista, pilha(r.periodos.map((p, i) => ui.ficha(r.periodos.length > 1 ? 'Período ' + (i + 1) : null, [
          ui.campo({ id: 'p' + i + '-chegada', rotulo: 'Cheguei em', tipo: 'select', opcoes: opcoesAno, valor: p.chegada === null ? '' : p.chegada,
            onInput: (v) => { p.chegada = numeroOuNull(v); ajustarPromocao(p); gravar(); atualizar(); } }),
          ui.campo({ id: 'p' + i + '-saida', rotulo: 'Saí em', tipo: 'select', opcoes: opcoesAno, valor: p.saida === null ? '' : p.saida,
            onInput: (v) => { p.saida = numeroOuNull(v); ajustarPromocao(p); gravar(); atualizar(); } }),
          r.periodos.length > 1 ? ui.botao('Remover este período', () => { r.periodos.splice(i, 1); gravar(); desenharLista(); atualizar(); }, { tipo: 'secundario' }) : null
        ]))));
      }
      desenharLista();
      atualizar();
      const titulo = r.modo === 'PARA_OUTRO'
        ? 'Anos em que ' + String(sj.nomeGuerra).trim() + ' foi instrutor do Curso de Infantaria (não conta outras funções na EsAO)'
        : 'Anos em que você foi instrutor do Curso de Infantaria (não conta outras funções na EsAO)';
      ui.montar(raiz, ui.tela({
        etapa: [3, 6], voltar: voltarParaIdentificacao, titulo,
        corpo: [lista, ui.botao('+ Adicionar outro período', () => {
          r.periodos.push({ chegada: null, saida: null, postoInicial: null, anoPromocao: null });
          gravar(); desenharLista(); atualizar();
        }, { tipo: 'secundario' }), painel],
        acao: btn
      }));
    }

    // ---------- passo 4: posto ao chegar e promoção ----------
    function passoPosto() {
      const btn = ui.botao('Continuar', () => irPara('funcao'), { desabilitado: true });
      const checar = () => { btn.disabled = !r.periodos.every((p) => p.postoInicial !== null); };
      const fichas = r.periodos.map((p) => {
        if (p.anoPromocao !== null && (p.anoPromocao < p.chegada || p.anoPromocao > p.saida)) p.anoPromocao = null;
        const promo = ui.el('div', { class: 'pilha' });
        function pintarPromo() {
          if (p.postoInicial === null || postoSeguinte(p.postoInicial) === null) { ui.montar(promo, ui.el('span', null)); return; }
          const anos = R.anosEntre(p.chegada, p.saida);
          ui.montar(promo, pilha([
            ui.el('h2', { class: 'rotulo-secao' }, 'Foi promovido nesse período? Em que ano?'),
            ui.escolhas([{ valor: 'NAO', rotulo: 'Não' }].concat(anos.map((a) => ({ valor: a, rotulo: String(a) }))),
              [p.anoPromocao === null ? 'NAO' : p.anoPromocao],
              (v) => { p.anoPromocao = v[0] === 'NAO' ? null : v[0]; gravar(); })
          ]));
        }
        pintarPromo();
        return ui.ficha(r.periodos.length > 1 ? 'Período ' + p.chegada + '–' + p.saida : null, [
          ui.escolhas(POSTOS.map((x) => ({ valor: x, rotulo: x })), p.postoInicial ? [p.postoInicial] : [], (v) => {
            p.postoInicial = v[0];
            if (postoSeguinte(p.postoInicial) === null) p.anoPromocao = null;
            gravar(); pintarPromo(); checar();
          }),
          promo
        ]);
      });
      checar();
      ui.montar(raiz, ui.tela({ etapa: [4, 6], voltar: () => irPara('periodo'), titulo: 'Posto ao chegar', corpo: fichas, acao: btn }));
    }

    // ---------- passo 5: função ----------
    function funcoesValidas() {
      return anosDoRegistro().every((a) => {
        const s = r.funcoesPorAno[a];
        if (!s) return true;
        return s.funcoes.length > 0 && (!s.funcoes.includes('OUTRA') || (String(s.funcaoOutra || '').trim() !== '' && String(s.funcaoOutra).length <= 200));
      });
    }
    function passoFuncao() {
      if (!r.funcaoGeral) r.funcaoGeral = { funcao: 'INSTRUTOR', funcaoOutra: '' };
      const g = r.funcaoGeral;
      const btn = ui.botao('Continuar', () => irPara('confira'));
      const checar = () => {
        btn.disabled = r.mudarFuncao ? !funcoesValidas()
          : (g.funcao === 'OUTRA' && (String(g.funcaoOutra || '').trim() === '' || String(g.funcaoOutra).length > 200));
      };
      const opcoesFuncao = ['INSTRUTOR', 'QEMA2', 'CMT', 'OUTRA'].map((k) => ({
        valor: k, rotulo: FUNCOES[k], desc: FUNCOES_DESC[k] && FUNCOES_DESC[k].charAt(0) !== '[' ? FUNCOES_DESC[k] : null
      }));
      let corpo;
      if (!r.mudarFuncao) {
        const outra = ui.el('div', null);
        const pintarOutra = () => {
          if (g.funcao !== 'OUTRA') { ui.montar(outra, ui.el('span', null)); return; }
          ui.montar(outra, ui.campo({
            id: 'fo-geral', rotulo: 'Descreva a função', tipo: 'text', maxlength: 200, valor: g.funcaoOutra || '',
            erro: String(g.funcaoOutra || '').length > 200 ? 'Máximo de 200 caracteres.' : null,
            onInput: (v) => { g.funcaoOutra = v; gravar(); checar(); }, onEnter: () => document.activeElement.blur()
          }));
        };
        pintarOutra();
        corpo = [
          ui.ficha(null, [
            ui.escolhas(opcoesFuncao, [g.funcao], (v) => { g.funcao = v[v.length - 1] || g.funcao; gravar(); pintarOutra(); checar(); }, { multi: false }),
            outra,
            ui.el('p', { class: 'campo-nota' }, 'Vale para todos os anos informados.')
          ]),
          ui.botao('Foi diferente em algum ano?', () => {
            r.mudarFuncao = true;
            anosDoRegistro().forEach((a) => {
              if (!r.funcoesPorAno[a]) r.funcoesPorAno[a] = { funcoes: [g.funcao], funcaoOutra: g.funcao === 'OUTRA' ? String(g.funcaoOutra || '') : '' };
            });
            gravar(); desenhar();
          }, { tipo: 'secundario' })];
      } else {
        const opcoes = Object.keys(FUNCOES).map((k) => ({
          valor: k, rotulo: FUNCOES[k], desc: FUNCOES_DESC[k] && FUNCOES_DESC[k].charAt(0) !== '[' ? FUNCOES_DESC[k] : null
        }));
        corpo = anosDoRegistro().map((a) => {
          if (!r.funcoesPorAno[a]) r.funcoesPorAno[a] = { funcoes: ['INSTRUTOR'], funcaoOutra: '' };
          const s = r.funcoesPorAno[a];
          const outra = ui.el('div', null);
          function pintarOutra() {
            if (!s.funcoes.includes('OUTRA')) { ui.montar(outra, ui.el('span', null)); return; }
            ui.montar(outra, ui.campo({
              id: 'fo-' + a, rotulo: 'Descreva a função', tipo: 'text', maxlength: 200, valor: s.funcaoOutra || '',
              erro: String(s.funcaoOutra || '').length > 200 ? 'Máximo de 200 caracteres.' : null,
              onInput: (v) => { s.funcaoOutra = v; gravar(); checar(); }, onEnter: () => document.activeElement.blur()
            }));
          }
          pintarOutra();
          return ui.ficha(String(a), [
            ui.escolhas(opcoes, s.funcoes, (v) => { s.funcoes = v; gravar(); pintarOutra(); checar(); }, { multi: true }),
            outra
          ]);
        });
        corpo.push(ui.botao('Voltar: a mesma função em todos os anos', () => { r.mudarFuncao = false; r.funcoesPorAno = {}; gravar(); desenhar(); }, { tipo: 'secundario' }));
      }
      checar();
      ui.montar(raiz, ui.tela({ etapa: [5, 6], voltar: () => irPara('posto'), titulo: r.mudarFuncao ? 'Função' : 'Qual foi sua função?', corpo, acao: btn }));
    }

    // ---------- passo 6: revisão e envio ----------
    function montarItens() {
      const eu = { nomeGuerra: String(sj.nomeGuerra).trim(), turma: sj.turma };
      if (sj.chave) eu.chave = sj.chave;
      const periodos = r.periodos.map((p) => ({ chegada: p.chegada, saida: p.saida, postoInicial: p.postoInicial, anoPromocao: p.anoPromocao }));
      let porAno = {};
      if (!r.mudarFuncao) {
        porAno = funcoesDoPeriodo(anosDoRegistro(), r.funcaoGeral);
      } else {
        Object.keys(r.funcoesPorAno).forEach((a) => {
          const s = r.funcoesPorAno[a];
          const o = { funcoes: s.funcoes.slice() };
          if (s.funcoes.includes('OUTRA')) o.funcaoOutra = String(s.funcaoOutra || '').trim();
          porAno[a] = o;
        });
      }
      const itens = itensDoAutocadastro(periodos, porAno, eu, d.anoAtual);
      const completo = String(sj.nomeCompleto || '').trim();
      if (!sj.chave && completo) itens.forEach((i) => { i.nomeCompleto = completo; });
      return itens;
    }
    function montarInformante() {
      const ids = C.local.get('cinf.identidades');
      return {
        modo: r.modo, nomeGuerra: String(r.eu.nomeGuerra).trim(), turma: r.eu.turma, whatsapp: celularBR(r.eu.whatsapp),
        chave: r.eu.chave || null, identidadesNoAparelho: Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : []
      };
    }
    // Um idEnvio por envio lógico: o mesmo enquanto o conteúdo não muda (tentar de novo reusa); mudou, novo.
    function idEnvioPara(informante, itens) {
      const assinatura = JSON.stringify({ informante, itens });
      if (!r.envio || r.envio.assinatura !== assinatura) r.envio = { id: novoIdEnvio(), assinatura };
      gravar();
      return r.envio.id;
    }

    // Guarda a identidade criada no servidor. Envio PARA_OUTRO nunca sobrescreve um registro que já tem chave.
    function guardarIdentidade(informante, chaveRes) {
      const anterior = C.informante();
      if (informante.modo === 'PARA_OUTRO') {
        // Nunca identifica quem preenche: só guarda os contatos, com chave nula, se não havia registro com chave.
        if (anterior && anterior.chave) return;
        C.salvarInformante(Object.assign({}, informante, { chave: null }));
        return;
      }
      const chave = chaveRes || informante.chave || null;
      C.salvarInformante(Object.assign({}, informante, { chave }));
      if (chave && informante.identidadesNoAparelho.indexOf(chave) < 0) C.local.set('cinf.identidades', informante.identidadesNoAparelho.concat([chave]));
    }

    function passoConfira() {
      let itens = montarItens();
      const lacunas = lacunasCurtas(itens.map((i) => i.ano));
      const msgs = ui.el('div', null);
      const btn = ui.botao('Está certo, enviar', enviar);

      async function enviar() {
        if (enviando) return;
        enviando = true;
        btn.disabled = true;
        btn.textContent = 'Enviando…';
        ui.montar(msgs, ui.carregando('Enviando… pode levar alguns segundos.'));
        itens = montarItens();
        const informante = montarInformante();
        const sub = montarSubmissao('REGISTRAR', idEnvioPara(informante, itens), informante, { itens });
        let res;
        try {
          res = await C.api.enviar(sub);
        } catch (e) {
          enviando = false; btn.disabled = false; btn.textContent = 'Tentar de novo';
          ui.montar(msgs, ui.erro(TEXTO_SEM_CONEXAO));
          return;
        }
        const itensRes = (res && res.itens) || [];
        const falhas = itensRes.filter((it) => !it.ok);
        if (!res || res.ok === false || falhas.length > 0) {
          if (res && res.informanteChave) {
            guardarIdentidade(informante, res.informanteChave);
            if (r.modo === 'PROPRIO') r.eu.chave = res.informanteChave;
          }
          r.envio = null; gravar();
          enviando = false; btn.disabled = false;
          btn.textContent = falhas.length > 0 && res.ok !== false ? 'Reenviar' : 'Está certo, enviar';
          const linhas = ((res && res.erros) || []).slice();
          itensRes.forEach((it, k) => {
            if (!it.ok && itens[k]) (it.erros || []).forEach((e) => linhas.push(itens[k].ano + ': ' + e));
          });
          ui.montar(msgs, pilha((linhas.length ? linhas : ['Não foi possível gravar. Confira os dados e tente de novo.']).map((l) => ui.erro(l))));
          return;
        }
        let chaveRes = res.informanteChave;
        const jaRecebido = envioJaRecebido(res, itens.length);
        if (jaRecebido && informante.modo === 'PROPRIO' && !informante.chave) {
          // Resposta perdida num envio anterior: no reenvio o servidor devolve a chave de quem enviou.
          if (!chaveRes) {
            enviando = false; btn.disabled = false; btn.textContent = 'Tentar de novo';
            ui.montar(msgs, ui.erro('Seu registro já foi recebido, mas não foi possível confirmar a identificação. Seus dados estão guardados neste aparelho — toque para tentar de novo.'));
            return;
          }
          r.eu.chave = chaveRes;
        }
        guardarIdentidade(informante, chaveRes);
        R.limpar();
        // Quem veio de #colegas/<ano> sem identificação volta para lá (cinf.retorno); senão segue para o ano do registro.
        const retorno = C.local.get('cinf.retorno');
        C.local.remover('cinf.retorno');
        C.local.set('cinf.sucesso', Object.assign(estadoSucesso(res, itens.length, r.modo === 'PARA_OUTRO' ? itens : undefined), { proximo: retorno && typeof retorno.hash === 'string' && retorno.ate > Date.now() && /^#colegas(\/\d{4})?$/.test(retorno.hash) ? retorno.hash : '#colegas/' + itens[0].ano }));
        C.ir('#sucesso');
      }

      const corpo = [ui.ficha('Confira', [
        ui.linha('Registro de', rotulo([], String(sj.nomeGuerra).trim(), sj.turma).trim()),
        ui.el('p', { class: 'frase-revisao' }, fraseRevisao(itens, sj.turma))
      ])];
      if (lacunas.length) {
        corpo.push(ui.lacuna('Você não informou ' + R.juntar(lacunas) + '. Foi instrutor nesses anos também?',
          ui.botao('Sim, incluir', () => {
            lacunas.forEach((g) => {
              const p = r.periodos.find((x) => x.saida === g - 1);
              if (p) p.saida = g;
            });
            r.envio = null; gravar(); desenhar();
          }, { tipo: 'secundario' })));
      }
      corpo.push(msgs);
      ui.montar(raiz, ui.tela({ etapa: [6, 6], voltar: () => irPara('funcao'), titulo: 'Confira', corpo, acao: btn }));
    }

    function desenhar() {
      if (!d) return;
      const f = { periodo: passoPeriodo, posto: passoPosto, funcao: passoFuncao, confira: passoConfira }[r.passo];
      (f || passoPeriodo)();
    }

    ui.montar(raiz, ui.tela({ etapa: [R.ETAPAS[r.passo] || 3, 6], voltar: voltarParaIdentificacao, titulo: 'Carregando', corpo: [ui.carregando('Carregando o registro…')] }));
    R.dados().then((dd) => {
      if (location.hash !== '#autocadastro') return;
      d = dd;
      desenhar();
    });
  }
};
