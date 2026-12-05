// Confirmação por link (#confirmar/<token>): "Você é o ...?" → Sim (confere cada ano) ou Não (corrobora anos elegíveis).
window.TelaConfirmar = {
  render(raiz, params) {
    const C = window.CINF;
    const I = window.IdentidadeRapida;
    const ancora = location.hash;
    const vigente = () => location.hash === ancora;
    const token = typeof params.token === 'string' ? params.token.trim() : '';
    const irInicio = () => C.ir('#inicio');

    function limpar(c) { while (c.firstChild) c.removeChild(c.firstChild); }
    const descricao = (p) => p.postos.join('/') + ' · ' + p.funcoes.map((f) => FUNCOES[f] || f).join(', ');

    function invalido() {
      ui.montar(raiz, ui.tela({
        titulo: 'Confirmação',
        corpo: [ui.ficha('Link de confirmação inválido', [ui.el('p', null, 'Este link não existe ou foi digitado errado. Peça a quem enviou que mande de novo.')])],
        acao: ui.botao('Ir para o início', irInicio)
      }));
    }

    function carregar() {
      if (!token || token.length > 200) { invalido(); return; }
      ui.montar(raiz, ui.tela({ titulo: 'Confirmação', corpo: [ui.carregando('Carregando…')] }));
      C.api.confirmacao(token).then((res) => {
        if (!vigente()) return;
        if (!res || res.ok === false || !res.militar || !Array.isArray(res.passagens)) { invalido(); return; }
        iniciar(res);
      }).catch(() => {
        if (!vigente()) return;
        ui.montar(raiz, ui.tela({
          titulo: 'Confirmação', corpo: [ui.erro('Sem conexão com o registro. Tente de novo em instantes.')],
          acao: ui.botao('Tentar de novo', carregar)
        }));
      });
    }

    function iniciar(res) {
      const m = res.militar;
      const passagens = res.passagens.slice().sort((a, b) => a.ano - b.ano);
      const ultima = passagens[passagens.length - 1];
      const rotM = rotulo(ultima ? ultima.postos : [], m.nomeGuerra, m.turma);

      function pergunta() {
        ui.montar(raiz, ui.tela({
          titulo: 'VOCÊ É O ' + rotM + '?',
          corpo: [ui.ficha('Anos registrados', passagens.length
            ? passagens.map((p) => ui.linha(String(p.ano), descricao(p), false))
            : [ui.el('p', null, 'Nenhum ano registrado.')])],
          acao: [ui.botao('Sim, sou eu', passoSim), ui.botao('Não, não sou', passoNao, { tipo: 'secundario' })]
        }));
      }

      // ---------- Sim ----------
      function passoSim() {
        const envios = I.criarEnvios();
        const esc = {};   // passagemId -> 'CERTO' | 'NAO_FUI' | 'CORRIGIR'
        const cor = {};   // passagemId -> { postos, funcoes }
        let enviando = false;
        // Aparelho registrado como outra pessoa: não pré-preenche o WhatsApp dela.
        const inf = C.informante();
        const outro = !!(inf && typeof inf === 'object' && inf.chave && inf.chave !== m.chave);
        const zap = I.campoWhatsApp('confirmar-zap', outro ? '' : I.whatsappSalvo());
        const msgs = ui.el('div', null);
        const btn = ui.botao('Confirmar', enviar);

        const cartoes = passagens.map((p) => {
          const extra = ui.el('div', { class: 'pilha' });
          cor[p.id] = { postos: p.postos.slice(), funcoes: p.funcoes.slice() };
          function pintarExtra() {
            limpar(extra);
            if (esc[p.id] !== 'CORRIGIR') return;
            const funcoes = Object.keys(FUNCOES).filter((k) => k !== 'OUTRA' || p.funcoes.indexOf('OUTRA') >= 0);
            extra.appendChild(ui.el('div', { class: 'campo posto-grade' }, ui.el('p', { class: 'rotulo-mini' }, 'Posto neste ano'),
              ui.escolhas(POSTOS.map((x) => ({ valor: x, rotulo: x })), cor[p.id].postos, (v) => { cor[p.id].postos = v; }, { multi: true })));
            extra.appendChild(ui.el('div', { class: 'campo' }, ui.el('p', { class: 'rotulo-mini' }, 'Função neste ano'),
              ui.escolhas(funcoes.map((k) => ({ valor: k, rotulo: FUNCOES[k] })), cor[p.id].funcoes, (v) => { cor[p.id].funcoes = v; }, { multi: true })));
          }
          return ui.ficha(null, [
            ui.el('p', { class: 'ano-grande' }, String(p.ano)),
            ui.el('p', { class: 'mono' }, descricao(p)),
            ui.escolhas([
              { valor: 'CERTO', rotulo: 'Está certo' },
              { valor: 'CORRIGIR', rotulo: 'Corrigir' },
              { valor: 'NAO_FUI', rotulo: 'Não fui instrutor neste ano' }
            ], [], (v) => { esc[p.id] = v[0]; pintarExtra(); }),
            extra
          ]);
        });

        function aviso(no) { limpar(msgs); if (no) msgs.appendChild(no); }

        async function enviar() {
          if (enviando) return;
          const wa = zap.validar();
          if (wa === null) return;
          const faltam = passagens.filter((p) => !esc[p.id]);
          if (faltam.length) { aviso(ui.erro('Escolha uma opção para cada ano (faltam ' + faltam.length + ').')); return; }
          const ruins = passagens.filter((p) => esc[p.id] === 'CORRIGIR' && (cor[p.id].postos.length < 1 || cor[p.id].postos.length > 2 || cor[p.id].funcoes.length < 1));
          if (ruins.length) { aviso(ui.erro('Em ' + ruins.map((p) => p.ano).join(', ') + ': escolha o posto (1 ou 2) e a função.')); return; }
          const escolhas = {};
          passagens.forEach((p) => {
            escolhas[p.id] = esc[p.id] === 'CORRIGIR' ? { postos: cor[p.id].postos.slice(), funcoes: cor[p.id].funcoes.slice() } : esc[p.id];
          });
          enviando = true; btn.disabled = true; btn.textContent = 'Enviando…';
          aviso(ui.carregando('Enviando… pode levar alguns segundos.'));
          const corpo = { token, souEu: true, decisoes: decisoesConfirmacao(escolhas) };
          const informante = informanteDoAparelho({ nomeGuerra: m.nomeGuerra, turma: m.turma, whatsapp: wa, chave: m.chave }, C.local.get('cinf.identidades'));
          const sub = montarSubmissao('CONFIRMAR', envios.idPara(JSON.stringify([corpo, wa])), informante, corpo);
          let r;
          try {
            r = await C.api.enviar(sub);
          } catch (e) {
            enviando = false; btn.disabled = false; btn.textContent = 'Tentar de novo';
            aviso(ui.erro(I.TEXTO_SEM_CONEXAO));
            return;
          }
          enviando = false;
          if (!r || r.ok === false) {
            btn.disabled = false; btn.textContent = 'Confirmar'; envios.limpar();
            aviso(ui.erro(((r && r.erros) || []).join(' ') || 'Não foi possível enviar. Tente de novo.'));
            return;
          }
          guardarIdentidade(r.informanteChave || m.chave, wa);
          ui.montar(raiz, ui.tela({
            titulo: 'Obrigado',
            corpo: [ui.ficha(null, [ui.el('p', { role: 'status' }, 'Confirmação enviada. Obrigado por ajudar a completar a história do Curso.')])],
            acao: ui.botao('Ver o quadro', () => C.ir('#quadro'))
          }));
        }

        ui.montar(raiz, ui.tela({
          voltar: pergunta, titulo: 'Confira seus anos',
          corpo: [ui.ficha(null, [ui.el('p', null, 'Seu WhatsApp confirma que é você.'),
            outro ? ui.el('p', { class: 'campo-nota' }, 'Este aparelho está registrado como ' + (inf.nomeGuerra || 'outra pessoa') + '.') : null, zap.no])].concat(cartoes, [msgs]),
          acao: btn
        }));
      }

      // Guarda a identidade; nunca sobrescreve um registro que já tenha chave.
      function guardarIdentidade(chave, wa) {
        const anterior = C.informante();
        if (!anterior || !anterior.chave) C.salvarInformante({ modo: 'PROPRIO', nomeGuerra: m.nomeGuerra, turma: m.turma, whatsapp: wa, chave });
        const ids = (C.local.get('cinf.identidades') || []).filter((x) => typeof x === 'string');
        if (chave && ids.indexOf(chave) < 0) C.local.set('cinf.identidades', ids.concat([chave]));
      }

      // ---------- Não ----------
      function passoNao() {
        ui.montar(raiz, ui.tela({ voltar: pergunta, titulo: 'Quem serviu com ele?', corpo: [ui.carregando('Carregando o registro…')] }));
        C.api.dados().then((dd) => {
          if (!vigente()) return;
          desenharNao(dd);
        }).catch(() => {
          if (!vigente()) return;
          ui.montar(raiz, ui.tela({ voltar: pergunta, titulo: 'Quem serviu com ele?', corpo: [ui.erro('Sem conexão com o registro. Tente de novo em instantes.')], acao: ui.botao('Tentar de novo', passoNao) }));
        });
      }

      function desenharNao(dd) {
        if (!I.identificado()) {
          ui.montar(raiz, ui.tela({
            voltar: pergunta, titulo: 'Quem serviu com ele?',
            corpo: [ui.ficha(null, [ui.el('p', null, 'Para dizer que serviu com ele, registre primeiro os seus anos.')])],
            acao: ui.botao('Registrar meus anos', () => C.ir('#identificacao'))
          }));
          return;
        }
        const inf = I.aparelho();
        const elegiveis = passagens.filter((p) => p.chave !== inf.chave && podeCorroborar(inf.chave, p.ano, dd.publico.passagens));
        const corpo = [];
        if (!elegiveis.length) corpo.push(ui.ficha(null, [ui.el('p', null, 'Você não serviu em anos próximos aos registrados, então não dá para confirmar por aqui.')]));
        elegiveis.forEach((p) => corpo.push(cartaoNao(p)));
        ui.montar(raiz, ui.tela({ voltar: pergunta, titulo: 'Quem serviu com ele?', corpo, acao: ui.botao('Ver o quadro', () => C.ir('#quadro'), { tipo: 'secundario' }) }));
      }

      function cartaoNao(p) {
        const envios = I.criarEnvios();
        let enviando = false;
        const rotuloBtn = 'Eu servi com ele em ' + p.ano;
        const msg = ui.el('div', null);
        function aviso(no) { limpar(msg); msg.appendChild(no); }
        const btn = ui.botao(rotuloBtn, async () => {
          if (enviando) return;
          enviando = true; btn.disabled = true; btn.textContent = 'Enviando…';
          const corpo = { token, souEu: false, decisoes: decisoesConfirmacao({ [p.id]: 'CERTO' }) };
          const sub = montarSubmissao('CONFIRMAR', envios.idPara(p.id), I.aparelho(), corpo);
          let r;
          try {
            r = await C.api.enviar(sub);
          } catch (e) {
            enviando = false; btn.disabled = false; btn.textContent = 'Tentar de novo';
            aviso(ui.erro(I.TEXTO_SEM_CONEXAO));
            return;
          }
          enviando = false;
          if (!r || r.ok === false) {
            btn.disabled = false; btn.textContent = rotuloBtn; envios.limpar();
            aviso(ui.erro(((r && r.erros) || []).join(' ') || 'Não foi possível enviar. Tente de novo.'));
            return;
          }
          const avisos = (r.avisos || []).filter((x) => typeof x === 'string');
          btn.textContent = avisos.length ? rotuloBtn : 'Obrigado ✓';
          btn.disabled = !avisos.length;
          aviso(avisos.length ? ui.aviso(avisos.join(' ')) : ui.el('p', { class: 'ok-linha', role: 'status' }, 'Obrigado. Seu apoio foi registrado.'));
        });
        return ui.ficha(null, [
          ui.el('p', { class: 'ano-grande' }, String(p.ano)),
          ui.el('p', { class: 'mono' }, descricao(p)),
          btn, msg,
          ui.botao('Isso está errado / corrigir', () => {
            TelaContestar.abrir({ passagemId: p.id, ano: p.ano }, rotM, () => { if (vigente()) passoNao(); });
          }, { tipo: 'secundario' })
        ]);
      }

      pergunta();
    }

    carregar();
  }
};
