'use strict';
// Mapeamento puro entre a planilha e as regras: linhas <-> Estado, Resultado -> gravações, respostas HTTP.
// Sem APIs do Apps Script: o Code.gs é só a casca que lê/grava a planilha. Depende de core.js e regras.js.
if (typeof require === 'function' && typeof module !== 'undefined') {
  Object.assign(globalThis, require('./core.js'), require('./regras.js'));
}

// Cabeçalhos exatos (linha 1) de cada aba. As colunas são localizadas pelo nome, nunca pela posição.
const CABECALHOS = {
  Militares: ['chave', 'nome_guerra', 'turma', 'nome_completo', 'token', 'criado_em', 'criado_por'],
  Passagens: ['id', 'chave', 'ano', 'postos', 'funcoes', 'funcao_outra', 'status', 'informado_por', 'corroborado_por',
    'confirmado_por', 'nota', 'criado_em', 'atualizado_em'],
  Informantes: ['whatsapp', 'chave', 'nome_guerra', 'turma', 'modo', 'primeira_vez', 'ultima_vez'],
  Alertas: ['em', 'tipo', 'detalhe', 'resolvido'],
  Log: ['em', 'id_envio', 'tipo', 'resultado', 'json'],
  Turmas: ['ano', 'nome']
};

// Separador de cada campo-lista ao gravar na planilha.
const SEPARADOR_GRAVACAO = { postos: '/', funcoes: '/', corroboradoPor: ';' };

// Uma célula do Google Sheets aceita até 50.000 caracteres.
const LIMITE_CELULA = 50000;

function nomeDoCabecalho(h) {
  return String(h == null ? '' : h).trim().toLowerCase();
}

function campoDaColuna(h) {
  return nomeDoCabecalho(h).replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
}

function textoDaCelula(v) {
  if (v instanceof Date) return v.toISOString();
  if (v === null || v === undefined) return '';
  return String(v);
}

// valores = getDataRange().getValues(): linha 0 é o cabeçalho. Cada objeto guarda _linha (1-based na planilha).
function linhasParaObjetos(valores) {
  const v = valores || [];
  if (!v.length) return [];
  const campos = v[0].map(campoDaColuna);
  const objs = [];
  for (let i = 1; i < v.length; i++) {
    const linha = v[i];
    if (!linha.some((c) => textoDaCelula(c).trim() !== '')) continue;
    const o = { _linha: i + 1 };
    campos.forEach((campo, j) => { if (campo) o[campo] = textoDaCelula(linha[j]).trim(); });
    objs.push(o);
  }
  return objs;
}

function exigirAba(abas, nome) {
  const v = abas[nome];
  if (!v || !v.length) throw new Error('Aba ' + nome + ' não encontrada ou sem cabeçalho');
  const presentes = v[0].map(nomeDoCabecalho);
  CABECALHOS[nome].forEach((h) => {
    if (presentes.indexOf(h) < 0) throw new Error('Aba ' + nome + ' sem a coluna ' + h);
  });
  return v;
}

function envioAceito(resultado) {
  return /^OK\b/.test(String(resultado || ''));
}

// abas = {Militares: valores, Passagens: valores, Informantes: valores, Log: valores, ...}.
function estadoDasAbas(abas) {
  const log = linhasParaObjetos(exigirAba(abas, 'Log'));
  return normalizarEstado({
    militares: linhasParaObjetos(exigirAba(abas, 'Militares')),
    passagens: linhasParaObjetos(exigirAba(abas, 'Passagens')),
    informantes: linhasParaObjetos(exigirAba(abas, 'Informantes')),
    // Só envios aceitos: um reenvio do mesmo idEnvio depois de ok:false é processado de novo.
    idsEnvio: log.filter((l) => l.idEnvio && envioAceito(l.resultado)).map((l) => l.idEnvio)
  });
}

// Converte um objeto (campos em camelCase) numa linha na ordem do cabeçalho.
// Campos ausentes no objeto mantêm o valor de `atual` (colunas extras dos curadores não são apagadas).
function objetoParaLinha(cabecalho, obj, atual) {
  return cabecalho.map((h, i) => {
    const campo = campoDaColuna(h);
    const v = obj[campo];
    if (v === undefined) return atual && atual[i] !== undefined ? atual[i] : '';
    if (v === null) return '';
    if (Array.isArray(v)) return v.join(SEPARADOR_GRAVACAO[campo] || '/');
    return v;
  });
}

function interpretarPost(conteudo) {
  let bruto;
  try {
    bruto = JSON.parse(String(conteudo == null ? '' : conteudo));
  } catch (err) {
    return { ok: false, erros: ['Envio inválido'] };
  }
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return { ok: false, erros: ['Envio inválido'] };
  return { ok: true, sub: normalizarSubmissao(bruto) };
}

// Resposta do POST: só estes campos. O Resultado traz token, WhatsApp e alertas, que nunca saem da planilha.
function respostaPublica(res) {
  return {
    ok: !!res.ok,
    erros: (res.erros || []).slice(),
    avisos: (res.avisos || []).slice(),
    itens: (res.itens || []).map((i) => ({ indice: i.indice, ok: i.ok, erros: (i.erros || []).slice(), avisos: (i.avisos || []).slice() })),
    informanteChave: res.informanteChave || null,
    avisar: (res.avisar || []).map((a) => ({ rotulo: a.rotulo, token: a.token }))
  };
}

function turmasDasLinhas(valores) {
  return linhasParaObjetos(valores)
    .filter((t) => /^\d{4}$/.test(t.ano))
    .map((t) => ({ ano: Number(t.ano), nome: t.nome || '' }))
    .sort((a, b) => a.ano - b.ano);
}

function respostaDados(estado, valoresTurmas, anoAtual) {
  return { ok: true, publico: paraPublico(estado), turmas: turmasDasLinhas(valoresTurmas), anoAtual };
}

function respostaConfirmacao(estado, token) {
  const t = String(token == null ? '' : token).trim();
  const militar = t ? estado.militares.find((m) => m.token && m.token === t) : null;
  if (!militar) return { ok: false, erro: 'Link de confirmação inválido' };
  // paraPublico já exclui nota, informadoPor, confirmadoPor e REJEITADO.
  const passagens = paraPublico(estado).passagens.filter((p) => p.chave === militar.chave);
  return { ok: true, militar: { chave: militar.chave, nomeGuerra: militar.nomeGuerra, turma: militar.turma }, passagens };
}

// Ctx das regras. `uuid` é Utilities.getUuid no Apps Script (aleatório forte).
function criarCtx(agora, anoAtual, uuid) {
  const hex = () => String(uuid()).replace(/-/g, '').toLowerCase();
  return {
    agora,
    anoAtual,
    gerarId: () => 'p_' + hex().slice(0, 12),
    gerarChave: () => 'm_' + hex().slice(0, 10),
    gerarToken: () => hex()
  };
}

// Impersonação: a chave de um militar usada em modo PROPRIO por um WhatsApp diferente do já registrado para ela.
function alertaChaveComOutroWhatsApp(estado, sub, res) {
  const inf = sub.informante || {};
  const wa = normalizarWhatsApp(inf.whatsapp);
  const chave = inf.modo === 'PROPRIO' ? inf.chave || null : null;
  if (!wa || !chave || estado.idsEnvio.indexOf(sub.idEnvio) >= 0) return null;
  const outros = estado.informantes.filter((r) => r.chave === chave && r.modo === 'PROPRIO' && normalizarWhatsApp(r.whatsapp) !== wa);
  if (!outros.length) return null;
  return { tipo: 'CHAVE_COM_OUTRO_WHATSAPP',
    detalhe: 'Militar ' + chave + ' usado em modo próprio por um WhatsApp diferente do já registrado para ele (envio ' + sub.idEnvio + ')' };
}

function processarSubmissao(estado, sub, ctx) {
  const res = aplicarSubmissao(estado, sub, ctx);
  const extra = alertaChaveComOutroWhatsApp(estado, sub, res);
  if (extra) res.alertas = res.alertas.concat([extra]);
  return res;
}

function linhaDeLog(sub, res, agora, json) {
  const s = sub || {};
  return {
    em: agora,
    idEnvio: s.idEnvio || '',
    tipo: s.tipo || '',
    resultado: res.ok ? 'OK' : 'RECUSADO: ' + (res.erros || []).join('; '),
    json: String(json == null ? '' : json).slice(0, LIMITE_CELULA)
  };
}

function linhaPorCampo(valores, campo, valor) {
  const o = linhasParaObjetos(valores).find((x) => x[campo] === String(valor));
  return o ? o._linha : null;
}

function identidadeInformante(r) {
  return [normalizarWhatsApp(r.whatsapp) || '', r.chave || '', chaveNome(r.nomeGuerra || ''), r.modo || ''].join('|');
}

// Lista de gravações (na ordem) que o Code.gs executa: {aba, tipo:'anexar'|'atualizar', linha?, objeto}.
// A linha do Log vai por último.
function planoDeGravacao(abas, res, sub, agora, json) {
  const ops = [];
  (res.militaresNovos || []).forEach((m) => ops.push({ aba: 'Militares', tipo: 'anexar', objeto: m }));
  (res.passagensNovas || []).forEach((p) => ops.push({ aba: 'Passagens', tipo: 'anexar', objeto: p }));
  (res.passagensAlteradas || []).forEach((p) => {
    const linha = linhaPorCampo(abas.Passagens, 'id', p.id);
    if (!linha) throw new Error('Passagem ' + p.id + ' não encontrada na planilha');
    ops.push({ aba: 'Passagens', tipo: 'atualizar', linha, objeto: p });
  });
  const existentes = linhasParaObjetos(abas.Informantes);
  (res.informantesAtualizados || []).forEach((r) => {
    const atual = existentes.find((x) => identidadeInformante(x) === identidadeInformante(r));
    if (atual) {
      ops.push({ aba: 'Informantes', tipo: 'atualizar', linha: atual._linha,
        objeto: Object.assign({}, r, { primeiraVez: atual.primeiraVez || agora, ultimaVez: agora }) });
    } else {
      ops.push({ aba: 'Informantes', tipo: 'anexar', objeto: Object.assign({}, r, { primeiraVez: agora, ultimaVez: agora }) });
    }
  });
  (res.alertas || []).forEach((a) => ops.push({ aba: 'Alertas', tipo: 'anexar',
    objeto: { em: agora, tipo: a.tipo, detalhe: a.detalhe, resolvido: '' } }));
  ops.push({ aba: 'Log', tipo: 'anexar', objeto: linhaDeLog(sub, res, agora, json) });
  return ops;
}

// Campos gravados pelos itens do menu Curadoria.
function alteracaoCuradoria(acao, email, agora) {
  if (acao === 'APROVAR') return { status: 'CONFIRMADO', confirmadoPor: 'CURADOR:' + email, atualizadoEm: agora };
  if (acao === 'REJEITAR') return { status: 'REJEITADO', atualizadoEm: agora };
  if (acao === 'RESOLVER') return { resolvido: 'sim — ' + email + ' em ' + agora };
  throw new Error('Ação de curadoria desconhecida: ' + acao);
}

function planoMescla(abas, manter, remover, ctx) {
  if (!manter || !remover || manter === remover) throw new Error('Selecione 2 militares diferentes');
  const estado = estadoDasAbas(abas);
  [manter, remover].forEach((k) => {
    if (!estado.militares.some((m) => m.chave === k)) throw new Error('Militar ' + k + ' não encontrado');
  });
  return mesclarMilitares(estado, manter, remover, ctx).passagensAlteradas.map((p) => {
    const linha = linhaPorCampo(abas.Passagens, 'id', p.id);
    if (!linha) throw new Error('Passagem ' + p.id + ' não encontrada na planilha');
    return { aba: 'Passagens', tipo: 'atualizar', linha, objeto: p };
  });
}

// arquivos = [{id, criado: Date}]; devolve os ids a mandar para a lixeira, mantendo os `manter` mais recentes.
function backupsParaApagar(arquivos, manter) {
  return arquivos.slice().sort((a, b) => b.criado - a.criado).slice(manter).map((a) => a.id);
}

if (typeof module !== 'undefined') module.exports = {
  CABECALHOS, LIMITE_CELULA, linhasParaObjetos, estadoDasAbas, objetoParaLinha, interpretarPost, respostaPublica,
  respostaDados, respostaConfirmacao, criarCtx, processarSubmissao, linhaDeLog, planoDeGravacao, alteracaoCuradoria,
  planoMescla, backupsParaApagar
};
