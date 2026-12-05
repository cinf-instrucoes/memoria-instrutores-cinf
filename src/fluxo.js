'use strict';
// Lógica de tela pura (sem DOM). Só roda no navegador e em Node; não vai para o Apps Script.
if (typeof require === 'function' && typeof module !== 'undefined') { Object.assign(globalThis, require('./core.js'), require('./periodo.js'), require('./quadro.js')); }

// Período com inteiros dentro dos limites: protege os laços de ano contra valores absurdos.
function periodoLimitado(p, anoAtual) {
  return Number.isInteger(p.chegada) && Number.isInteger(p.saida) &&
    p.chegada >= CONFIG.ANO_INICIAL && p.saida <= anoAtual && p.chegada <= p.saida;
}

function validarPeriodos(periodos, anoAtual) {
  const erros = [];
  const avisos = [];
  const vistos = new Set();
  const repetidos = new Set();
  periodos.forEach((p) => {
    const r = validarPeriodo(Object.assign({ funcao: 'INSTRUTOR' }, p), anoAtual);
    r.erros.forEach((e) => { if (erros.indexOf(e) < 0) erros.push(e); });
    r.avisos.forEach((a) => { if (avisos.indexOf(a) < 0) avisos.push(a); });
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

// Outra linha (que não `exceto`) já usa esta chave?
function chaveJaUsada(linhas, chave, exceto) {
  return !!chave && linhas.some((l) => l !== exceto && l.chave === chave);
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

function identidadeExistente(nomeGuerra, turma, publico) {
  const chaveBusca = chaveNome(nomeGuerra);
  const m = publico.militares.find((x) => chaveNome(x.nomeGuerra) === chaveBusca && x.turma === turma);
  if (!m) return null;
  const anos = Array.from(new Set(publico.passagens.filter((p) => p.chave === m.chave).map((p) => p.ano))).sort((a, b) => a - b);
  const ultima = publico.passagens.filter((p) => p.chave === m.chave).sort((a, b) => b.ano - a.ano)[0];
  return { chave: m.chave, rotulo: rotulo(ultima ? ultima.postos : [], m.nomeGuerra, m.turma), anos };
}

// Chave do militar (nome de guerra + turma) nos dados públicos, ou null. Usada após um reenvio "já recebido".
function chaveDoPublico(nomeGuerra, turma, publico) {
  if (!publico || !Array.isArray(publico.militares) || !Array.isArray(publico.passagens)) return null;
  const ex = identidadeExistente(nomeGuerra, Number(turma), publico);
  return ex && ex.chave ? ex.chave : null;
}

function estadoSucesso(resultado, nEnviados) {
  const avisar = (resultado.avisar || []).map((a) => ({ rotulo: a.rotulo, token: a.token, avisado: false }));
  const gravados = (resultado.itens || []).filter((i) => i.ok).length;
  return { gravados, enviados: nEnviados, aConfirmar: avisar.length, avisar, jaRecebido: envioJaRecebido(resultado, nEnviados) };
}

function marcarAvisado(estado, token) {
  return Object.assign({}, estado, {
    avisar: estado.avisar.map((a) => (a.token === token ? Object.assign({}, a, { avisado: true }) : Object.assign({}, a)))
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
  validarPeriodos, itensDoAutocadastro, montarSubmissao, itensDasLinhas, dividirEmLotes, informanteDoAparelho, envioJaRecebido, chaveJaUsada, aplicarResultado, identidadeExistente, chaveDoPublico,
  estadoSucesso, marcarAvisado, decisoesConfirmacao, comRetentativa, criarArmazenamento, novoIdEnvio
};
