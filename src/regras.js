'use strict';
// Regras de submissão, confirmação e mescla. Funções puras: nunca alteram o estado recebido.
if (typeof require === 'function' && typeof module !== 'undefined') { Object.assign(globalThis, require('./core.js')); }

/**
 * @typedef {{chave, nomeGuerra, turma: number|null, nomeCompleto, token, criadoEm, criadoPor}} Militar
 * @typedef {{id, chave, ano, postos: string[], funcoes: string[], funcaoOutra, status, informadoPor: string,
 *   corroboradoPor: string[], confirmadoPor: string, nota, criadoEm, atualizadoEm}} Passagem
 * @typedef {{whatsapp, chave: string|null, nomeGuerra, turma: number|null, modo}} RegistroInformante
 * @typedef {{militares: Militar[], passagens: Passagem[], informantes: RegistroInformante[], idsEnvio: string[]}} Estado
 * @typedef {{modo: 'PROPRIO'|'PARA_OUTRO', nomeGuerra, turma: number|null, whatsapp, chave: string|null,
 *   identidadesNoAparelho: string[]}} Informante
 * @typedef {{agora: string, anoAtual: number, gerarId: Function, gerarChave: Function, gerarToken: Function}} Ctx
 */

const MOTIVOS_CONTESTACAO = ['ANO', 'POSTO', 'FUNCAO', 'NOME', 'NAO_FOI_INSTRUTOR', 'OUTRO'];

function idInformante(inf) {
  return inf.chave || 'w:' + normalizarWhatsApp(inf.whatsapp);
}

function anoProximo(a, b) {
  return Math.abs(a - b) <= 1;
}

function podeCorroborar(chaveInformante, ano, passagens) {
  if (!chaveInformante) return false;
  return passagens.some((p) => p.chave === chaveInformante && p.status !== 'REJEITADO' && anoProximo(p.ano, ano));
}

function turmaCompativel(a, b) {
  return a === null || a === undefined || b === null || b === undefined || a === b;
}

function resolverMilitar(item, estado) {
  const nome = chaveNome(item.nomeGuerra);
  const turma = item.turma === undefined ? null : item.turma;
  const candidatos = estado.militares.filter((m) => {
    if (chaveNome(m.nomeGuerra) !== nome || !turmaCompativel(m.turma, turma)) return false;
    if (turma !== null && m.turma === turma) return true;
    return estado.passagens.some((p) => p.chave === m.chave && p.status !== 'REJEITADO' && anoProximo(p.ano, item.ano));
  });
  if (candidatos.length === 1) return { chave: candidatos[0].chave, ambiguo: false };
  return { chave: null, ambiguo: candidatos.length > 1 };
}

function conjunto(a) {
  return (a || []).slice().sort().join('|');
}

function outraNormalizada(x) {
  if ((x.funcoes || []).indexOf('OUTRA') < 0) return '';
  return String(x.funcaoOutra == null ? '' : x.funcaoOutra).replace(/\s+/g, ' ').trim().toUpperCase();
}

function mesmosValores(a, b) {
  return conjunto(a.postos) === conjunto(b.postos) && conjunto(a.funcoes) === conjunto(b.funcoes) &&
    outraNormalizada(a) === outraNormalizada(b);
}

// Quem criou/informou: ids que identificam o informante atual (chave, 'w:<whatsapp>').
function idsDoInformante(inf, wa) {
  return [inf.chave, 'w:' + wa].filter(Boolean);
}

function ligadoAoWhatsApp(estado, chave, wa) {
  return estado.informantes.some((reg) => reg.chave === chave && reg.modo === 'PROPRIO' && normalizarWhatsApp(reg.whatsapp) === wa);
}

function alertaAutoconfirmacao(chave, nomeGuerra, motivo) {
  return { tipo: 'AUTOCONFIRMACAO_SUSPEITA', detalhe: 'Autoconfirmação de ' + chave + ' (' + normalizarNomeGuerra(nomeGuerra) + '): ' + motivo };
}

function juntarNota(nota, texto) {
  return nota ? nota + ' | ' + texto : texto;
}

function resultadoVazio() {
  return { ok: true, erros: [], itens: [], avisos: [], informanteChave: null, militaresNovos: [], passagensNovas: [],
    passagensAlteradas: [], informantesAtualizados: [], alertas: [], avisar: [] };
}

// Visão de trabalho sobre as passagens: clona uma passagem existente na primeira alteração.
function criarTrabalho(estado, ctx) {
  const novas = [];
  const alteradas = new Map();
  return {
    novas,
    alteradas,
    todas() {
      return estado.passagens.map((p) => alteradas.get(p.id) || p).concat(novas);
    },
    obter(id) {
      if (alteradas.has(id)) return alteradas.get(id);
      return estado.passagens.find((p) => p.id === id) || novas.find((p) => p.id === id) || null;
    },
    alterar(p) {
      if (novas.indexOf(p) >= 0) return p;
      if (!alteradas.has(p.id)) {
        alteradas.set(p.id, Object.assign({}, p, { postos: p.postos.slice(), funcoes: p.funcoes.slice(), corroboradoPor: p.corroboradoPor.slice() }));
      }
      const c = alteradas.get(p.id);
      c.atualizadoEm = ctx.agora;
      return c;
    },
    criar(dados) {
      const p = Object.assign({ id: ctx.gerarId(), funcaoOutra: '', corroboradoPor: [], confirmadoPor: '', nota: '',
        criadoEm: ctx.agora, atualizadoEm: ctx.agora }, dados);
      novas.push(p);
      return p;
    }
  };
}

// Regra 5: tenta corroborar; devolve null se aplicada, ou o motivo do aviso.
// silenciarInelegivel: no REGISTRAR o aviso "só pode corroborar quem..." revelaria que um terceiro já registrou
// este colega neste ano com os mesmos valores; ali a tentativa é descartada em silêncio.
function corroborar(trab, p, quem, chaveInf, silenciarInelegivel) {
  const ano = p.ano;
  if (p.informadoPor === quem) return 'Você mesmo informou o registro de ' + ano + '; não é possível corroborá-lo.';
  if (chaveInf && chaveInf === p.chave) return 'O registro de ' + ano + ' é seu; use o link de confirmação.';
  if (p.corroboradoPor.indexOf(quem) >= 0) return 'Você já havia corroborado o registro de ' + ano + '.';
  if (!podeCorroborar(chaveInf, ano, trab.todas())) {
    if (silenciarInelegivel) return null;
    return 'Só pode corroborar o registro de ' + ano + ' quem foi instrutor em ' + (ano - 1) + ', ' + ano + ' ou ' + (ano + 1) + '.';
  }
  const c = trab.alterar(p);
  c.corroboradoPor.push(quem);
  if (c.status === 'PENDENTE' && c.corroboradoPor.length >= CONFIG.CORROBORACOES_PARA_CONFIRMAR) {
    c.status = 'CONFIRMADO';
    c.confirmadoPor = 'CORROBORACAO';
  }
  return null;
}

function alertasIdentidade(estado, inf, wa, chaveAtual) {
  const alertas = [];
  const chaveInf = chaveAtual || inf.chave || null;
  const outros = estado.informantes.filter((reg) => normalizarWhatsApp(reg.whatsapp) === wa).filter((reg) => {
    if (reg.chave && chaveInf && reg.chave !== chaveInf) return true;
    return inf.modo === 'PROPRIO' && reg.modo === 'PROPRIO' && chaveNome(reg.nomeGuerra) !== chaveNome(inf.nomeGuerra);
  });
  if (outros.length) {
    alertas.push({ tipo: 'WHATSAPP_MULTIPLAS_IDENTIDADES',
      detalhe: 'WhatsApp usado por ' + (chaveInf || chaveNome(inf.nomeGuerra)) + ' e por ' +
        outros.map((o) => o.chave || chaveNome(o.nomeGuerra)).join(', ') });
  }
  if (inf.modo === 'PROPRIO') {
    const ids = (inf.identidadesNoAparelho || []).filter((id) => id && id !== chaveAtual);
    if (ids.length) {
      alertas.push({ tipo: 'APARELHO_MULTIPLAS_IDENTIDADES',
        detalhe: 'Aparelho usado por ' + (chaveAtual || chaveNome(inf.nomeGuerra)) + ' e por ' + ids.join(', ') });
    }
  }
  return alertas;
}

function registroInformante(inf, wa, chave) {
  return { whatsapp: wa, chave: chave || null, nomeGuerra: normalizarNomeGuerra(inf.nomeGuerra),
    turma: inf.turma === undefined ? null : inf.turma, modo: inf.modo };
}

function aplicarRegistrar(estado, sub, ctx, res, trab) {
  const inf = sub.informante;
  const proprioModo = inf.modo === 'PROPRIO';
  const itens = sub.itens || [];
  const FALTA_CHAVE = '#informante';

  // Validação e escolha do militar (alvo) de cada item.
  const novosPorNome = new Map(); // chaveNome|turma -> {chave: null, ambiguo, item}
  const info = itens.map((item, indice) => {
    const proprio = proprioModo && (inf.chave ? item.chave === inf.chave
      : chaveNome(item.nomeGuerra) === chaveNome(inf.nomeGuerra) && (item.turma == null ? null : item.turma) === (inf.turma == null ? null : inf.turma));
    const v = validarItem(item, { exigeTurma: proprio }, ctx.anoAtual);
    const r = { indice, ok: true, erros: v.erros.slice(), avisos: v.avisos.slice() };
    const x = { item, proprio, r, alvo: null };
    if (r.erros.length) return x;
    if (item.chave) {
      if (!estado.militares.some((m) => m.chave === item.chave)) r.erros.push('Militar não encontrado.');
      else x.alvo = item.chave;
    } else if (proprio) {
      x.alvo = inf.chave || FALTA_CHAVE;
    } else {
      const k = resolverMilitar(item, estado);
      if (k.chave) x.alvo = k.chave;
      else {
        const nk = chaveNome(item.nomeGuerra) + '|' + (item.turma == null ? '' : item.turma);
        if (!novosPorNome.has(nk)) novosPorNome.set(nk, { ambiguo: k.ambiguo, item, chave: null });
        x.alvo = novosPorNome.get(nk);
      }
    }
    return x;
  });

  // Progressão (R10): passagens CONFIRMADAS do militar + itens válidos dele neste envio.
  const grupos = new Map();
  info.filter((x) => !x.r.erros.length).forEach((x) => {
    if (!grupos.has(x.alvo)) grupos.set(x.alvo, []);
    grupos.get(x.alvo).push(x);
  });
  // Para um terceiro, o confronto com os dados já confirmados não volta na resposta (revelaria anos e postos de
  // outra pessoa): o envio segue e os curadores recebem um alerta.
  grupos.forEach((xs, alvo) => {
    const chave = typeof alvo === 'string' ? alvo : null;
    const doProprio = xs.some((x) => x.proprio);
    const confirmadas = chave ? estado.passagens.filter((p) => p.chave === chave && p.status === 'CONFIRMADO') : [];
    const enviados = xs.map((x) => x.item);
    const erros = validarProgressao((doProprio ? confirmadas : []).concat(enviados));
    if (erros.length) { xs.forEach((x) => { x.r.erros.push.apply(x.r.erros, erros); }); return; }
    if (!doProprio && confirmadas.length && validarProgressao(confirmadas.concat(enviados)).length) {
      res.alertas.push({ tipo: 'PROGRESSAO_INCOERENTE', detalhe: 'Envio de terceiro para ' + chave + ' (' +
        enviados.map((i) => i.postos.join('/') + ' em ' + i.ano).join(', ') + ') não combina com os postos já confirmados.' });
    }
  });
  const validos = info.filter((x) => !x.r.erros.length);

  // Criação de militares: primeiro o do informante (uma única vez), depois os de terceiros.
  const novoMilitar = (item, criadoPor) => {
    const m = { chave: ctx.gerarChave(), nomeGuerra: normalizarNomeGuerra(item.nomeGuerra),
      turma: item.turma == null ? null : item.turma, nomeCompleto: String(item.nomeCompleto || '').trim(),
      token: ctx.gerarToken(), criadoEm: ctx.agora, criadoPor };
    res.militaresNovos.push(m);
    return m;
  };
  let informanteChave = proprioModo ? inf.chave || null : null;
  if (validos.some((x) => x.alvo === FALTA_CHAVE)) {
    const primeiro = validos.find((x) => x.alvo === FALTA_CHAVE).item;
    informanteChave = novoMilitar(Object.assign({}, primeiro, { nomeGuerra: inf.nomeGuerra, turma: inf.turma }), 'w:' + normalizarWhatsApp(inf.whatsapp)).chave;
    res.informanteChave = informanteChave;
    validos.forEach((x) => { if (x.alvo === FALTA_CHAVE) x.alvo = informanteChave; });
    // Homônimo já cadastrado por terceiros: só alerta (não vincula, para evitar tomada de identidade).
    const homonimos = estado.militares.filter((m) => chaveNome(m.nomeGuerra) === chaveNome(inf.nomeGuerra) && turmaCompativel(m.turma, inf.turma));
    if (homonimos.length) {
      res.alertas.push({ tipo: 'POSSIVEL_DUPLICATA', detalhe: 'Autocadastro criou ' + informanteChave + ' (' + normalizarNomeGuerra(inf.nomeGuerra) +
        '), mas já existe militar compatível: ' + homonimos.map((m) => m.chave).join(', ') });
    }
  }
  const quem = inf.chave || informanteChave || idInformante(inf);
  const chaveInf = inf.chave || informanteChave;
  validos.forEach((x) => {
    if (typeof x.alvo === 'string') return;
    const novo = x.alvo;
    if (!novo.chave) {
      const m = novoMilitar(novo.item, quem);
      novo.chave = m.chave;
      res.avisar.push({ rotulo: rotulo(novo.item.postos, m.nomeGuerra, m.turma), token: m.token });
      if (novo.ambiguo) {
        res.alertas.push({ tipo: 'POSSIVEL_DUPLICATA', detalhe: 'Novo militar ' + m.chave + ' (' + m.nomeGuerra + ') criado: mais de um militar compatível já existe.' });
      }
    }
    x.alvo = novo.chave;
  });

  // Aplicação item a item.
  let autoconfirmou = false;
  validos.forEach((x) => {
    const { item, proprio, r } = x;
    const chave = x.alvo;
    const existentes = trab.todas().filter((p) => p.chave === chave && p.ano === item.ano && p.status !== 'REJEITADO');
    const igual = existentes.find((p) => mesmosValores(p, item));
    if (igual) {
      if (proprio) {
        if (igual.status === 'CONFIRMADO') { r.avisos.push('O registro de ' + item.ano + ' já estava confirmado.'); return; }
        if (igual.status === 'DIVERGENTE') { r.avisos.push('O registro de ' + item.ano + ' tem informações diferentes e será analisado pelos curadores.'); return; }
        const c = trab.alterar(igual);
        c.status = 'CONFIRMADO';
        c.confirmadoPor = 'AUTODECLARADO';
        autoconfirmou = true;
      } else {
        const aviso = corroborar(trab, igual, quem, chaveInf, true);
        if (aviso) r.avisos.push(aviso);
      }
      return;
    }
    const base = { chave, ano: item.ano, postos: item.postos.slice(), funcoes: item.funcoes.slice(),
      funcaoOutra: String(item.funcaoOutra || '').trim(), informadoPor: quem };
    if (existentes.length) {
      trab.criar(Object.assign(base, { status: 'DIVERGENTE' }));
      existentes.forEach((p) => {
        if (String(p.confirmadoPor).indexOf('CURADOR:') === 0 || p.status === 'DIVERGENTE') return;
        trab.alterar(p).status = 'DIVERGENTE';
      });
      return;
    }
    if (proprio) autoconfirmou = true;
    trab.criar(Object.assign(base, proprio ? { status: 'CONFIRMADO', confirmadoPor: 'AUTODECLARADO' } : { status: 'PENDENTE' }));
  });

  // Autoconfirmação por chave pública (sem token): o WhatsApp não está ligado ao militar e ele foi criado/informado
  // pelo próprio informante, ou ninguém o reivindicou ainda. Só alerta; nunca bloqueia.
  const wa = normalizarWhatsApp(inf.whatsapp);
  const alvoMilitar = proprioModo && inf.chave ? estado.militares.find((m) => m.chave === inf.chave) : null;
  if (autoconfirmou && alvoMilitar && !ligadoAoWhatsApp(estado, alvoMilitar.chave, wa)) {
    const ids = idsDoInformante(inf, wa);
    const mesmoCriador = ids.indexOf(alvoMilitar.criadoPor) >= 0 || estado.passagens.some((p) => p.chave === alvoMilitar.chave && ids.indexOf(p.informadoPor) >= 0);
    const ninguemReivindicou = !estado.informantes.some((reg) => reg.chave === alvoMilitar.chave && reg.modo === 'PROPRIO');
    if (mesmoCriador || ninguemReivindicou) {
      res.alertas.push(alertaAutoconfirmacao(alvoMilitar.chave, alvoMilitar.nomeGuerra, mesmoCriador
        ? 'WhatsApp sem vínculo prévio, e o militar foi criado ou informado pelo mesmo informante.'
        : 'WhatsApp sem vínculo prévio e nenhum token usado; primeira reivindicação da chave.'));
    }
  }

  info.forEach((x) => { x.r.ok = x.r.erros.length === 0; });
  res.itens = info.map((x) => x.r);
  res.ok = itens.length === 0 || res.itens.some((i) => i.ok);
  return proprioModo ? informanteChave : inf.chave || null;
}

// Reenvio (idEnvio já gravado) de um autocadastro cuja resposta se perdeu: devolve a chave do próprio informante,
// achada pelo WhatsApp normalizado. Só se o envio original veio do mesmo WhatsApp (whatsappDosEnvios, lido do Log):
// assim ninguém reusa um idEnvio próprio com o WhatsApp de outra pessoa para descobrir a chave dela.
function chaveNoReenvio(estado, sub) {
  const inf = sub.informante || {};
  if (inf.modo !== 'PROPRIO' || inf.chave) return null;
  const wa = normalizarWhatsApp(inf.whatsapp);
  const original = (estado.whatsappDosEnvios || {})[sub.idEnvio];
  if (!wa || !original || original !== wa) return null;
  const chaves = [];
  estado.informantes.forEach((reg) => {
    if (reg.modo === 'PROPRIO' && reg.chave && normalizarWhatsApp(reg.whatsapp) === wa && chaves.indexOf(reg.chave) < 0) chaves.push(reg.chave);
  });
  return chaves.length === 1 ? chaves[0] : null;
}

function aplicarSubmissao(estado, sub, ctx) {
  const res = resultadoVazio();
  // Regra 1: idempotência. Nada é aplicado; só a chave do próprio informante pode voltar.
  if (estado.idsEnvio.indexOf(sub.idEnvio) >= 0) {
    res.informanteChave = chaveNoReenvio(estado, sub);
    return res;
  }
  // Regra 2: WhatsApp.
  const inf = sub.informante || {};
  const wa = normalizarWhatsApp(inf.whatsapp);
  if (!celularBR(inf.whatsapp) || !wa) { res.ok = false; res.erros.push('Informe um WhatsApp válido'); return res; }

  const trab = criarTrabalho(estado, ctx);
  const quem = idInformante(inf);
  let chaveAtual = inf.modo === 'PROPRIO' ? inf.chave || null : null;
  let chaveRegistro = inf.chave || null;

  if (sub.tipo === 'REGISTRAR') {
    chaveRegistro = aplicarRegistrar(estado, sub, ctx, res, trab);
    if (inf.modo === 'PROPRIO') chaveAtual = chaveRegistro;
  } else if (sub.tipo === 'CORROBORAR') {
    (sub.passagemIds || []).forEach((id) => {
      const p = trab.obter(id);
      if (!p || p.status === 'REJEITADO') { res.avisos.push('Registro não encontrado.'); return; }
      const aviso = corroborar(trab, p, quem, inf.chave || null);
      if (aviso) res.avisos.push(aviso);
    });
  } else if (sub.tipo === 'CONFIRMAR') {
    const militar = estado.militares.find((m) => m.token && m.token === sub.token);
    if (!militar) { res.ok = false; res.erros.push('Link de confirmação inválido'); return res; }
    if (sub.souEu) {
      res.informanteChave = militar.chave;
      chaveAtual = chaveRegistro = militar.chave;
    }
    const autor = sub.souEu ? militar.chave : quem;
    const autoconfirmouIds = [];
    (sub.decisoes || []).forEach((d) => {
      const p = trab.obter(d.passagemId);
      if (!p || p.chave !== militar.chave || p.status === 'REJEITADO') { res.avisos.push('Registro não encontrado.'); return; }
      if (!d.aceita) {
        const c = trab.alterar(p);
        c.status = 'DIVERGENTE';
        c.nota = juntarNota(c.nota, 'Recusado pelo link — por ' + autor);
        return;
      }
      if (!sub.souEu) {
        const aviso = corroborar(trab, p, quem, inf.chave || null);
        if (aviso) res.avisos.push(aviso);
        return;
      }
      const postos = d.postos || p.postos;
      const funcoes = d.funcoes || p.funcoes;
      const funcaoOutra = d.funcaoOutra !== undefined ? d.funcaoOutra : p.funcaoOutra;
      if (mesmosValores(p, { postos, funcoes, funcaoOutra })) {
        if (p.status === 'CONFIRMADO') return;
        if (p.status === 'DIVERGENTE') {
          // D4: a contestação de terceiro não é limpa pelo próprio; os curadores decidem.
          const c = trab.alterar(p);
          c.nota = juntarNota(c.nota, 'Confirmado pelo próprio');
          return;
        }
        const c = trab.alterar(p);
        c.status = 'CONFIRMADO';
        c.confirmadoPor = 'AUTODECLARADO';
        autoconfirmouIds.push(p.id);
      } else {
        const c = trab.alterar(p);
        c.status = 'DIVERGENTE';
        c.nota = juntarNota(c.nota, 'Correção pelo próprio: postos ' + postos.join('/') + '; funções ' + funcoes.join('/'));
      }
    });
    if (sub.souEu && autoconfirmouIds.length && !ligadoAoWhatsApp(estado, militar.chave, wa)) {
      const ids = idsDoInformante(inf, wa);
      const criou = ids.indexOf(militar.criadoPor) >= 0 || estado.passagens.some((p) => p.chave === militar.chave && ids.indexOf(p.informadoPor) >= 0);
      if (criou) {
        res.alertas.push(alertaAutoconfirmacao(militar.chave, militar.nomeGuerra, 'quem criou ou informou o registro confirmou-o como se fosse o próprio.'));
      }
    }
  } else if (sub.tipo === 'CONTESTAR') {
    const p = trab.obter(sub.passagemId);
    if (!p || p.status === 'REJEITADO') { res.ok = false; res.erros.push('Registro não encontrado'); return res; }
    if (MOTIVOS_CONTESTACAO.indexOf(sub.motivo) < 0) { res.ok = false; res.erros.push('Motivo de contestação inválido'); return res; }
    const c = trab.alterar(p);
    c.status = 'DIVERGENTE';
    c.nota = juntarNota(c.nota, 'Contestação (' + sub.motivo + '): ' + String(sub.texto || '').trim() + ' — por ' + quem);
  } else {
    res.ok = false;
    res.erros.push('Tipo de envio desconhecido');
    return res;
  }

  // Regra 3: alertas de identidade (nunca bloqueiam).
  res.alertas = res.alertas.concat(alertasIdentidade(estado, inf, wa, chaveAtual));
  res.passagensNovas = trab.novas;
  res.passagensAlteradas = Array.from(trab.alteradas.values());
  if (res.ok) res.informantesAtualizados.push(registroInformante(inf, wa, chaveRegistro));
  return res;
}

// Força da confirmação de uma passagem, para a mescla: curador > confirmado > demais.
function forcaConfirmacao(p) {
  if (String(p.confirmadoPor).indexOf('CURADOR:') === 0) return 3;
  return p.status === 'CONFIRMADO' ? 2 : 1;
}

function mesclarMilitares(estado, manter, remover, ctx) {
  const trab = criarTrabalho(estado, ctx);
  estado.passagens.filter((p) => p.chave === remover).forEach((orig) => {
    const movida = trab.alterar(orig);
    movida.chave = manter;
    if (movida.status === 'REJEITADO') return;
    const mantidas = trab.todas().filter((p) => p.chave === manter && p.id !== movida.id && p.ano === movida.ano && p.status !== 'REJEITADO');
    if (!mantidas.length) return;
    const igual = mantidas.find((p) => mesmosValores(p, movida));
    if (igual) {
      const k = trab.alterar(igual);
      if (forcaConfirmacao(movida) > forcaConfirmacao(k)) {
        k.status = movida.status;
        k.confirmadoPor = movida.confirmadoPor;
      }
      movida.corroboradoPor.forEach((id) => {
        if (id !== k.informadoPor && id !== manter && k.corroboradoPor.indexOf(id) < 0) k.corroboradoPor.push(id);
      });
      if (k.status === 'PENDENTE' && k.corroboradoPor.length >= CONFIG.CORROBORACOES_PARA_CONFIRMAR) {
        k.status = 'CONFIRMADO';
        k.confirmadoPor = 'CORROBORACAO';
      }
      movida.status = 'REJEITADO';
      movida.nota = juntarNota(movida.nota, 'Duplicata mesclada');
    } else {
      movida.status = 'DIVERGENTE';
      mantidas.forEach((p) => { trab.alterar(p).status = 'DIVERGENTE'; });
    }
  });
  return { passagensAlteradas: Array.from(trab.alteradas.values()) };
}

function paraPublico(estado) {
  const visiveis = new Set(estado.passagens.filter((p) => p.status !== 'REJEITADO').map((p) => p.chave));
  return {
    militares: estado.militares.filter((m) => visiveis.has(m.chave)).map((m) => ({ chave: m.chave, nomeGuerra: m.nomeGuerra, turma: m.turma })),
    passagens: estado.passagens.filter((p) => p.status !== 'REJEITADO').map((p) => ({
      id: p.id, chave: p.chave, ano: p.ano, postos: p.postos.slice(), funcoes: p.funcoes.slice(), funcaoOutra: p.funcaoOutra,
      status: p.status,
      autodeclarado: p.confirmadoPor === 'AUTODECLARADO' && p.corroboradoPor.length === 0,
      nCorroboracoes: p.corroboradoPor.length,
      corroboradoPor: p.corroboradoPor.filter((id) => String(id).indexOf('w:') !== 0)
    }))
  };
}

// Normalização de dados vindos de planilha/JSON (strings): devolve cópias, sem alterar a entrada.
function numeroOuNulo(v) {
  if (v === '' || v === undefined || v === null) return null;
  if (typeof v === 'string' && /^\s*\d+\s*$/.test(v)) return Number(v);
  return v;
}

function listaDe(v, separador) {
  if (Array.isArray(v)) return v.slice();
  if (v === '' || v === undefined || v === null) return [];
  return String(v).split(separador).map((s) => s.trim()).filter(Boolean);
}

const SEP_LISTA = /[\/,;|]/;

function normalizarEstado(bruto) {
  const b = bruto || {};
  const e = {
    militares: (b.militares || []).map((m) => Object.assign({}, m, { turma: numeroOuNulo(m.turma) })),
    passagens: (b.passagens || []).map((p) => Object.assign({}, p, {
      ano: numeroOuNulo(p.ano), postos: listaDe(p.postos, SEP_LISTA), funcoes: listaDe(p.funcoes, SEP_LISTA),
      corroboradoPor: listaDe(p.corroboradoPor, /[;,|]/)
    })),
    informantes: (b.informantes || []).map((i) => Object.assign({}, i, { turma: numeroOuNulo(i.turma) })),
    idsEnvio: listaDe(b.idsEnvio, /[;,|]/)
  };
  // Opcional: idEnvio -> WhatsApp normalizado do envio original (só para o reenvio; ver chaveNoReenvio).
  if (b.whatsappDosEnvios && typeof b.whatsappDosEnvios === 'object') e.whatsappDosEnvios = Object.assign({}, b.whatsappDosEnvios);
  return e;
}

function normalizarSubmissao(bruta) {
  const s = Object.assign({}, bruta);
  if (s.informante) s.informante = Object.assign({}, s.informante, { turma: numeroOuNulo(s.informante.turma) });
  if (s.itens) {
    s.itens = s.itens.map((i) => Object.assign({}, i, {
      turma: numeroOuNulo(i.turma), ano: numeroOuNulo(i.ano), postos: listaDe(i.postos, SEP_LISTA), funcoes: listaDe(i.funcoes, SEP_LISTA)
    }));
  }
  if (s.passagemIds !== undefined) s.passagemIds = listaDe(s.passagemIds, /[;,|]/);
  if (s.decisoes) {
    s.decisoes = s.decisoes.map((d) => Object.assign({}, d,
      d.postos !== undefined ? { postos: listaDe(d.postos, SEP_LISTA) } : {},
      d.funcoes !== undefined ? { funcoes: listaDe(d.funcoes, SEP_LISTA) } : {}));
  }
  return s;
}

if (typeof module !== 'undefined') module.exports = {
  idInformante, podeCorroborar, resolverMilitar, aplicarSubmissao, mesclarMilitares, paraPublico,
  normalizarEstado, normalizarSubmissao
};
