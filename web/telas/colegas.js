// Lembrar colegas (#colegas/<ano>): linhas rápidas, "continuaram?", colar lista e envio em lote por ano.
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
    const avisar = anterior.avisar.concat(novo.avisar).filter((a) => { if (vistos.has(a.token)) return false; vistos.add(a.token); return true; });
    // Nomes reenviados depois de um erro contam uma vez só em `enviados`.
    return { gravados: anterior.gravados + novo.gravados, enviados: anterior.gravados + novo.enviados, aConfirmar: avisar.length, avisar };
  }

  function montarInformante() {
    return informanteDoAparelho(C.informante(), C.local.get('cinf.identidades'));
  }

  // Troca os filhos de um contêiner por zero ou mais nós (contêiner vazio some via CSS :empty).
  function pintar(c, filhos) {
    while (c.firstChild) c.removeChild(c.firstChild);
    [].concat(filhos).forEach((f) => { if (f) c.appendChild(f); });
  }

  window.TelaColegas = {
    render(raiz, params) {
      const inf = C.informante();
      if (!inf || typeof inf !== 'object' || !inf.whatsapp) {
        // Sem identificação neste aparelho: identifica primeiro e volta (o autocadastro usa cinf.retorno ao concluir).
        C.local.set('cinf.retorno', { hash: params.ano ? '#colegas/' + params.ano : '#colegas', ate: Date.now() + 3600000 });
        C.ir('#identificacao');
        return;
      }
      C.local.remover('cinf.retorno');

      const R = window.RegistroRascunho;
      const ancora = location.hash;
      let d = null;
      let ano = null;
      let linhas = [];
      let quadro = null;
      let postoPadrao = 'Cap';
      let enviando = false;
      let falhaRede = false;
      const abertos = { funcao: new WeakSet(), turma: new WeakSet() };
      let listaEl = null;
      let continuaramEl = null;
      let colarEl = null;
      let msgs = null;
      let btn = null;
      let entradas = [];
      let paineis = []; // repinta as sugestões de cada linha quando os vínculos mudam
      let finalizando = false;

      const vigente = () => location.hash === ancora;
      const militar = (chave) => (d.publico ? d.publico.militares.find((m) => m.chave === chave) : null);
      const novaLinha = (extra) => Object.assign({ nomeGuerra: '', posto: postoPadrao, funcao: 'INSTRUTOR', turma: null, chave: null }, extra);
      const vazia = (l) => !String(l.nomeGuerra).trim() && l.estado !== 'GRAVADA';

      function carregarLinhas() {
        const v = C.local.get(chaveRascunho(ano));
        if (!Array.isArray(v)) return [];
        return v.filter((x) => x && typeof x === 'object').map((x) => {
          const l = novaLinha({
            nomeGuerra: typeof x.nomeGuerra === 'string' ? x.nomeGuerra : '',
            posto: POSTOS.includes(x.posto) ? x.posto : postoPadrao,
            funcao: FUNCOES[x.funcao] ? x.funcao : 'INSTRUTOR',
            turma: Number.isInteger(x.turma) ? x.turma : null,
            chave: x.chave !== null && x.chave !== undefined && x.chave !== '' ? x.chave : null
          });
          if (typeof x.funcaoOutra === 'string') l.funcaoOutra = x.funcaoOutra;
          if (x.estado === 'GRAVADA' || x.estado === 'ERRO') l.estado = x.estado;
          if (typeof x.erro === 'string') l.erro = x.erro;
          return l;
        });
      }
      function salvar() {
        if (linhas.every(vazia)) C.local.remover(chaveRascunho(ano)); else C.local.set(chaveRascunho(ano), linhas);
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
        const numero = ui.el('span', { class: 'mono registro-barra' }, 'Nº ' + String(i + 1).padStart(2, '0'));
        if (l.estado === 'GRAVADA') {
          return { no: ui.el('section', { class: 'ficha linha-colega linha-gravada' },
            ui.el('div', { class: 'linha-cabeca' }, numero, ui.el('span', { class: 'ok-linha' }, '✓ GRAVADO')),
            ui.el('p', { class: 'mono' }, rotulo([l.posto], normalizarNomeGuerra(l.nomeGuerra), l.turma))) };
        }
        const sug = ui.el('div', { class: 'sugestoes' });
        const vinculo = ui.el('div', null);
        const extras = ui.el('div', { class: 'pilha' });
        const nome = ui.campo({
          id: 'colega-nome-' + i, rotulo: 'Nome de guerra', tipo: 'text', valor: l.nomeGuerra, erro: l.estado === 'ERRO' ? (l.erro || 'Não foi possível gravar') : null,
          onInput: (v) => {
            l.nomeGuerra = v;
            if (l.chave) { l.chave = null; l.turma = null; pintarVinculo(); pintarExtras(); }
            delete l.estado; delete l.erro;
            mudou();
            repintar();
          },
          onEnter: () => {
            if (i + 1 < linhas.length) { const p = entradas[i + 1]; if (p) p.focus(); return; }
            if (!vazia(l)) { garantirLinhaVazia(); salvar(); desenharLinhas(linhas.length - 1); atualizarBotao(); }
          }
        });
        nome.entrada.setAttribute('maxlength', '200');
        nome.entrada.setAttribute('aria-label', 'Nome de guerra, linha ' + (i + 1));

        function pintarSugestoes() {
          const v = String(l.nomeGuerra).trim();
          const achados = !l.chave && d.publico && v.length >= 2 ? sugerirParaAno(v, ano, d.publico).filter((s) => !chaveJaUsada(linhas, s.chave, l)) : [];
          pintar(sug, achados.map((s) => ui.botao(s.rotulo + ' · ' + s.anos.join(', '), () => {
            const m = militar(s.chave);
            l.chave = s.chave;
            if (m) { l.nomeGuerra = m.nomeGuerra; l.turma = m.turma; }
            delete l.estado; delete l.erro;
            nome.entrada.value = l.nomeGuerra;
            mudou(); pintarVinculo(); pintarExtras(); repintar();
            nome.entrada.focus();
          }, { tipo: 'sugestao' })));
        }
        function pintarVinculo() {
          pintar(vinculo, l.chave ? ui.el('p', { class: 'campo-nota' }, '▸ Já está no registro (T ' + (l.turma === null ? '?' : l.turma) + ').') : null);
        }
        function pintarExtras() {
          const f = [];
          const funcaoAberta = abertos.funcao.has(l) || l.funcao !== 'INSTRUTOR';
          f.push(ui.el('div', { class: 'resumo-linha' }, ui.el('span', null, 'Função: ', ui.el('strong', null, FUNCOES[l.funcao] || l.funcao)),
            funcaoAberta ? null : miniBotao('mudar ›', () => { abertos.funcao.add(l); pintarExtras(); })));
          if (funcaoAberta) {
            f.push(ui.escolhas(Object.keys(FUNCOES).map((k) => ({ valor: k, rotulo: FUNCOES[k] })), [l.funcao], (v) => { l.funcao = v[0]; mudou(); pintarExtras(); }));
            if (l.funcao === 'OUTRA') {
              f.push(ui.campo({ id: 'colega-outra-' + i, rotulo: 'Qual função?', tipo: 'text', valor: l.funcaoOutra || '', onInput: (v) => { l.funcaoOutra = v.slice(0, 200); mudou(); } }));
            }
          }
          const turmaAberta = !l.chave && abertos.turma.has(l);
          f.push(ui.el('div', { class: 'resumo-linha' }, ui.el('span', null, 'Turma: ', ui.el('strong', null, l.turma === null ? 'Não sei' : String(l.turma))),
            l.chave || turmaAberta ? null : miniBotao(l.turma === null ? 'informar ›' : 'mudar ›', () => { abertos.turma.add(l); pintarExtras(); })));
          if (turmaAberta) {
            f.push(ui.campo({
              id: 'colega-turma-' + i, rotulo: 'Ano em que foi declarado Aspirante', tipo: 'select', opcoes: opcoesTurma(), valor: l.turma === null ? '' : l.turma,
              onInput: (v) => { l.turma = v === '' ? null : Number(v); mudou(); pintarExtras(); }
            }));
          }
          ui.montar(extras, ui.el('div', { class: 'pilha' }, f));
        }

        const posto = ui.el('div', { class: 'campo posto-grade' }, ui.el('span', { class: 'rotulo-mini' }, 'Posto'),
          ui.escolhas(POSTOS.map((p) => ({ valor: p, rotulo: p })), [l.posto], (v) => { l.posto = v[0]; mudou(); }));
        paineis.push(pintarSugestoes); pintarSugestoes(); pintarVinculo(); pintarExtras();
        const no = ui.el('section', { class: 'ficha linha-colega' + (l.estado === 'ERRO' ? ' linha-erro' : '') },
          ui.el('div', { class: 'linha-cabeca' }, numero, miniBotao('Remover', () => {
            linhas.splice(i, 1); garantirLinhaVazia(); salvar();
            // Se só sobraram linhas já gravadas (ex.: removeu a única com erro), conclui em vez de travar.
            if (itensDasLinhas(linhas, ano).itens.length === 0 && linhas.some((x) => x.estado === 'GRAVADA')) { finalizar(); return; }
            desenharLinhas(); pintarContinuaram(); atualizarBotao();
          })),
          nome, sug, vinculo, posto, extras);
        return { no, entrada: nome.entrada };
      }
      function miniBotao(texto, fn) {
        const b = ui.botao(texto, fn, { tipo: 'secundario' });
        b.classList.add('botao-mini');
        return b;
      }

      function repintar() { paineis.forEach((f) => f()); pintarContinuaram(); }

      function desenharLinhas(foco) {
        paineis = [];
        const itens = linhas.map((l, i) => linhaEl(l, i));
        entradas = itens.map((x) => x.entrada || null);
        ui.montar(listaEl, ui.el('div', { class: 'pilha' }, itens.map((x) => x.no)));
        if (foco !== undefined && entradas[foco]) entradas[foco].focus();
      }

      // ---------- "continuaram?" ----------
      function pintarContinuaram() {
        // Quem já está gravado neste ano some da lista (a linha gravada é a prova).
        const lista = d.publico ? continuaram(ano, d.publico).filter((x) => !linhas.some((l) => l.chave === x.chave && l.estado === 'GRAVADA')) : [];
        if (!lista.length) { pintar(continuaramEl, null); return; }
        const marcadas = lista.filter((x) => linhas.some((l) => l.chave === x.chave && l.estado !== 'GRAVADA')).map((x) => x.chave);
        pintar(continuaramEl, ui.ficha('Estes estavam em ' + (ano - 1) + '. Continuaram em ' + ano + '?', [
          ui.escolhas(lista.map((x) => ({ valor: x.chave, rotulo: x.rotulo })), marcadas, (sel) => {
            tirarVazias();
            lista.forEach((x) => {
              const tem = linhas.findIndex((l) => l.chave === x.chave && l.estado !== 'GRAVADA');
              if (sel.includes(x.chave) && tem < 0 && !chaveJaUsada(linhas, x.chave, null)) {
                const m = militar(x.chave);
                linhas.push(novaLinha({ chave: x.chave, nomeGuerra: m ? m.nomeGuerra : '', turma: m ? m.turma : null, posto: x.postos[x.postos.length - 1] || postoPadrao }));
              } else if (!sel.includes(x.chave) && tem >= 0) {
                linhas.splice(tem, 1);
              }
            });
            garantirLinhaVazia(); salvar(); desenharLinhas(); atualizarBotao();
          }, { multi: true })
        ]));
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
            achados.forEach((a) => linhas.push(novaLinha({ nomeGuerra: a.nomeGuerra.slice(0, 200), posto: a.posto || postoPadrao })));
            garantirLinhaVazia(); salvar();
            pintar(colarEl, null);
            desenharLinhas(); pintarContinuaram(); atualizarBotao();
          }, { tipo: 'secundario' })
        ]));
        area.focus();
      }

      // ---------- envio ----------
      function paraEnvio() {
        return linhas.map((l) => ({
          nomeGuerra: normalizarNomeGuerra(l.nomeGuerra), posto: l.posto, funcao: l.funcao,
          funcaoOutra: l.funcao === 'OUTRA' ? String(l.funcaoOutra || '').trim() : undefined,
          turma: l.turma === null ? null : Number(l.turma), chave: l.chave || undefined, estado: l.estado
        }));
      }
      function travar(sim) {
        [listaEl, continuaramEl, colarEl].forEach((e) => { if (sim) e.setAttribute('inert', ''); else e.removeAttribute('inert'); });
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
            desenharLinhas(); pintarContinuaram();
            return;
          }
          if (envioJaRecebido(res, lote.itens.length)) {
            // Resposta perdida num envio anterior: o servidor já tinha gravado este lote.
            reenvio = true;
            const ok = { ok: true, itens: lote.itens.map(() => ({ ok: true })) };
            linhas = aplicarResultado(linhas, lote.indices, ok);
          } else {
            linhas = aplicarResultado(linhas, lote.indices, res);
            C.local.set(chaveAcumulo(ano), somar(C.local.get(chaveAcumulo(ano)), estadoSucesso(res, lote.itens.length)));
          }
          salvar();
        }
        const faltam = itensDasLinhas(linhas, ano).itens.length;
        if (faltam === 0 && !reenvio) { finalizar(); return; }
        if (!vigente()) return;
        livre();
        desenharLinhas();
        pintarContinuaram();
        const n = linhas.filter((l) => l.estado === 'GRAVADA').length;
        const avisoReenvio = reenvio ? ui.aviso('Este envio já tinha sido recebido; confira no quadro se tudo apareceu.') : null;
        if (faltam === 0) { ui.montar(msgs, ui.el('div', { class: 'pilha' }, [avisoReenvio])); return; }
        ui.montar(msgs, ui.el('div', { class: 'pilha' }, [avisoReenvio, ui.erro((n ? n + (n === 1 ? ' nome gravado. ' : ' nomes gravados. ') : '') + faltam + (faltam === 1 ? ' linha precisa' : ' linhas precisam') + ' de correção — veja as marcadas.')]));
        const primeira = listaEl.querySelector('[aria-invalid="true"]');
        if (primeira) primeira.focus();
      }

      // ---------- tela ----------
      function desenhar() {
        const navegar = (a) => () => C.ir('#colegas/' + a);
        const nav = ui.el('div', { class: 'nav-ano' },
          ano - 1 >= CONFIG.ANO_INICIAL ? ui.botao('‹ ' + (ano - 1), navegar(ano - 1), { tipo: 'secundario' }) : null,
          ano + 1 <= d.anoAtual ? ui.botao((ano + 1) + ' ›', navegar(ano + 1), { tipo: 'secundario' }) : null);
        listaEl = ui.el('div', null);
        continuaramEl = ui.el('div', null);
        colarEl = ui.el('div', null);
        msgs = ui.el('div', null);
        btn = ui.botao('Enviar nomes', enviar, { desabilitado: true });
        const corpo = [
          ui.ficha(null, [
            ui.el('div', { class: 'ficha-cabeca' }, ui.el('span', { class: 'ano-grande' }, 'ANO ' + ano)),
            quadro ? ui.el('p', null, resumoAno(quadro, ano)) : ui.aviso('Sem conexão com o registro: você ainda pode digitar os nomes e enviar.'),
            nav
          ]),
          continuaramEl, listaEl,
          ui.botao('+ Mais uma linha', () => { tirarVazias(); linhas.push(novaLinha()); salvar(); desenharLinhas(linhas.length - 1); atualizarBotao(); }, { tipo: 'secundario' }),
          ui.botao('Colar lista', abrirColar, { tipo: 'secundario' }),
          colarEl
        ];
        ui.montar(raiz, ui.tela({ voltar: () => C.ir('#inicio'), titulo: 'Lembrar de colegas', corpo, acao: [msgs, btn] }));
        desenharLinhas(); pintarContinuaram(); atualizarBotao();
      }

      ui.montar(raiz, ui.tela({ voltar: () => C.ir('#inicio'), titulo: 'Lembrar de colegas', corpo: [ui.carregando('Carregando o registro…')] }));
      R.dados().then((dd) => {
        if (!vigente()) return;
        d = dd;
        if (!params.ano || params.ano < CONFIG.ANO_INICIAL || params.ano > d.anoAtual) {
          // Sem ano na rota: abre no primeiro ano com lacuna (ou no atual, se não houver quadro).
          C.ir('#colegas/' + (d.publico ? anoDeAbertura(montarQuadro(d.publico, CONFIG.ANO_INICIAL, d.anoAtual)) : d.anoAtual));
          return;
        }
        ano = Number(params.ano);
        quadro = d.publico ? montarQuadro(d.publico, CONFIG.ANO_INICIAL, d.anoAtual) : null;
        postoPadrao = d.publico ? postoMaisComum(ano, d.publico) : 'Cap';
        linhas = carregarLinhas();
        garantirLinhaVazia();
        desenhar();
      });
    }
  };
})();
