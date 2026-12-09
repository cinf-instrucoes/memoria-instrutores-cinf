'use strict';
// Lógica de tela pura (sem DOM). Só roda no navegador e em Node; não vai para o Apps Script.
if (typeof require === 'function' && typeof module !== 'undefined') { Object.assign(globalThis, require('./core.js'), require('./periodo.js'), require('./quadro.js')); }

// Período com inteiros dentro dos limites: protege os laços de ano contra valores absurdos.
function periodoLimitado(p, anoAtual) {
  return Number.isInteger(p.chegada) && Number.isInteger(p.saida) &&
    p.chegada >= CONFIG.ANO_INICIAL && p.saida <= anoAtual && p.chegada <= p.saida;
}

// `turma` (opcional): a pessoa só serve pelo menos ANOS_MIN_APOS_TURMA anos depois de sair da AMAN.
function validarPeriodos(periodos, anoAtual, turma) {
  const erros = [];
  const avisos = [];
  const vistos = new Set();
  const repetidos = new Set();
  periodos.forEach((p) => {
    const r = validarPeriodo(Object.assign({ funcao: 'INSTRUTOR' }, p), anoAtual);
    r.erros.forEach((e) => { if (erros.indexOf(e) < 0) erros.push(e); });
    r.avisos.forEach((a) => { if (avisos.indexOf(a) < 0) avisos.push(a); });
    if (Number.isInteger(turma) && Number.isInteger(p.chegada) && p.chegada < turma + CONFIG.ANOS_MIN_APOS_TURMA) {
      const msg = 'Com a turma de ' + turma + ', o primeiro ano como instrutor só pode ser ' + (turma + CONFIG.ANOS_MIN_APOS_TURMA) + ' ou depois.';
      if (erros.indexOf(msg) < 0) erros.push(msg);
    }
    if (!periodoLimitado(p, anoAtual)) return;
    for (let a = p.chegada; a <= p.saida; a++) {
      if (vistos.has(a)) repetidos.add(a); else vistos.add(a);
    }
  });
  if (repetidos.size > 0) {
    erros.push('Os períodos se sobrepõem em ' + Array.from(repetidos).sort((a, b) => a - b).join(', '));
  }
  return { erros, avisos };
}

function funcoesDoPeriodo(anos, geral) {
  const out = {};
  if (!geral || !geral.funcao || geral.funcao === 'INSTRUTOR') return out;
  anos.forEach((a) => {
    const o = { funcoes: [geral.funcao] };
    if (geral.funcao === 'OUTRA') o.funcaoOutra = String(geral.funcaoOutra || '').trim();
    out[a] = o;
  });
  return out;
}

function itensDoAutocadastro(periodos, funcoesPorAno, eu, anoAtual) {
  const limite = anoAtual === undefined ? new Date().getFullYear() : anoAtual;
  const porAno = new Map();
  periodos.forEach((p) => {
    if (!periodoLimitado(p, limite)) return;
    periodoParaAnos(Object.assign({ funcao: 'INSTRUTOR' }, p)).forEach((a) => { porAno.set(a.ano, a); });
  });
  return Array.from(porAno.keys()).sort((a, b) => a - b).map((ano) => {
    const base = porAno.get(ano);
    const sub = (funcoesPorAno || {})[ano];
    const item = { nomeGuerra: eu.nomeGuerra, turma: eu.turma, ano, postos: base.postos.slice(), funcoes: ['INSTRUTOR'] };
    if (eu.chave) item.chave = eu.chave;
    if (sub) {
      item.funcoes = sub.funcoes.slice();
      if (sub.funcaoOutra !== undefined && sub.funcaoOutra !== null) item.funcaoOutra = sub.funcaoOutra;
    }
    return item;
  });
}

function montarSubmissao(tipo, idEnvio, informante, corpo) {
  return Object.assign({ tipo, idEnvio, informante }, corpo);
}

function itensDasLinhas(linhas, ano) {
  const itens = [];
  const indices = [];
  linhas.forEach((l, i) => {
    const nome = String(l.nomeGuerra == null ? '' : l.nomeGuerra).trim();
    if (nome === '' || l.estado === 'GRAVADA') return;
    const item = { nomeGuerra: nome, turma: l.turma === undefined ? null : l.turma, ano, postos: [l.posto], funcoes: [l.funcao] };
    if (l.funcaoOutra !== undefined && l.funcaoOutra !== null) item.funcaoOutra = l.funcaoOutra;
    if (l.chave) item.chave = l.chave;
    itens.push(item);
    indices.push(i);
  });
  return { itens, indices };
}

// Confere a lista de colegas antes de enviar (sem rede). Devolve:
//  - descartar: índices de linhas idênticas a uma anterior (contadas uma vez só);
//  - erros: { índice: mensagem } de nomes inválidos e de nomes repetidos com dados diferentes.
function conferirLista(linhas) {
  const descartar = [];
  const erros = {};
  const grupos = new Map();
  const igual = (a, b) => a.posto === b.posto && a.funcao === b.funcao &&
    String(a.funcaoOutra || '').trim().toLowerCase() === String(b.funcaoOutra || '').trim().toLowerCase() &&
    (a.turma == null ? null : Number(a.turma)) === (b.turma == null ? null : Number(b.turma));
  const duasPessoas = (a, b) => a.turma != null && b.turma != null && Number(a.turma) !== Number(b.turma);
  linhas.forEach((l, i) => {
    const nome = String(l.nomeGuerra == null ? '' : l.nomeGuerra).trim();
    if (nome === '' || l.estado === 'GRAVADA') return;
    const e = validarNomeGuerra(nome);
    if (e) { erros[i] = e; return; }
    const g = chaveNome(nome);
    const vistos = grupos.get(g) || [];
    for (let k = 0; k < vistos.length; k++) {
      const j = vistos[k];
      if (igual(linhas[j], l)) { descartar.push(i); return; }
    }
    vistos.forEach((j) => {
      if (!duasPessoas(linhas[j], l)) {
        const msg = 'Este nome aparece mais de uma vez com dados diferentes. Confira o posto ou informe a turma de cada um.';
        erros[i] = msg; erros[j] = msg;
      }
    });
    vistos.push(i);
    grupos.set(g, vistos);
  });
  return { descartar, erros };
}

// Limite do backend: no máximo 50 itens por envio. Cada lote leva seus índices de volta às linhas.
function dividirEmLotes(itens, indices, tamanho) {
  const t = tamanho > 0 ? tamanho : 50;
  const lotes = [];
  for (let i = 0; i < itens.length; i += t) lotes.push({ itens: itens.slice(i, i + t), indices: indices.slice(i, i + t) });
  return lotes;
}

// Reenvio com o mesmo idEnvio de um envio já gravado: o servidor responde ok sem itens.
function envioJaRecebido(resultado, nEnviados) {
  return !!resultado && resultado.ok !== false && nEnviados > 0 && (resultado.itens || []).length === 0;
}

// Informante enviado por quem preenche: `modo` deriva da chave (um `modo` guardado não prova identidade).
function informanteDoAparelho(inf, identidades) {
  const i = inf || {};
  return {
    modo: i.chave ? 'PROPRIO' : 'PARA_OUTRO',
    nomeGuerra: i.nomeGuerra,
    turma: i.turma === null || i.turma === undefined ? null : Number(i.turma),
    whatsapp: i.whatsapp,
    chave: i.chave || null,
    identidadesNoAparelho: Array.isArray(identidades) ? identidades.filter((x) => typeof x === 'string') : []
  };
}

// Lembrar colegas pede identificação só quando o aparelho não tem um WhatsApp de celular válido.
function precisaIdentificarParaLembrar(inf) {
  return !(inf && typeof inf === 'object' && celularBR(inf.whatsapp) !== null);
}

// Ordem de exibição das funções (spec): Instrutor, QEMA 2, Cmt do Curso, Outra.
const ORDEM_FUNCOES = ['INSTRUTOR', 'QEMA2', 'CMT', 'OUTRA'];

// Regra F4/F5: um registro com chave nunca perde a chave; sem registro, quem lembra é "outra pessoa".
function identidadeParaLembrar(anterior, nomeGuerra, whatsapp) {
  if (anterior && typeof anterior === 'object' && anterior.chave) {
    return Object.assign({}, anterior, { whatsapp: celularBR(whatsapp) });
  }
  return { modo: 'PARA_OUTRO', nomeGuerra: normalizarNomeGuerra(nomeGuerra), turma: null, whatsapp: celularBR(whatsapp), chave: null };
}

function aplicarResultado(linhas, indices, resultado) {
  const novas = linhas.map((l) => Object.assign({}, l));
  (resultado.itens || []).forEach((r, k) => {
    const i = indices[k];
    if (i === undefined) return;
    if (r.ok) {
      novas[i].estado = 'GRAVADA';
      delete novas[i].erro;
    } else {
      novas[i].estado = 'ERRO';
      novas[i].erro = (r.erros || []).join(' ');
    }
  });
  return novas;
}

// `terceiros` (opcional): itens enviados sobre outras pessoas. Quem preenche vê o mesmo resultado para qualquer colega,
// novo ou já lembrado por outros: todo item gravado "fica a confirmar" e ganha um botão Avisar. Só quem é novo traz o
// link pessoal de confirmação; os demais avisam com o link geral do site.
function estadoSucesso(resultado, nEnviados, terceiros) {
  const gravados = (resultado.itens || []).filter((i) => i.ok).length;
  const jaRecebido = envioJaRecebido(resultado, nEnviados);
  if (!Array.isArray(terceiros)) {
    const avisar = (resultado.avisar || []).map((a) => ({ id: a.token, rotulo: a.rotulo, token: a.token, avisado: false }));
    return { gravados, enviados: nEnviados, aConfirmar: avisar.length, avisar, jaRecebido };
  }
  const tokens = (resultado.avisar || []).map((a) => ({ rotulo: a.rotulo, token: a.token, usado: false }));
  const grupos = new Map();
  (resultado.itens || []).forEach((r, k) => {
    const it = terceiros[k];
    if (!it || !r.ok) return;
    const g = chaveNome(it.nomeGuerra) + '|' + (it.turma == null ? '' : it.turma);
    if (!grupos.has(g)) grupos.set(g, it);
  });
  const avisar = Array.from(grupos.values()).map((it, n) => {
    const rot = rotulo(it.postos, normalizarNomeGuerra(it.nomeGuerra), it.turma == null ? null : it.turma);
    let t = tokens.find((x) => !x.usado && x.rotulo === rot);
    if (!t && grupos.size === 1 && tokens.length === 1 && !tokens[0].usado) t = tokens[0];
    if (t) t.usado = true;
    return { id: t ? t.token : 'sem:' + n + ':' + rot, rotulo: rot, token: t ? t.token : null, avisado: false };
  });
  return { gravados, enviados: nEnviados, aConfirmar: gravados, avisar, jaRecebido };
}

function marcarAvisado(estado, id) {
  return Object.assign({}, estado, {
    avisar: estado.avisar.map((a) => ((a.id || a.token) === id ? Object.assign({}, a, { avisado: true }) : Object.assign({}, a)))
  });
}

function decisoesConfirmacao(escolhas) {
  return Object.keys(escolhas).map((passagemId) => {
    const e = escolhas[passagemId];
    if (e === 'CERTO') return { passagemId, aceita: true };
    if (e === 'NAO_FUI') return { passagemId, aceita: false };
    return { passagemId, aceita: true, postos: e.postos, funcoes: e.funcoes };
  });
}

async function comRetentativa(fn, esperas, dormir) {
  const lista = esperas === undefined ? [1000, 3000, 9000] : esperas;
  const espera = dormir || ((ms) => new Promise((r) => setTimeout(r, ms)));
  let ultimo;
  for (let i = 0; i <= lista.length; i++) {
    try {
      return await fn();
    } catch (e) {
      ultimo = e;
      if (i < lista.length) await espera(lista[i]);
    }
  }
  throw ultimo;
}

function criarArmazenamento(storage) {
  return {
    get(chave) {
      try {
        const v = storage.getItem(chave);
        return v === null || v === undefined ? null : JSON.parse(v);
      } catch (e) { return null; }
    },
    set(chave, valor) { try { storage.setItem(chave, JSON.stringify(valor)); } catch (e) { /* storage indisponível */ } },
    remover(chave) { try { storage.removeItem(chave); } catch (e) { /* storage indisponível */ } }
  };
}

function novoIdEnvio() {
  if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

if (typeof module !== 'undefined') module.exports = {
  funcoesDoPeriodo, validarPeriodos, conferirLista, itensDoAutocadastro, montarSubmissao, itensDasLinhas, dividirEmLotes, informanteDoAparelho, envioJaRecebido, precisaIdentificarParaLembrar, identidadeParaLembrar, aplicarResultado, ORDEM_FUNCOES,
  estadoSucesso, marcarAvisado, decisoesConfirmacao, comRetentativa, criarArmazenamento, novoIdEnvio
};
