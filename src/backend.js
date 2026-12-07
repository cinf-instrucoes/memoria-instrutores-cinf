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
// json de envio recusado no Log: só o começo do corpo (o endpoint é anônimo).
const LIMITE_LOG_RECUSADO = 2000;

// Limites do endpoint anônimo, verificados antes de pegar o lock.
const LIMITES_ENVIO = { bytes: 100000, itens: 50, lista: 200, texto: 200, textoLivre: 500 };
const NOMES_CAMPO = { nomeGuerra: 'nome de guerra', funcaoOutra: 'descrição da função', nomeCompleto: 'nome completo', texto: 'texto', nome: 'nome' };
const CAMPOS_TEXTO_LIVRE = ['nomeCompleto', 'texto'];

// Injeção de fórmula: texto vindo de fora que começa com = + - @ tab ou CR seria interpretado pelo Sheets.
// Ao gravar, prefixamos um apóstrofo (marca de "texto" do Sheets) e a célula ainda recebe o formato texto ('@').
// Também prefixamos texto que já começa com apóstrofo, para a volta ser sem perda. Na leitura, um apóstrofo
// inicial seguido de um desses caracteres é removido. Se o Sheets consumir o apóstrofo ao gravar, a leitura
// continua correta (o valor vem sem ele e não é alterado).
const INICIO_PERIGOSO = /^['=+\-@\t\r]/;

function neutralizarCelula(v) {
  return typeof v === 'string' && INICIO_PERIGOSO.test(v) ? "'" + v : v;
}

function desneutralizarTexto(t) {
  return t.charAt(0) === "'" && INICIO_PERIGOSO.test(t.slice(1)) ? t.slice(1) : t;
}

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
    campos.forEach((campo, j) => { if (campo) o[campo] = desneutralizarTexto(textoDaCelula(linha[j]).trim()); });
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
    if (Array.isArray(v)) return neutralizarCelula(v.join(SEPARADOR_GRAVACAO[campo] || '/'));
    return neutralizarCelula(v);
  });
}

// Primeiro problema de tamanho encontrado (texto em pt-BR) ou null.
function excessoNoEnvio(v, campo) {
  if (typeof v === 'string') {
    const max = CAMPOS_TEXTO_LIVRE.indexOf(campo) >= 0 ? LIMITES_ENVIO.textoLivre : LIMITES_ENVIO.texto;
    return v.length > max ? 'O campo "' + (NOMES_CAMPO[campo] || 'de texto') + '" é longo demais (máximo ' + max + ' caracteres).' : null;
  }
  if (Array.isArray(v)) {
    if (campo === 'itens' && v.length > LIMITES_ENVIO.itens) return 'Envie no máximo ' + LIMITES_ENVIO.itens + ' itens por vez.';
    if (v.length > LIMITES_ENVIO.lista) return 'A lista ' + campo + ' é longa demais (máximo ' + LIMITES_ENVIO.lista + ').';
    for (let i = 0; i < v.length; i++) { const e = excessoNoEnvio(v[i], campo); if (e) return e; }
    return null;
  }
  if (v && typeof v === 'object') {
    const ks = Object.keys(v);
    for (let i = 0; i < ks.length; i++) { const e = excessoNoEnvio(v[ks[i]], ks[i]); if (e) return e; }
  }
  return null;
}

function resumoDoEnvio(bruto) {
  const curto = (x) => (typeof x === 'string' ? x.slice(0, LIMITES_ENVIO.texto) : '');
  return { idEnvio: curto(bruto.idEnvio), tipo: curto(bruto.tipo) };
}

function interpretarPost(conteudo) {
  const texto = String(conteudo == null ? '' : conteudo);
  if (texto.length > LIMITES_ENVIO.bytes) return { ok: false, erros: ['Envio grande demais.'] };
  let bruto;
  try {
    bruto = JSON.parse(texto);
  } catch (err) {
    return { ok: false, erros: ['Envio inválido'] };
  }
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return { ok: false, erros: ['Envio inválido'] };
  const excesso = excessoNoEnvio(bruto, '');
  if (excesso) return { ok: false, erros: [excesso], resumo: resumoDoEnvio(bruto) };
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
    // Sempre vazio: quem preenche avisa os colegas com o link geral do site. Devolver tokens só de quem é novo
    // revelaria quem já tinha sido lembrado por outra pessoa.
    avisar: []
  };
}

function turmasDasLinhas(valores) {
  return linhasParaObjetos(valores)
    .filter((t) => /^\d{4}$/.test(t.ano))
    .map((t) => ({ ano: Number(t.ano), nome: t.nome || '' }))
    .sort((a, b) => a.ano - b.ano);
}

// GET público (?acao=basico): só o que o formulário precisa. Nada do registro.
function respostaBasico(valoresTurmas, anoAtual) {
  return { ok: true, turmas: turmasDasLinhas(valoresTurmas), anoAtual };
}

// Recusa do ?acao=dados: a mesma para chave ausente, errada ou não configurada (não indica se existe chave).
function respostaAcessoRestrito() {
  return { ok: false, erro: 'Acesso restrito' };
}

// A chave do gestor (Script Property CHAVE_GESTOR) confere? Sem chave guardada (ou vazia), ninguém entra.
function chaveGestorValida(informada, guardada) {
  if (typeof guardada !== 'string' || guardada.trim() === '') return false;
  return typeof informada === 'string' && informada === guardada;
}

// Nova chave do gestor: hexadecimal de um UUID aleatório (Utilities.getUuid no Apps Script), 32 caracteres.
function novaChaveGestor(uuid) {
  const k = String(uuid()).replace(/-/g, '').toLowerCase();
  if (!/^[0-9a-f]{24,}$/.test(k)) throw new Error('Não foi possível gerar a chave do gestor');
  return k;
}

const URL_GESTOR = 'https://cinf-instrucoes.github.io/memoria-instrutores-cinf/#gestor/';

function linkGestor(chave) {
  return URL_GESTOR + encodeURIComponent(chave);
}

// Só para o painel do gestor (o Code.gs confere a chave antes).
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

// WhatsApp normalizado de um envio aceito no Log (o json gravado é o corpo original), ou null.
function whatsappDoEnvio(valoresLog, idEnvio) {
  if (!valoresLog || !idEnvio) return null;
  const linha = linhasParaObjetos(valoresLog).find((l) => l.idEnvio === idEnvio && envioAceito(l.resultado));
  if (!linha) return null;
  try {
    const corpo = JSON.parse(linha.json);
    return normalizarWhatsApp(corpo && corpo.informante && corpo.informante.whatsapp);
  } catch (err) {
    return null;
  }
}

// valoresLog (opcional): a aba Log, para o reenvio de um idEnvio já gravado devolver a chave a quem o mandou.
function processarSubmissao(estado, sub, ctx, valoresLog) {
  if (sub && estado.idsEnvio.indexOf(sub.idEnvio) >= 0 && valoresLog) {
    const wa = whatsappDoEnvio(valoresLog, sub.idEnvio);
    const mapa = {};
    if (wa) mapa[sub.idEnvio] = wa;
    estado = Object.assign({}, estado, { whatsappDosEnvios: mapa });
  }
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
    json: String(json == null ? '' : json).slice(0, res.ok ? LIMITE_CELULA : LIMITE_LOG_RECUSADO)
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

// Mescla + troca das referências à chave removida: informado_por, corroborado_por (sem duplicata e sem
// o militar corroborando a própria passagem) e Informantes.chave. O status não é rebaixado.
function planoMescla(abas, manter, remover, ctx) {
  if (!manter || !remover || manter === remover) throw new Error('Selecione 2 militares diferentes');
  const estado = estadoDasAbas(abas);
  [manter, remover].forEach((k) => {
    if (!estado.militares.some((m) => m.chave === k)) throw new Error('Militar ' + k + ' não encontrado');
  });
  const alteradas = new Map();
  mesclarMilitares(estado, manter, remover, ctx).passagensAlteradas.forEach((p) => alteradas.set(p.id, p));
  estado.passagens.forEach((orig) => {
    const atual = alteradas.get(orig.id) || orig;
    const informadoPor = atual.informadoPor === remover ? manter : atual.informadoPor;
    const corroboradoPor = [];
    atual.corroboradoPor.forEach((id) => {
      const k = id === remover ? manter : id;
      if (k === atual.chave || k === informadoPor || corroboradoPor.indexOf(k) >= 0) return;
      corroboradoPor.push(k);
    });
    if (informadoPor === atual.informadoPor && corroboradoPor.join(';') === atual.corroboradoPor.join(';')) return;
    alteradas.set(orig.id, Object.assign({}, atual, { informadoPor, corroboradoPor, atualizadoEm: ctx.agora }));
  });
  const ops = Array.from(alteradas.values()).map((p) => {
    const linha = linhaPorCampo(abas.Passagens, 'id', p.id);
    if (!linha) throw new Error('Passagem ' + p.id + ' não encontrada na planilha');
    return { aba: 'Passagens', tipo: 'atualizar', linha, objeto: p };
  });
  linhasParaObjetos(abas.Informantes).filter((r) => r.chave === remover).forEach((r) => {
    ops.push({ aba: 'Informantes', tipo: 'atualizar', linha: r._linha, objeto: { chave: manter } });
  });
  return ops;
}

// arquivos = [{id, nome, criado: Date}]; devolve os ids a mandar para a lixeira, mantendo os `manter` mais
// recentes. Com `prefixo`, só considera arquivos cujo nome começa com ele (nunca toca outros arquivos da pasta).
function backupsParaApagar(arquivos, manter, prefixo) {
  return arquivos.filter((a) => !prefixo || String(a.nome || '').indexOf(prefixo) === 0)
    .sort((a, b) => b.criado - a.criado).slice(manter).map((a) => a.id);
}

if (typeof module !== 'undefined') module.exports = {
  CABECALHOS, LIMITE_CELULA, LIMITE_LOG_RECUSADO, LIMITES_ENVIO, linhasParaObjetos, estadoDasAbas, objetoParaLinha, interpretarPost, respostaPublica,
  respostaDados, respostaBasico, respostaAcessoRestrito, chaveGestorValida, novaChaveGestor, linkGestor, respostaConfirmacao, criarCtx, processarSubmissao, linhaDeLog, planoDeGravacao, alteracaoCuradoria,
  planoMescla, backupsParaApagar
};
