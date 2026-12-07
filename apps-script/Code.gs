// Casca do Apps Script sobre a planilha "Memória Instrutores C Inf".
// Toda a lógica fica em src/*.js (copiados para cá por `npm run build:gas`); aqui só se lê e grava a planilha.
// Funções auxiliares terminam com "_" (privadas no Apps Script e sem colisão com os nomes de src/).

const CHAVE_CACHE_DADOS_ = 'dados';
const SEGUNDOS_CACHE_DADOS_ = 300;
const PASTA_BACKUP_ = 'Backups Memória C Inf';
const PREFIXO_BACKUP_ = 'Backup Memória C Inf — ';
const COPIAS_BACKUP_ = 30;
const FUSO_ = 'America/Sao_Paulo';
const ESPERA_LOCK_MS_ = 20000;

// ---------- Acesso à planilha ----------

// Web App e gatilhos: a planilha de PLANILHA_ID (se definida) ou a vinculada. O menu usa sempre
// SpreadsheetApp.getActiveSpreadsheet(), que é onde o curador fez a seleção.
function planilha_() {
  const id = PropertiesService.getScriptProperties().getProperty('PLANILHA_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function aba_(nome, ss) {
  const a = (ss || planilha_()).getSheetByName(nome);
  if (!a) throw new Error('Aba ' + nome + ' não encontrada');
  return a;
}

function lerAbas_(ss) {
  const abas = {};
  Object.keys(CABECALHOS).forEach((nome) => { abas[nome] = aba_(nome, ss).getDataRange().getValues(); });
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
// Toda gravação passa por objetoParaLinha (neutraliza fórmulas) e por células em formato texto ('@').
function executarPlano_(plano, ss) {
  const cabs = {};
  const anexos = {};
  const ordem = [];
  const aba = (nome) => aba_(nome, ss);
  const cab = (nome) => { if (!cabs[nome]) cabs[nome] = cabecalho_(aba(nome)); return cabs[nome]; };
  plano.forEach((op) => {
    const c = cab(op.aba);
    if (op.tipo === 'atualizar') {
      const faixa = aba(op.aba).getRange(op.linha, 1, 1, c.length);
      faixa.setNumberFormat('@').setValues([objetoParaLinha(c, op.objeto, faixa.getValues()[0])]);
    } else {
      if (!anexos[op.aba]) { anexos[op.aba] = []; ordem.push(op.aba); }
      anexos[op.aba].push(objetoParaLinha(c, op.objeto, null));
    }
  });
  ordem.forEach((nome) => {
    const a = aba(nome);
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

// Log fora do lock (só quando o lock não foi obtido): mesmo caminho de gravação neutralizado e em texto.
function logarSemLock_(sub, res, agora, json) {
  executarPlano_([{ aba: 'Log', tipo: 'anexar', objeto: linhaDeLog(sub, res, agora, json) }]);
}

// Lock para o menu; se a planilha estiver ocupada, avisa e devolve null.
function travarMenu_() {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(ESPERA_LOCK_MS_);
    return lock;
  } catch (err) {
    SpreadsheetApp.getUi().alert('A planilha está ocupada gravando outro envio. Tente de novo em alguns segundos.');
    return null;
  }
}

// ---------- Web App ----------

// Chave do painel do gestor: só em Script Properties (CHAVE_GESTOR), nunca no repositório nem no registro de execução.
function chaveGestor_() {
  return PropertiesService.getScriptProperties().getProperty('CHAVE_GESTOR');
}

function definirNovaChaveGestor_() {
  const chave = novaChaveGestor(() => Utilities.getUuid());
  PropertiesService.getScriptProperties().setProperty('CHAVE_GESTOR', chave);
  invalidarCache_();
  return chave;
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.acao === 'dados') {
      // A chave é conferida antes de qualquer leitura (inclusive do cache).
      if (!chaveGestorValida(p.chave, chaveGestor_())) return json_(respostaAcessoRestrito());
      const cache = CacheService.getScriptCache();
      const guardado = cache.get(CHAVE_CACHE_DADOS_);
      if (guardado) return json_(guardado);
      const texto = JSON.stringify(respostaDados(lerEstado_(), aba_('Turmas').getDataRange().getValues(), anoAtual_()));
      try { cache.put(CHAVE_CACHE_DADOS_, texto, SEGUNDOS_CACHE_DADOS_); } catch (err) { /* acima de 100 KB: sem cache */ }
      return json_(texto);
    }
    if (p.acao === 'basico') return json_(respostaBasico(aba_('Turmas').getDataRange().getValues(), anoAtual_()));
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
  const sub = pedido.ok ? pedido.sub : pedido.resumo || {};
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
      res = processarSubmissao(estadoDasAbas(abas), sub, novoCtx_(agora), abas.Log);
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
    .addItem('Mostrar link do gestor', 'curadoriaMostrarLinkGestor')
    .addItem('Trocar chave do gestor', 'curadoriaTrocarChaveGestor')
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
  const a = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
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
  const lock = travarMenu_();
  if (!lock) return;
  try {
    const campos = alteracaoCuradoria(acao, emailCurador_(), new Date().toISOString());
    executarPlano_(linhas.map((linha) => ({ aba: nomeAba, tipo: 'atualizar', linha, objeto: campos })),
      SpreadsheetApp.getActiveSpreadsheet());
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
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const a = aba_('Militares', ss);
  const objs = linhasParaObjetos([cabecalho_(a)].concat(linhas.map((l) => a.getRange(l, 1, 1, a.getLastColumn()).getValues()[0])));
  const manter = objs[0];
  const remover = objs[1];
  const ok = ui.alert('Mesclar militares',
    'Manter ' + manter.nomeGuerra + ' (' + manter.chave + ') e mover para ele as passagens de ' +
    remover.nomeGuerra + ' (' + remover.chave + ')?', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  const lock = travarMenu_();
  if (!lock) return;
  let n;
  try {
    const plano = planoMescla(lerAbas_(ss), manter.chave, remover.chave, novoCtx_(new Date().toISOString()));
    executarPlano_(plano, ss);
    invalidarCache_();
    n = plano.length;
  } finally {
    lock.releaseLock();
  }
  ui.alert('Mescla feita: ' + n + ' linha(s) atualizada(s), incluindo as referências a ' + remover.chave +
    '. A linha de ' + remover.chave + ' continua na aba Militares, sem passagens (não aparece no site).');
}

// ---------- Link do gestor ----------

// Mostra o link do painel do gestor; se ainda não há chave, cria uma.
function curadoriaMostrarLinkGestor() {
  const atual = chaveGestor_();
  const chave = chaveGestorValida(atual, atual) ? atual : definirNovaChaveGestor_();
  mostrar_('Link do painel do gestor (não divulgue):\n\n' + linkGestor(chave) +
    '\n\nQuem tiver este link vê o registro completo. Para cancelar o link, use Curadoria > Trocar chave do gestor.');
}

// Troca a chave: o link antigo deixa de funcionar na hora.
function curadoriaTrocarChaveGestor() {
  try {
    const ui = SpreadsheetApp.getUi();
    const ok = ui.alert('Trocar chave do gestor', 'O link atual do painel do gestor vai parar de funcionar. Continuar?', ui.ButtonSet.YES_NO);
    if (ok !== ui.Button.YES) return;
  } catch (e) { /* sem interface (rodando pelo editor): segue sem perguntar */ }
  const chave = definirNovaChaveGestor_();
  mostrar_('Chave trocada. O link antigo não funciona mais. Novo link do painel do gestor (não divulgue):\n\n' + linkGestor(chave));
}

// ---------- Implantação e backup ----------

// Cria as abas que faltam com os cabeçalhos exatos, congela a linha 1 e formata as colunas como texto.
// Não apaga nada; só avisa se uma aba existente não tiver alguma coluna.
function prepararPlanilha() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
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
  mostrar_(faltando.length ? 'Colunas faltando: ' + faltando.join(', ') : 'Planilha pronta.');
}

// Alerta na planilha quando há interface; rodando pelo editor (sem UI), vai para o registro de execução.
function mostrar_(msg) {
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
}

// Só o dono da planilha (cinf.instrucoes@gmail.com) instala o gatilho: ele roda com a conta de quem instala.
function instalarGatilhoBackup() {
  const ui = { alert: mostrar_ };
  const dono = SpreadsheetApp.getActiveSpreadsheet().getOwner();
  const emailDono = dono ? String(dono.getEmail() || '').toLowerCase() : '';
  const efetivo = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  if (!emailDono || efetivo !== emailDono) {
    ui.alert('Só o dono da planilha pode instalar o backup diário. Entre com a conta ' +
      (emailDono || 'cinf.instrucoes@gmail.com') + ' e tente de novo.');
    return;
  }
  const existe = ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === 'criarBackupDiario');
  if (!existe) ScriptApp.newTrigger('criarBackupDiario').timeBased().everyDays(1).atHour(3).inTimezone(FUSO_).create();
  ui.alert(existe ? 'O backup diário já estava instalado.' : 'Backup diário instalado (por volta das 3h).');
}

function pastaBackup_() {
  const it = DriveApp.getFoldersByName(PASTA_BACKUP_);
  return it.hasNext() ? it.next() : DriveApp.createFolder(PASTA_BACKUP_);
}

// Copia a planilha para a pasta de backups e manda para a lixeira as cópias além das 30 mais recentes.
// Só arquivos cujo nome começa com PREFIXO_BACKUP_ são considerados; nada é apagado em definitivo.
function criarBackupDiario() {
  const ss = planilha_();
  const pasta = pastaBackup_();
  DriveApp.getFileById(ss.getId()).makeCopy(PREFIXO_BACKUP_ + Utilities.formatDate(new Date(), FUSO_, 'yyyy-MM-dd HH:mm'), pasta);
  const arquivos = [];
  const it = pasta.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    arquivos.push({ id: f.getId(), nome: f.getName(), criado: f.getDateCreated() });
  }
  backupsParaApagar(arquivos, COPIAS_BACKUP_, PREFIXO_BACKUP_).forEach((id) => DriveApp.getFileById(id).setTrashed(true));
}
