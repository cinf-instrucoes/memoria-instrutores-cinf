// Contestação ("Isso está errado / corrigir"): usada pelo quadro e pela confirmação.
// TelaContestar.abrir(passagem, rotulo, aoTerminar) ocupa a tela; aoTerminar(enviou) devolve o controle a quem chamou.
window.TelaContestar = (function () {
  const C = window.CINF;
  const I = window.IdentidadeRapida;
  const MOTIVOS = [
    { valor: 'ANO', rotulo: 'Ano' },
    { valor: 'POSTO', rotulo: 'Posto' },
    { valor: 'FUNCAO', rotulo: 'Função' },
    { valor: 'NOME', rotulo: 'Nome' },
    { valor: 'NAO_FOI_INSTRUTOR', rotulo: 'Não foi instrutor' },
    { valor: 'OUTRO', rotulo: 'Outro' }
  ];

  function limpar(c) { while (c.firstChild) c.removeChild(c.firstChild); }

  function abrir(passagem, rotuloPessoa, aoTerminar) {
    const raiz = document.getElementById('app');
    const fim = (enviou) => { if (typeof aoTerminar === 'function') aoTerminar(!!enviou); };
    const envios = I.criarEnvios();
    let motivo = null;
    const motivosEl = ui.escolhas(MOTIVOS, [], (v) => { motivo = v[0]; limpar(erroMotivo); });
    motivosEl.setAttribute('aria-labelledby', 'contestar-motivo-rotulo');
    let texto = '';
    let enviando = false;
    const msgs = ui.el('div', null);
    const erroMotivo = ui.el('div', null);
    const salvo = I.whatsappSalvo();
    const zap = salvo ? null : I.campoWhatsApp('contestar-zap', '');
    const area = ui.el('textarea', { id: 'contestar-texto', rows: '4', maxlength: '500', autocomplete: 'off', spellcheck: 'false' });
    const contador = ui.el('p', { class: 'campo-nota mono', 'aria-live': 'polite' }, '0/500');
    area.addEventListener('input', () => {
      if (area.value.length > 500) area.value = area.value.slice(0, 500);
      texto = area.value;
      contador.textContent = texto.length + '/500';
    });

    const btn = ui.botao('Enviar', enviar);

    async function enviar() {
      if (enviando) return;
      limpar(erroMotivo);
      if (!motivo) { ui.montar(erroMotivo, ui.erro('Escolha o motivo')); return; }
      if (motivo === 'OUTRO' && !texto.trim()) { ui.montar(erroMotivo, ui.erro('Explique o que está errado')); area.focus(); return; }
      let wa = salvo;
      if (zap) { wa = zap.validar(); if (wa === null) return; }
      enviando = true;
      btn.disabled = true;
      btn.textContent = 'Enviando…';
      ui.montar(msgs, ui.carregando('Enviando… pode levar alguns segundos.'));
      const corpo = { passagemId: passagem.passagemId, motivo, texto: texto.trim().slice(0, 500) };
      const informante = I.informanteCom(wa);
      const sub = montarSubmissao('CONTESTAR', envios.idPara(JSON.stringify([corpo, wa])), informante, corpo);
      let res;
      try {
        res = await C.api.enviar(sub);
      } catch (e) {
        enviando = false; btn.disabled = false; btn.textContent = 'Tentar de novo';
        ui.montar(msgs, ui.erro(I.TEXTO_SEM_CONEXAO));
        return;
      }
      if (!res || res.ok === false) {
        enviando = false; btn.disabled = false; btn.textContent = 'Enviar';
        envios.limpar();
        const linhas = ((res && res.erros) || []).slice();
        ui.montar(msgs, ui.el('div', { class: 'pilha' }, (linhas.length ? linhas : ['Não foi possível enviar. Tente de novo.']).map((l) => ui.erro(l))));
        return;
      }
      if (zap) I.lembrarWhatsApp(wa);
      pronto();
    }

    function pronto() {
      ui.montar(raiz, ui.tela({
        titulo: 'Contestação enviada',
        corpo: [ui.ficha(null, [ui.el('p', { role: 'status' }, 'Obrigado. Vamos conferir.')])],
        acao: ui.botao('Continuar', () => fim(true))
      }));
    }

    const corpoTela = [
      ui.ficha(null, [
        ui.el('p', { class: 'mono' }, rotuloPessoa + (passagem.ano ? ' · ' + passagem.ano : ''))
      ]),
      ui.el('div', { class: 'campo' },
        ui.el('label', { id: 'contestar-motivo-rotulo' }, 'O que está errado?'),
        motivosEl),
      erroMotivo,
      ui.el('div', { class: 'campo area' },
        ui.el('label', { for: 'contestar-texto' }, 'Explique'), area,
        ui.el('p', { class: 'campo-nota' }, 'Diga o que é o correto, se souber.'), contador)
    ];
    if (zap) corpoTela.push(zap.no);
    corpoTela.push(msgs);
    ui.montar(raiz, ui.tela({
      voltar: () => fim(false), titulo: 'Isso está errado', corpo: corpoTela, acao: btn
    }));
  }

  return { abrir };
})();
