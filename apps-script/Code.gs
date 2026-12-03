// Casca do Apps Script sobre a planilha "Memória Instrutores C Inf".
// Toda a lógica fica em src/*.js (copiados para cá por `npm run build:gas`); aqui só se lê e grava a planilha.
// Funções auxiliares terminam com "_" (privadas no Apps Script e sem colisão com os nomes de src/).

const CHAVE_CACHE_DADOS_ = 'dados';
const SEGUNDOS_CACHE_DADOS_ = 300;
const PASTA_BACKUP_ = 'Backups Memória C Inf';
const COPIAS_BACKUP_ = 30;
const FUSO_ = 'America/Sao_Paulo';
const ESPERA_LOCK_MS_ = 20000;

// ---------- Acesso à planilha ----------

function planilha_() {
  const id = PropertiesService.getScriptProperties().getProperty('PLANILHA_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function aba_(nome) {
  const a = planilha_().getSheetByName(nome);
  if (!a) throw new Error('Aba ' + nome + ' não encontrada');
  return a;
}

function lerAbas_() {
  const abas = {};
  Object.keys(CABECALHOS).forEach((nome) => { abas[nome] = aba_(nome).getDataRange().getValues(); });
  return abas;
}

function lerEstado_() {
  return estadoDasAbas(lerAbas_());
}

function cabecalho_(aba) {
  return aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
}

// Executa um plano de gravação ({aba, tipo, linha?, objeto}[]). Atualizações são imediatas; anexos são
// agrupados por aba e gravados em bloco, na ordem em que as abas aparecem no plano (o Log vem por último).
function executarPlano_(plano) {
  const cabs = {};
  const anexos = {};
  const ordem = [];
  const cab = (nome) => { if (!cabs[nome]) cabs[nome] = cabecalho_(aba_(nome)); return cabs[nome]; };
  plano.forEach((op) => {
    const c = cab(op.aba);
    if (op.tipo === 'atualizar') {
      const faixa = aba_(op.aba).getRange(op.linha, 1, 1, c.length);
      faixa.setNumberFormat('@').setValues([objetoParaLinha(c, op.objeto, faixa.getValues()[0])]);
    } else {
      if (!anexos[op.aba]) { anexos[op.aba] = []; ordem.push(op.aba); }
      anexos[op.aba].push(objetoParaLinha(c, op.objeto, null));
    }
  });
  ordem.forEach((nome) => {
    const a = aba_(nome);
    const linhas = anexos[nome];
    a.getRange(a.getLastRow() + 1, 1, linhas.length, cab(nome).length).setNumberFormat('@').setValues(linhas);
  });
}

function invalidarCache_() {
  CacheService.getScriptCache().remove(CHAVE_CACHE_DADOS_);
}

function anoAtual_() {
  return Number(Utilities.formatDate(new Date(), FUSO_, 'yyyy'));
}

function novoCtx_(agora) {
  return criarCtx(agora, anoAtual_(), () => Utilities.getUuid());
}

function json_(obj) {
  return ContentService.createTextOutput(typeof obj === 'string' ? obj : JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// Log fora do lock (só quando o lock não foi obtido): appendRow é atômico.
function logarSemLock_(sub, res, agora, json) {
  const a = aba_('Log');
  a.appendRow(objetoParaLinha(cabecalho_(a), linhaDeLog(sub, res, agora, json), null));
}

// ---------- Web App ----------

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.acao === 'dados') {
      const cache = CacheService.getScriptCache();
      const guardado = cache.get(CHAVE_CACHE_DADOS_);
      if (guardado) return json_(guardado);
      const texto = JSON.stringify(respostaDados(lerEstado_(), aba_('Turmas').getDataRange().getValues(), anoAtual_()));
      try { cache.put(CHAVE_CACHE_DADOS_, texto, SEGUNDOS_CACHE_DADOS_); } catch (err) { /* acima de 100 KB: sem cache */ }
      return json_(texto);
    }
    if (p.acao === 'confirmacao') return json_(respostaConfirmacao(lerEstado_(), p.token));
    return json_({ ok: false, erro: 'Ação desconhecida' });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, erro: 'Erro interno; tente de novo em instantes' });
  }
}

function doPost(e) {
  const conteudo = e && e.postData ? e.postData.contents : '';
  const agora = new Date().toISOString();
  const pedido = interpretarPost(conteudo);
  const sub = pedido.ok ? pedido.sub : {};
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(ESPERA_LOCK_MS_);
  } catch (err) {
    const ocupado = { ok: false, erros: ['O sistema está ocupado. Tente de novo em instantes.'] };
    try { logarSemLock_(sub, ocupado, agora, conteudo); } catch (e2) { console.error(e2); }
    return json_(respostaPublica(ocupado));
  }
  let res;
  try {
    let plano;
    if (!pedido.ok) {
      res = { ok: false, erros: pedido.erros };
      plano = [{ aba: 'Log', tipo: 'anexar', objeto: linhaDeLog(sub, res, agora, conteudo) }];
    } else {
      const abas = lerAbas_();
      res = processarSubmissao(estadoDasAbas(abas), sub, novoCtx_(agora));
      plano = planoDeGravacao(abas, res, sub, agora, conteudo);
    }
    executarPlano_(plano);
    invalidarCache_();
  } catch (err) {
    console.error(err);
    res = { ok: false, erros: ['Erro interno; tente de novo em instantes'] };
    try {
      executarPlano_([{ aba: 'Log', tipo: 'anexar',
        objeto: Object.assign(linhaDeLog(sub, res, agora, conteudo), { resultado: 'ERRO: ' + (err && err.message) }) }]);
    } catch (e2) { console.error(e2); }
    invalidarCache_();
  } finally {
    lock.releaseLock();
  }
  return json_(respostaPublica(res));
}

// ---------- Menu Curadoria ----------

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Curadoria')
    .addItem('Aprovar linhas selecionadas', 'curadoriaAprovar')
    .addItem('Rejeitar linhas selecionadas', 'curadoriaRejeitar')
    .addItem('Mesclar 2 militares selecionados', 'curadoriaMesclar')
    .addItem('Marcar alerta como resolvido', 'curadoriaResolverAlerta')
    .addSeparator()
    .addItem('Preparar planilha (abas e cabeçalhos)', 'prepararPlanilha')
    .addItem('Instalar backup diário', 'instalarGatilhoBackup')
    .addToUi();
}

function emailCurador_() {
  return Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || 'desconhecido';
}

// Linhas selecionadas (em ordem de seleção, sem o cabeçalho) na aba `nome`; null se a aba ativa for outra.
function linhasSelecionadas_(nome) {
  const ss = planilha_();
  const a = ss.getActiveSheet();
  if (a.getName() !== nome) {
    SpreadsheetApp.getUi().alert('Selecione as linhas na aba ' + nome + '.');
    return null;
  }
  const linhas = [];
  a.getActiveRangeList().getRanges().forEach((r) => {
    for (let i = r.getRow(); i < r.getRow() + r.getNumRows(); i++) {
      if (i > 1 && linhas.indexOf(i) < 0 && i <= a.getLastRow()) linhas.push(i);
    }
  });
  if (!linhas.length) SpreadsheetApp.getUi().alert('Nenhuma linha de dados selecionada.');
  return linhas.length ? linhas : null;
}

function alterarLinhas_(nomeAba, acao, rotulo) {
  const linhas = linhasSelecionadas_(nomeAba);
  if (!linhas) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(ESPERA_LOCK_MS_);
  try {
    const campos = alteracaoCuradoria(acao, emailCurador_(), new Date().toISOString());
    executarPlano_(linhas.map((linha) => ({ aba: nomeAba, tipo: 'atualizar', linha, objeto: campos })));
    invalidarCache_();
  } finally {
    lock.releaseLock();
  }
  SpreadsheetApp.getUi().alert(linhas.length + ' linha(s) ' + rotulo + '.');
}

function curadoriaAprovar() { alterarLinhas_('Passagens', 'APROVAR', 'aprovada(s)'); }
function curadoriaRejeitar() { alterarLinhas_('Passagens', 'REJEITAR', 'rejeitada(s)'); }
function curadoriaResolverAlerta() { alterarLinhas_('Alertas', 'RESOLVER', 'marcada(s) como resolvida(s)'); }

function curadoriaMesclar() {
  const ui = SpreadsheetApp.getUi();
  const linhas = linhasSelecionadas_('Militares');
  if (!linhas) return;
  if (linhas.length !== 2) { ui.alert('Selecione exatamente 2 linhas de militares (a primeira é mantida).'); return; }
  const a = aba_('Militares');
  const objs = linhasParaObjetos([cabecalho_(a)].concat(linhas.map((l) => a.getRange(l, 1, 1, a.getLastColumn()).getValues()[0])));
  const manter = objs[0];
  const remover = objs[1];
  const ok = ui.alert('Mesclar militares',
    'Manter ' + manter.nomeGuerra + ' (' + manter.chave + ') e mover para ele as passagens de ' +
    remover.nomeGuerra + ' (' + remover.chave + ')?', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(ESPERA_LOCK_MS_);
  let n;
  try {
    const plano = planoMescla(lerAbas_(), manter.chave, remover.chave, novoCtx_(new Date().toISOString()));
    executarPlano_(plano);
    invalidarCache_();
    n = plano.length;
  } finally {
    lock.releaseLock();
  }
  ui.alert('Mescla feita: ' + n + ' passagem(ns) atualizada(s). A linha de ' + remover.chave +
    ' continua na aba Militares, sem passagens (não aparece no site).');
}

// ---------- Implantação e backup ----------

// Cria as abas que faltam com os cabeçalhos exatos, congela a linha 1 e formata as colunas como texto.
// Não apaga nada; só avisa se uma aba existente não tiver alguma coluna.
function prepararPlanilha() {
  const ss = planilha_();
  const faltando = [];
  Object.keys(CABECALHOS).forEach((nome) => {
    const a = ss.getSheetByName(nome) || ss.insertSheet(nome);
    const cab = CABECALHOS[nome];
    if (a.getLastRow() === 0) a.getRange(1, 1, 1, cab.length).setValues([cab]);
    const presentes = cabecalho_(a).map((h) => String(h).trim().toLowerCase());
    cab.forEach((h) => { if (presentes.indexOf(h) < 0) faltando.push(nome + '.' + h); });
    a.setFrozenRows(1);
    a.getRange(2, 1, a.getMaxRows() - 1, a.getMaxColumns()).setNumberFormat('@');
  });
  SpreadsheetApp.getUi().alert(faltando.length ? 'Colunas faltando: ' + faltando.join(', ') : 'Planilha pronta.');
}

function instalarGatilhoBackup() {
  const existe = ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === 'criarBackupDiario');
  if (!existe) ScriptApp.newTrigger('criarBackupDiario').timeBased().everyDays(1).atHour(3).inTimezone(FUSO_).create();
  SpreadsheetApp.getUi().alert(existe ? 'O backup diário já estava instalado.' : 'Backup diário instalado (por volta das 3h).');
}

function pastaBackup_() {
  const it = DriveApp.getFoldersByName(PASTA_BACKUP_);
  return it.hasNext() ? it.next() : DriveApp.createFolder(PASTA_BACKUP_);
}

// Copia a planilha para a pasta de backups e manda para a lixeira as cópias além das 30 mais recentes.
function criarBackupDiario() {
  const ss = planilha_();
  const pasta = pastaBackup_();
  DriveApp.getFileById(ss.getId()).makeCopy(ss.getName() + ' — backup ' + Utilities.formatDate(new Date(), FUSO_, 'yyyy-MM-dd HH:mm'), pasta);
  const arquivos = [];
  const it = pasta.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    arquivos.push({ id: f.getId(), criado: f.getDateCreated() });
  }
  backupsParaApagar(arquivos, COPIAS_BACKUP_).forEach((id) => DriveApp.getFileById(id).setTrashed(true));
}
