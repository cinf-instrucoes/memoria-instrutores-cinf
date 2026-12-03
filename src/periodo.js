// Período -> anos, lacunas e frase de revisão. Depende de core.js.
if (typeof require === 'function' && typeof module !== 'undefined') { Object.assign(globalThis, require('./core.js')); }

function periodoParaAnos(p) {
  const prox = p.anoPromocao === null || p.anoPromocao === undefined ? null : postoSeguinte(p.postoInicial);
  const anos = [];
  for (let ano = p.chegada; ano <= p.saida; ano++) {
    let postos;
    if (prox === null || ano < p.anoPromocao) postos = [p.postoInicial];
    else if (ano === p.anoPromocao) postos = [p.postoInicial, prox];
    else postos = [prox];
    const r = { ano, postos, funcoes: [p.funcao] };
    if (p.funcaoOutra !== undefined && p.funcaoOutra !== null) r.funcaoOutra = p.funcaoOutra;
    anos.push(r);
  }
  return anos;
}

function validarPeriodo(p, anoAtual) {
  const erros = [];
  const avisos = [];
  if (p.saida < p.chegada) erros.push('A saída não pode ser antes da chegada.');
  if (p.chegada < CONFIG.ANO_INICIAL || p.saida < CONFIG.ANO_INICIAL || p.chegada > anoAtual || p.saida > anoAtual) {
    erros.push('Os anos devem estar entre ' + CONFIG.ANO_INICIAL + ' e ' + anoAtual + '.');
  }
  if (p.anoPromocao !== null && p.anoPromocao !== undefined) {
    if (p.anoPromocao < p.chegada || p.anoPromocao > p.saida) erros.push('O ano da promoção deve estar dentro do período.');
    if (postoSeguinte(p.postoInicial) === null) erros.push('Não há promoção a partir de ' + p.postoInicial + '.');
  }
  const n = p.saida - p.chegada + 1;
  if (n > CONFIG.PERIODO_AVISO_ANOS) avisos.push('Período de ' + n + ' anos: confira.');
  return { erros, avisos };
}

function lacunasCurtas(anos) {
  const s = new Set(anos);
  if (anos.length === 0) return [];
  const lacunas = [];
  for (let a = Math.min(...anos) + 1; a < Math.max(...anos); a++) {
    if (!s.has(a) && s.has(a - 1) && s.has(a + 1)) lacunas.push(a);
  }
  return lacunas;
}

function listaAnos(anos) {
  if (anos.length <= 1) return String(anos[0]);
  return anos.slice(0, -1).join(', ') + ' e ' + anos[anos.length - 1];
}

function fraseRevisao(anos, turma) {
  const ord = anos.slice().sort((a, b) => a.ano - b.ano);
  const nomeFuncao = (a, f) => (f === 'OUTRA' && a.funcaoOutra ? a.funcaoOutra : (FUNCOES[f] || f));
  const texto = a => a.postos.join('/') + ', ' + a.funcoes.map(f => nomeFuncao(a, f)).join(' e ');
  const grupos = [];
  for (const a of ord) {
    const t = texto(a);
    const g = grupos[grupos.length - 1];
    if (g && g.texto === t && g.anos[g.anos.length - 1] === a.ano - 1) g.anos.push(a.ano);
    else grupos.push({ texto: t, anos: [a.ano] });
  }
  const corpo = grupos.map(g => g.texto + ', em ' + listaAnos(g.anos)).join('; ');
  return corpo + '. ' + (turma === null || turma === undefined ? 'Turma não informada.' : 'Turma ' + turma + '.');
}

if (typeof module !== 'undefined') module.exports = { periodoParaAnos, validarPeriodo, lacunasCurtas, fraseRevisao };
