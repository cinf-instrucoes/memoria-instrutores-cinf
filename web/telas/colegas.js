// Lembrar colegas (#colegas/<ano>): formulário simples (ano + linhas de nome, posto, função e turma opcional),
// colar lista e envio em lote por ano. Não mostra nada do que já está no registro: só usa turmas e ano atual (basico).
(function () {
  const C = window.CINF;
  const TEXTO_SEM_CONEXAO = 'Sem conexão. Seus dados estão guardados neste aparelho — toque para tentar de novo.';
  const ENVIOS = {}; // ano -> { id, assinatura }: um idEnvio por envio lógico, vive enquanto a página estiver aberta

  const chaveRascunho = (ano) => 'cinf.rascunho.colegas.' + ano;
  const chaveAcumulo = (ano) => 'cinf.colegas.acumulo.' + ano;

  // Soma o resultado de mais um lote ao que já foi gravado antes (falha parcial seguida de reenvio).
  function somar(anterior, novo) {
    if (!anterior) return novo;
    const vistos = new Set();
    const avisar = anterior.avisar.concat(novo.avisar).filter((a) => { const id = a.id || a.token; if (vistos.has(id)) return false; vistos.add(id); return true; });
    // Nomes reenviados depois de um erro contam uma vez só em `enviados`.
    return { gravados: anterior.gravados + novo.gravados, enviados: anterior.gravados + novo.enviados, aConfirmar: anterior.aConfirmar + novo.aConfirmar, avisar };
  }

  function montarInformante() {
    return informanteDoAparelho(C.informante(), C.local.get('cinf.identidades'));
  }

  // Troca os filhos de um contêiner por zero ou mais nós (contêiner vazio some via CSS :empty).
  function pintar(c, filhos) {
    while (c.firstChild) c.removeChild(c.firstChild);
    [].concat(filhos).forEach((f) => { if (f) c.appendChild(f); });
  }

  // Antes da lista: quem está lembrando (nome de guerra e WhatsApp), na mesma rota.
  function telaIdentificar(raiz, depois) {
    const anterior = C.informante();
    // Já cadastrado (tem chave) mas sem celular válido: o nome é conhecido, pede-se só o WhatsApp.
    const conhecido = !!(anterior && typeof anterior === 'object' && anterior.chave);
    const nome = conhecido ? null : ui.campo({ id: 'lembra-nome', rotulo: 'Seu nome de guerra', tipo: 'text', valor: '', onEnter: () => { const z = raiz.querySelector('#lembra-zap'); if (z) z.focus(); } });
    if (nome) nome.entrada.setAttribute('maxlength', '200');
    const zap = window.IdentidadeRapida.campoWhatsApp('lembra-zap', '', { rotulo: 'Seu WhatsApp', nota: 'Não aparece para ninguém. Serve para saber quem lembrou.' });
    const msg = ui.el('div', null);
    function continuar() {
      if (nome) {
        const e = validarNomeGuerra(nome.entrada.value);
        if (e) { pintar(msg, ui.erro(e)); nome.entrada.focus(); return; }
      }
      const n = zap.validar();
      if (n === null) { pintar(msg, null); return; }
      C.salvarInformante(identidadeParaLembrar(anterior, nome ? nome.entrada.value : '', n));
      depois();
    }
    const quem = conhecido ? ui.el('p', null, 'Lembrando como ' + (anterior.nomeGuerra || '')) : nome;
    ui.montar(raiz, ui.tela({
      voltar: () => C.ir('#inicio'), titulo: 'Antes, quem está lembrando?',
      corpo: [ui.ficha(null, [ui.el('div', { class: 'pilha' }, [quem, zap.no])])],
      acao: [msg, ui.botao('Continuar', continuar)]
    }));
    (nome ? nome.entrada : raiz.querySelector('#lembra-zap')).focus();
  }

  window.TelaColegas = {
    render(raiz, params) {
      if (precisaIdentificarParaLembrar(C.informante())) { telaIdentificar(raiz, () => this.render(raiz, params)); return; }
      C.local.remover('cinf.retorno');

      const R = window.RegistroRascunho;
      const ancora = location.hash;
      let d = null;
      let ano = null;
      let linhas = [];
      const postoPadrao = 'Cap';
      let enviando = false;
      let falhaRede = false;
      let listaEl = null;
      let anoEl = null;
      let colarEl = null;
      let msgs = null;
      let btn = null;
      let entradas = [];
      let finalizando = false;

      const vigente = () => location.hash === ancora;
      const novaLinha = (extra) => Object.assign({ nomeGuerra: '', posto: postoPadrao, funcao: 'INSTRUTOR', turma: null }, extra);
      const vazia = (l) => !String(l.nomeGuerra).trim() && l.estado !== 'GRAVADA';

      // O rascunho vale 6 h neste aparelho (aparelho compartilhado: não deixar nomes digitados para sempre).
      function carregarLinhas() {
        const guardado = C.local.get(chaveRascunho(ano));
        const v = Array.isArray(guardado) ? guardado
          : (guardado && Array.isArray(guardado.linhas) && Date.now() - guardado.em < 21600000 ? guardado.linhas : null);
        if (!v) { if (guardado) C.local.remover(chaveRascunho(ano)); return []; }
        return v.filter((x) => x && typeof x === 'object').map((x) => {
          const l = novaLinha({
            nomeGuerra: typeof x.nomeGuerra === 'string' ? x.nomeGuerra : '',
            posto: POSTOS.includes(x.posto) ? x.posto : postoPadrao,
            funcao: FUNCOES[x.funcao] ? x.funcao : 'INSTRUTOR',
            turma: Number.isInteger(x.turma) ? x.turma : null
          });
          if (typeof x.funcaoOutra === 'string') l.funcaoOutra = x.funcaoOutra;
          if (x.estado === 'GRAVADA' || x.estado === 'ERRO') l.estado = x.estado;
          if (typeof x.erro === 'string') l.erro = x.erro;
          return l;
        });
      }
      function salvar() {
        if (linhas.every(vazia)) C.local.remover(chaveRascunho(ano)); else C.local.set(chaveRascunho(ano), { em: Date.now(), linhas });
      }
      function garantirLinhaVazia() {
        if (!linhas.length || !vazia(linhas[linhas.length - 1])) linhas.push(novaLinha());
      }
      function tirarVazias() { linhas = linhas.filter((l) => !vazia(l)); }

      function atualizarBotao() {
        const n = itensDasLinhas(linhas, ano).itens.length;
        const concluir = n === 0 && linhas.some((l) => l.estado === 'GRAVADA');
        btn.disabled = enviando || (n === 0 && !concluir);
        btn.textContent = enviando ? 'Enviando…' : (falhaRede ? 'Tentar de novo' : (concluir ? 'Concluir' : (n === 0 ? 'Enviar nomes' : 'Enviar ' + n + (n === 1 ? ' nome' : ' nomes'))));
      }
      function mudou() { falhaRede = false; salvar(); atualizarBotao(); }

      function opcoesTurma() {
        const op = [{ valor: '', rotulo: 'Não sei' }];
        for (let a = ano - CONFIG.ANOS_MIN_APOS_TURMA; a >= CONFIG.TURMA_MIN; a--) {
          const t = (d.turmas || []).find((x) => x.ano === a);
          op.push({ valor: a, rotulo: t ? a + ' — Turma ' + t.nome : String(a) });
        }
        return op;
      }

      // ---------- uma linha ----------
      function linhaEl(l, i) {
        if (l.estado === 'GRAVADA') {
          const fn = l.funcao === 'OUTRA' ? (String(l.funcaoOutra || '').trim() || FUNCOES.OUTRA) : (FUNCOES[l.funcao] || l.funcao);
          return { no: ui.el('section', { class: 'ficha linha-colega linha-gravada' },
            ui.el('p', { class: 'mono' }, ui.el('span', { class: 'ok-linha' }, '✓ '), rotulo([l.posto], normalizarNomeGuerra(l.nomeGuerra), l.turma) + ' · ' + fn)) };
        }
        const nome = ui.campo({
          id: 'colega-nome-' + i, rotulo: 'Nome de guerra', tipo: 'text', valor: l.nomeGuerra, erro: l.estado === 'ERRO' ? (l.erro || 'Não foi possível gravar') : null,
          onInput: (v) => {
            l.nomeGuerra = v;
            delete l.estado; delete l.erro;
            mudou();
          },
          onEnter: () => {
            if (i + 1 < linhas.length) { const p = entradas[i + 1]; if (p) p.focus(); return; }
            if (!vazia(l)) { garantirLinhaVazia(); salvar(); desenharLinhas(linhas.length - 1); atualizarBotao(); }
          }
        });
        nome.classList.add('nome-colega');
        nome.entrada.setAttribute('maxlength', '200');
        nome.entrada.setAttribute('placeholder', 'Nome de guerra');
        nome.entrada.setAttribute('aria-label', 'Nome de guerra, linha ' + (i + 1));
        const remover = ui.botao('✕', () => {
          linhas.splice(i, 1); garantirLinhaVazia(); salvar();
          // Se só sobraram linhas já gravadas (ex.: removeu a única com erro), conclui em vez de travar.
          if (itensDasLinhas(linhas, ano).itens.length === 0 && linhas.some((x) => x.estado === 'GRAVADA')) { finalizar(); return; }
          desenharLinhas(); atualizarBotao();
        }, { tipo: 'secundario' });
        remover.classList.add('botao-remover');
        remover.setAttribute('aria-label', 'Remover linha ' + (i + 1));

        const posto = ui.el('div', { class: 'campo posto-grade' },
          ui.escolhas(POSTOS.map((p) => ({ valor: p, rotulo: p })), [l.posto], (v) => { l.posto = v[0]; mudou(); }));
        const outra = ui.el('div', null);
        function pintarOutra() {
          pintar(outra, l.funcao === 'OUTRA'
            ? ui.campo({ id: 'colega-outra-' + i, rotulo: 'Qual função?', tipo: 'text', valor: l.funcaoOutra || '', onInput: (v) => { l.funcaoOutra = v.slice(0, 200); mudou(); } })
            : null);
        }
        const funcao = ui.el('div', { class: 'campo funcao-grade' },
          ui.escolhas(ORDEM_FUNCOES.map((k) => ({ valor: k, rotulo: FUNCOES[k] })), [l.funcao], (v) => { l.funcao = v[0]; mudou(); pintarOutra(); }));
        pintarOutra();
        const turma = ui.campo({
          id: 'colega-turma-' + i, rotulo: 'Turma (opcional)', tipo: 'select', opcoes: opcoesTurma(), valor: l.turma === null ? '' : l.turma,
          onInput: (v) => { l.turma = v === '' ? null : Number(v); mudou(); }
        });
        turma.classList.add('turma-colega');
        const no = ui.el('section', { class: 'ficha linha-colega' + (l.estado === 'ERRO' ? ' linha-erro' : '') },
          ui.el('div', { class: 'linha-nome' }, nome, remover), posto, funcao, outra, turma);
        return { no, entrada: nome.entrada };
      }

      function desenharLinhas(foco) {
        const itens = linhas.map((l, i) => linhaEl(l, i));
        entradas = itens.map((x) => x.entrada || null);
        ui.montar(listaEl, ui.el('div', { class: 'pilha' }, itens.map((x) => x.no)));
        if (foco !== undefined && entradas[foco]) entradas[foco].focus();
      }

      // ---------- colar lista ----------
      function abrirColar() {
        if (colarEl.firstChild) { pintar(colarEl, null); return; }
        const area = ui.el('textarea', { id: 'colar-texto', rows: '4', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
        const aviso = ui.el('div', null);
        pintar(colarEl, ui.ficha('Colar lista', [
          ui.el('div', { class: 'campo area' }, ui.el('label', { for: 'colar-texto' }, 'Nomes separados por vírgula, ponto e vírgula ou linha'), area,
            ui.el('p', { class: 'campo-nota' }, 'Pode incluir o posto: Cap Silva, Maj. Costa; TC Lima e Silva')),
          aviso,
          ui.botao('Gerar linhas', () => {
            const achados = separarLista(area.value);
            if (!achados.length) { ui.montar(aviso, ui.aviso('Nenhum nome encontrado no texto.')); return; }
            tirarVazias();
            achados.forEach((a) => {
              const l = novaLinha({ nomeGuerra: a.nomeGuerra, posto: a.posto || postoPadrao });
              const e = validarNomeGuerra(a.nomeGuerra);
              if (e) { l.estado = 'ERRO'; l.erro = e; }
              linhas.push(l);
            });
            garantirLinhaVazia(); salvar();
            pintar(colarEl, null);
            desenharLinhas(); atualizarBotao();
          }, { tipo: 'secundario' })
        ]));
        area.focus();
      }

      // ---------- envio ----------
      function paraEnvio() {
        return linhas.map((l) => ({
          nomeGuerra: normalizarNomeGuerra(l.nomeGuerra), posto: l.posto, funcao: l.funcao,
          funcaoOutra: l.funcao === 'OUTRA' ? String(l.funcaoOutra || '').trim() : undefined,
          turma: l.turma === null ? null : Number(l.turma), estado: l.estado
        }));
      }
      function travar(sim) {
        [listaEl, anoEl, colarEl].forEach((e) => { if (sim) e.setAttribute('inert', ''); else e.removeAttribute('inert'); });
      }
      function livre() { enviando = false; travar(false); atualizarBotao(); }

      // Conclui o ano: tudo que tinha para enviar está gravado. Limpa rascunho e acúmulo e vai ao sucesso.
      function finalizar() {
        if (finalizando) return; // toque duplo em Concluir: o segundo não pode sobrescrever cinf.sucesso
        finalizando = true;
        if (btn) btn.disabled = true;
        const n = linhas.filter((l) => l.estado === 'GRAVADA').length;
        const acumulado = C.local.get(chaveAcumulo(ano)) || { gravados: n, enviados: n, aConfirmar: 0, avisar: [] };
        C.local.remover(chaveRascunho(ano)); C.local.remover(chaveAcumulo(ano));
        C.local.set('cinf.sucesso', Object.assign({}, acumulado, { proximo: ano < d.anoAtual ? '#colegas/' + (ano + 1) : '#inicio' }));
        if (vigente()) C.ir('#sucesso');
      }
      function idParaLote(assinatura) {
        ENVIOS[ano] = ENVIOS[ano] || {};
        if (!ENVIOS[ano][assinatura]) ENVIOS[ano][assinatura] = novoIdEnvio();
        return ENVIOS[ano][assinatura];
      }

      async function enviar() {
        if (enviando) return;
        // Confere a lista antes de enviar: repetidas idênticas contam uma vez; nome inválido ou repetido com dados diferentes trava.
        const conf = conferirLista(linhas);
        let juntou = 0;
        if (conf.descartar.length) { linhas = linhas.filter((l, i) => conf.descartar.indexOf(i) < 0); juntou = conf.descartar.length; }
        const conf2 = juntou ? conferirLista(linhas) : conf;
        if (Object.keys(conf2.erros).length) {
          linhas = linhas.map((l, i) => (conf2.erros[i] ? Object.assign({}, l, { estado: 'ERRO', erro: conf2.erros[i] }) : l));
          salvar(); desenharLinhas(); atualizarBotao();
          const n = Object.keys(conf2.erros).length;
          ui.montar(msgs, ui.erro('Nada foi enviado ainda. ' + n + (n === 1 ? ' linha precisa' : ' linhas precisam') + ' de correção — veja as marcadas.'));
          const primeira = listaEl.querySelector('[aria-invalid="true"]');
          if (primeira) primeira.focus();
          return;
        }
        if (juntou) { salvar(); desenharLinhas(); }
        const { itens, indices } = itensDasLinhas(paraEnvio(), ano);
        if (!itens.length) { if (linhas.some((l) => l.estado === 'GRAVADA')) finalizar(); return; }
        enviando = true; falhaRede = false; travar(true); atualizarBotao();
        ui.montar(msgs, ui.carregando('Enviando… pode levar alguns segundos.'));
        const informante = montarInformante();
        let reenvio = false;
        // O backend aceita no máximo 50 itens por envio: lotes em sequência, cada um com seu idEnvio (estável nas retentativas).
        const lotes = dividirEmLotes(itens, indices, 50);
        for (let k = 0; k < lotes.length; k++) {
          const lote = lotes[k];
          const assinatura = JSON.stringify({ informante, itens: lote.itens });
          const sub = montarSubmissao('REGISTRAR', idParaLote(assinatura), informante, { itens: lote.itens });
          let res;
          try {
            res = await C.api.enviar(sub);
          } catch (e) {
            falhaRede = true; livre();
            ui.montar(msgs, ui.erro(TEXTO_SEM_CONEXAO));
            return;
          }
          delete ENVIOS[ano][assinatura]; // depois de uma resposta, reenviar é um novo envio lógico
          if (!res || res.ok === false) {
            livre();
            ui.montar(msgs, ui.el('div', { class: 'pilha' }, ((res && res.erros && res.erros.length) ? res.erros : ['Não foi possível gravar. Confira os dados e tente de novo.']).map((m) => ui.erro(m))));
            desenharLinhas();
            return;
          }
          if (envioJaRecebido(res, lote.itens.length)) {
            // Resposta perdida num envio anterior: o servidor já tinha gravado este lote.
            reenvio = true;
            const ok = { ok: true, itens: lote.itens.map(() => ({ ok: true })) };
            linhas = aplicarResultado(linhas, lote.indices, ok);
          } else {
            linhas = aplicarResultado(linhas, lote.indices, res);
            C.local.set(chaveAcumulo(ano), somar(C.local.get(chaveAcumulo(ano)), estadoSucesso(res, lote.itens.length, lote.itens)));
          }
          salvar();
        }
        const faltam = itensDasLinhas(linhas, ano).itens.length;
        if (faltam === 0 && !reenvio) { finalizar(); return; }
        if (!vigente()) return;
        livre();
        desenharLinhas();
        const n = linhas.filter((l) => l.estado === 'GRAVADA').length;
        const avisoReenvio = reenvio ? ui.aviso('Este envio já tinha sido recebido.') : null;
        if (faltam === 0) { ui.montar(msgs, ui.el('div', { class: 'pilha' }, [avisoReenvio])); return; }
        ui.montar(msgs, ui.el('div', { class: 'pilha' }, [avisoReenvio, ui.erro((n ? n + (n === 1 ? ' nome gravado. ' : ' nomes gravados. ') : '') + faltam + (faltam === 1 ? ' linha precisa' : ' linhas precisam') + ' de correção — veja as marcadas.')]));
        const primeira = listaEl.querySelector('[aria-invalid="true"]');
        if (primeira) primeira.focus();
      }

      // ---------- tela ----------
      function desenhar() {
        const navegar = (a) => () => C.ir('#colegas/' + a);
        const anos = [];
        for (let a = d.anoAtual; a >= CONFIG.ANO_INICIAL; a--) anos.push({ valor: a, rotulo: String(a) });
        const nav = ui.el('div', { class: 'nav-ano' },
          ano - 1 >= CONFIG.ANO_INICIAL ? ui.botao('‹ ' + (ano - 1), navegar(ano - 1), { tipo: 'secundario' }) : null,
          ano + 1 <= d.anoAtual ? ui.botao((ano + 1) + ' ›', navegar(ano + 1), { tipo: 'secundario' }) : null);
        listaEl = ui.el('div', null);
        anoEl = ui.ficha(null, [
          ui.el('div', { class: 'ficha-cabeca' }, ui.el('span', { class: 'ano-grande' }, 'ANO ' + ano)),
          ui.campo({ id: 'colegas-ano', rotulo: 'Em que ano eles foram instrutores?', tipo: 'select', opcoes: anos, valor: ano,
            onInput: (v) => { if (Number(v) !== ano) C.ir('#colegas/' + Number(v)); } }),
          nav
        ]);
        colarEl = ui.el('div', null);
        msgs = ui.el('div', null);
        btn = ui.botao('Enviar nomes', enviar, { desabilitado: true });
        const corpo = [
          anoEl, listaEl,
          ui.botao('+ Mais um colega', () => { tirarVazias(); linhas.push(novaLinha()); salvar(); desenharLinhas(linhas.length - 1); atualizarBotao(); }, { tipo: 'secundario' }),
          ui.botao('Colar lista', abrirColar, { tipo: 'secundario' }),
          colarEl
        ];
        ui.montar(raiz, ui.tela({ voltar: () => C.ir('#inicio'), titulo: 'Lembrar de colegas', corpo, acao: [msgs, btn] }));
        desenharLinhas(); atualizarBotao();
      }

      ui.montar(raiz, ui.tela({ voltar: () => C.ir('#inicio'), titulo: 'Lembrar de colegas', corpo: [ui.carregando('Carregando…')] }));
      R.dados().then((dd) => {
        if (!vigente()) return;
        d = dd;
        if (!params.ano || params.ano < CONFIG.ANO_INICIAL || params.ano > d.anoAtual) {
          // Sem ano (ou ano fora do intervalo) na rota: abre no ano atual.
          C.ir('#colegas/' + d.anoAtual);
          return;
        }
        ano = Number(params.ano);
        linhas = carregarLinhas();
        garantirLinhaVazia();
        desenhar();
      });
    }
  };
})();
