// CINF: api, armazenamento local, informante e roteador por hash.
// Cada tela é um global window.Tela<Nome> = { render(el, params) }.
(function () {
  const C = window.CINF;

  function storageOuNull() {
    try { return window.localStorage || null; } catch (e) { return null; }
  }

  let promessaBasico = null;
  let dadosCache = null; // { chave, promessa }: o registro completo, só com a chave do gestor

  function lerJson(r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  C.api = {
    // Público: só turmas e ano atual (o formulário de quem preenche não precisa de mais nada).
    // Cache em memória com uma única Promise compartilhada; se falhar, a próxima chamada tenta de novo.
    basico() {
      if (!promessaBasico) {
        promessaBasico = fetch(C.WEBAPP_URL + '?acao=basico')
          .then(lerJson)
          .then((d) => { if (!d || d.ok === false) throw new Error('RESPOSTA_INVALIDA'); return d; })
          .catch((e) => { promessaBasico = null; throw e; });
      }
      return promessaBasico;
    },
    // Registro completo: só para o painel do gestor e o quadro, com a chave do link. Recusa => Error('ACESSO_RESTRITO').
    // forcar: ignora o cache em memória.
    dados(chave, forcar) {
      if (typeof chave !== 'string' || !chave) return Promise.reject(new Error('ACESSO_RESTRITO'));
      if (forcar || !dadosCache || dadosCache.chave !== chave) {
        const atual = { chave, promessa: null };
        atual.promessa = fetch(C.WEBAPP_URL + '?acao=dados&chave=' + encodeURIComponent(chave))
          .then(lerJson)
          .then((d) => {
            if (d && d.ok === false) throw new Error('ACESSO_RESTRITO');
            if (!d || !d.publico) throw new Error('RESPOSTA_INVALIDA');
            return d;
          })
          .catch((e) => { if (dadosCache === atual) dadosCache = null; throw e; });
        dadosCache = atual;
      }
      return dadosCache.promessa;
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
        dadosCache = null; // o registro mudou
        return r;
      } catch (e) {
        throw new Error('SEM_CONEXAO');
      }
    }
  };

  // Armazenamento com reserva em memória: sem storage (modo privado, navegador do WhatsApp) os dados
  // ainda passam entre telas durante a visita. get lê a memória (última escrita) e depois o storage.
  // Rascunhos, acúmulo de envios, tela de sucesso, retorno e a identidade de quem preenche ficam só NESTA ABA
  // (sessionStorage): sobrevivem ao F5 e à volta do WhatsApp, mas outra aba ou outra pessoa no mesmo aparelho não os
  // vê, e somem ao fechar a aba. Assim cada visita se identifica de novo e nada é enviado em nome de quem veio antes.
  const DA_ABA = /^cinf\.(rascunho\.|colegas\.acumulo\.|sucesso$|retorno$|informante$|whatsapp$)/;
  function sessaoOuNull() {
    try { return window.sessionStorage || null; } catch (e) { return null; }
  }
  const base = criarArmazenamento(storageOuNull());
  const aba = criarArmazenamento(sessaoOuNull());
  const loja = (chave) => (DA_ABA.test(chave) ? aba : base);
  // Versões anteriores guardavam rascunhos no localStorage (compartilhado entre abas): apaga o que sobrou.
  try {
    const ls = storageOuNull();
    if (ls) Object.keys(ls).filter((k) => DA_ABA.test(k)).forEach((k) => ls.removeItem(k));
  } catch (e) { /* storage indisponível */ }
  const memoria = new Map();
  C.local = {
    get(chave) {
      // A memória é a última escrita desta aba: tem prioridade sobre o storage (que pode ter falhado ao gravar).
      if (memoria.has(chave)) return JSON.parse(memoria.get(chave));
      return loja(chave).get(chave);
    },
    set(chave, valor) {
      const txt = JSON.stringify(valor);
      if (txt === undefined) return;
      memoria.set(chave, txt);
      loja(chave).set(chave, valor);
    },
    remover(chave) { memoria.delete(chave); loja(chave).remover(chave); }
  };
  // REGRA DE IDENTIDADE (F4/F5): a pessoa está identificada nesta aba se e só se informante.chave != null.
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
    const decodificar = (t) => { try { return decodeURIComponent(t); } catch (e) { return t; } };
    if (rota === 'colegas') params.ano = /^\d{4}$/.test(resto) ? Number(resto) : null;
    if (rota === 'confirmar') params.token = decodificar(resto);
    if (rota === 'gestor') params.chave = decodificar(partes[1] || '');
    if (rota === 'quadro') {
      // #quadro/<chave> ou #quadro/<chave>/<ano>
      // Link antigo #quadro/<ano> (sem chave): tratado como sem chave.
      params.chave = /^\d{4}$/.test(partes[1] || '') ? '' : decodificar(partes[1] || '');
      params.ano = /^\d{4}$/.test(partes[2] || '') ? Number(partes[2]) : null;
    }
    return { rota, params };
  }

  // Tela neutra para link de gestor recusado: nenhum dado, só a volta ao início.
  C.acessoRestrito = function (raiz) {
    ui.montar(raiz, ui.tela({
      titulo: 'Acesso restrito',
      corpo: [],
      acao: ui.botao('Voltar ao início', () => C.ir('#inicio'))
    }));
  };

  function emConstrucao(raiz) {
    ui.montar(raiz, ui.tela({
      titulo: 'Em construção',
      corpo: [ui.ficha('Esta tela ainda não está pronta', [ui.el('p', null, 'Volte para o início.')])],
      acao: ui.botao('Voltar ao início', () => C.ir('#inicio'))
    }));
  }

  function desenhar() {
    const { rota, params } = lerHash();
    // Rota desconhecida, ou painel/quadro sem chave: volta ao início sem desenhar nada.
    if (!ROTAS[rota] || ((rota === 'gestor' || rota === 'quadro') && !params.chave)) { C.ir('#inicio'); return; }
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
