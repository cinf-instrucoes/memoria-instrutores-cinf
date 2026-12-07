// CINF: api, armazenamento local, informante e roteador por hash.
// Cada tela é um global window.Tela<Nome> = { render(el, params) }.
(function () {
  const C = window.CINF;

  function storageOuNull() {
    try { return window.localStorage || null; } catch (e) { return null; }
  }

  let promessaDados = null;

  C.api = {
    // Cache em memória com uma única Promise compartilhada; se falhar, a próxima chamada tenta de novo.
    // forcar: ignora o cache em memória (ex.: depois de um POST, quando o servidor já invalidou o dele).
    dados(forcar) {
      if (forcar) promessaDados = null;
      if (!promessaDados) {
        promessaDados = fetch(C.WEBAPP_URL + '?acao=dados')
          .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then((d) => { if (!d || d.ok === false) throw new Error('RESPOSTA_INVALIDA'); return d; })
          .catch((e) => { promessaDados = null; throw e; });
      }
      return promessaDados;
    },
    confirmacao(token) {
      return fetch(C.WEBAPP_URL + '?acao=confirmacao&token=' + encodeURIComponent(token))
        .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    },
    // O mesmo `sub` (com o mesmo idEnvio) é reenviado a cada tentativa; falha final = SEM_CONEXAO.
    async enviar(sub) {
      try {
        const r = await comRetentativa(async () => {
          const resp = await fetch(C.WEBAPP_URL, {
            method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(sub)
          });
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          return resp.json();
        });
        promessaDados = null; // o quadro mudou
        return r;
      } catch (e) {
        throw new Error('SEM_CONEXAO');
      }
    }
  };

  // localStorage com reserva em memória: sem storage (modo privado, navegador do WhatsApp) os dados
  // ainda passam entre telas durante a visita. get lê a memória (última escrita) e depois o storage.
  const base = criarArmazenamento(storageOuNull());
  const memoria = new Map();
  C.local = {
    get(chave) {
      // A memória é a última escrita desta aba: tem prioridade sobre o storage (que pode ter falhado ao gravar).
      if (memoria.has(chave)) return JSON.parse(memoria.get(chave));
      return base.get(chave);
    },
    set(chave, valor) {
      const txt = JSON.stringify(valor);
      if (txt === undefined) return;
      memoria.set(chave, txt);
      base.set(chave, valor);
    },
    remover(chave) { memoria.delete(chave); base.remover(chave); }
  };
  // REGRA DE IDENTIDADE (F4/F5): a pessoa está identificada neste aparelho se e só se informante.chave != null.
  // `modo` NÃO prova identidade. Um envio PARA_OUTRO nunca sobrescreve um registro que já tenha chave;
  // sem registro anterior ele guarda só os contatos de quem preenche (chave nula).
  const CHAVE_INFORMANTE = 'cinf.informante';
  C.informante = () => C.local.get(CHAVE_INFORMANTE);
  C.salvarInformante = (inf) => C.local.set(CHAVE_INFORMANTE, inf);

  const ROTAS = {
    inicio: 'TelaInicio', vitrine: 'TelaVitrine', identificacao: 'TelaIdentificacao', autocadastro: 'TelaAutocadastro',
    colegas: 'TelaColegas', quadro: 'TelaQuadro', confirmar: 'TelaConfirmar', sucesso: 'TelaSucesso', gestor: 'TelaGestor'
  };

  function lerHash() {
    const partes = (location.hash || '').replace(/^#\/?/, '').split('/');
    const rota = partes[0] || 'inicio';
    const resto = partes.slice(1).join('/');
    const params = {};
    if (rota === 'colegas' || rota === 'quadro') {
      const ano = /^\d{4}$/.test(resto) ? Number(resto) : null;
      params.ano = ano;
    }
    if (rota === 'confirmar' || rota === 'gestor') {
      try { params.token = decodeURIComponent(resto); } catch (e) { params.token = resto; }
      if (rota === 'gestor') params.chave = params.token;
    }
    return { rota, params };
  }

  function emConstrucao(raiz) {
    ui.montar(raiz, ui.tela({
      titulo: 'Em construção',
      corpo: [ui.ficha('Esta tela ainda não está pronta', [ui.el('p', null, 'Volte para o início.')])],
      acao: ui.botao('Voltar ao início', () => C.ir('#inicio'))
    }));
  }

  function desenhar() {
    const { rota, params } = lerHash();
    if (!ROTAS[rota]) { C.ir('#inicio'); return; }
    const raiz = document.getElementById('app');
    const tela = window[ROTAS[rota]];
    window.scrollTo(0, 0);
    if (!tela || typeof tela.render !== 'function') { emConstrucao(raiz); return; }
    try {
      tela.render(raiz, params);
    } catch (e) {
      ui.montar(raiz, ui.tela({ titulo: 'Algo deu errado', corpo: [ui.erro('Não foi possível abrir esta tela.')], acao: ui.botao('Voltar ao início', () => C.ir('#inicio')) }));
      if (window.console) console.error(e);
    }
  }

  C.ir = function (hash) {
    const alvo = String(hash).charAt(0) === '#' ? String(hash) : '#' + hash;
    if (location.hash === alvo) desenhar(); else location.hash = alvo;
  };

  C.iniciar = function () {
    window.addEventListener('hashchange', desenhar);
    desenhar();
  };
})();
