if (typeof require === 'function' && typeof module !== 'undefined') { Object.assign(globalThis, require('./core.js')); }

const PRIORIDADE = ['CMT', 'QEMA2', 'OUTRA', 'INSTRUTOR'];

function pessoaDe(passagem, militar) {
  return {
    passagemId: passagem.id,
    chave: passagem.chave,
    rotulo: rotulo(passagem.postos, militar.nomeGuerra, militar.turma),
    status: passagem.status,
    rotuloStatus: ROTULOS_STATUS[passagem.status],
    autodeclarado: passagem.autodeclarado,
    nCorroboracoes: passagem.nCorroboracoes
  };
}

function mapaMilitares(publico) {
  const m = new Map();
  publico.militares.forEach((x) => m.set(x.chave, x));
  return m;
}

function montarQuadro(publico, anoInicial, anoAtual) {
  const militares = mapaMilitares(publico);
  const quadro = [];
  for (let ano = anoAtual; ano >= anoInicial; ano--) {
    const listas = { CMT: [], QEMA2: [], OUTRA: [], INSTRUTOR: [] };
    const aConfirmar = [];
    const jaNaLista = new Set();
    const doAno = publico.passagens.filter((p) => p.ano === ano && militares.has(p.chave));
    doAno.filter((p) => p.status === 'PENDENTE' || p.status === 'DIVERGENTE')
      .forEach((p) => aConfirmar.push(pessoaDe(p, militares.get(p.chave))));
    // Por prioridade: quem tem Cmt entra como Cmt, mesmo que também seja instrutor.
    PRIORIDADE.forEach((funcao) => {
      doAno.filter((p) => p.status === 'CONFIRMADO' && p.funcoes.includes(funcao)).forEach((p) => {
        if (jaNaLista.has(p.chave)) return;
        jaNaLista.add(p.chave);
        listas[funcao].push(pessoaDe(p, militares.get(p.chave)));
      });
    });
    const lacunas = [];
    if (listas.CMT.length === 0) lacunas.push('CMT');
    if (listas.QEMA2.length === 0) lacunas.push('QEMA2');
    if (listas.INSTRUTOR.length === 0) lacunas.push('INSTRUTORES');
    const alertas = [];
    if (listas.CMT.length > 1) alertas.push(listas.CMT.length + ' Cmt do Curso registrados em ' + ano);
    if (listas.QEMA2.length > 1) alertas.push(listas.QEMA2.length + ' QEMA 2 registrados em ' + ano);
    quadro.push({ ano, cmt: listas.CMT, qema2: listas.QEMA2, instrutores: listas.INSTRUTOR, outros: listas.OUTRA, aConfirmar, lacunas, alertas });
  }
  return quadro;
}

function resumoAno(quadro, ano) {
  const a = quadro.find((x) => x.ano === ano);
  if (!a || (a.cmt.length + a.qema2.length + a.instrutores.length + a.outros.length === 0)) {
    return 'Ninguém registrado ainda em ' + ano + '.';
  }
  const nomes = (lista, vazio) => lista.length ? lista.map((p) => p.rotulo.replace(/ \(T \d+\)$/, '')).join(' e ') : vazio;
  const n = a.instrutores.length + a.outros.length;
  return 'Em ' + ano + ': Cmt ' + nomes(a.cmt, 'não registrado') + ', QEMA 2 ' + nomes(a.qema2, 'não registrado') +
    ', ' + n + (n === 1 ? ' instrutor.' : ' instrutores.');
}

function sugerirParaAno(nome, ano, publico) {
  const alvo = chaveNome(nome);
  const achados = [];
  publico.militares.forEach((m) => {
    if (!parecidos(nome, m.nomeGuerra)) return;
    const anos = publico.passagens.filter((p) => p.chave === m.chave).map((p) => p.ano);
    if (!anos.some((a) => Math.abs(a - ano) <= 1)) return;
    const unicos = [...new Set(anos)].sort((x, y) => x - y);
    const passagem = publico.passagens.find((p) => p.chave === m.chave);
    achados.push({ exato: chaveNome(m.nomeGuerra) === alvo, item: { chave: m.chave, rotulo: rotulo(passagem.postos, m.nomeGuerra, m.turma), anos: unicos } });
  });
  return achados.filter((x) => x.exato).concat(achados.filter((x) => !x.exato)).slice(0, 5).map((x) => x.item);
}

function continuaram(ano, publico) {
  const militares = mapaMilitares(publico);
  const noAno = new Set(publico.passagens.filter((p) => p.ano === ano).map((p) => p.chave));
  const vistos = new Set();
  const saida = [];
  publico.passagens.filter((p) => p.ano === ano - 1).forEach((p) => {
    const m = militares.get(p.chave);
    if (!m || noAno.has(p.chave) || vistos.has(p.chave)) return;
    vistos.add(p.chave);
    saida.push({ chave: p.chave, rotulo: rotulo(p.postos, m.nomeGuerra, m.turma), postos: p.postos.slice() });
  });
  return saida;
}

function postoMaisComum(ano, publico) {
  const mais = (anos) => {
    const cont = new Map();
    publico.passagens.filter((p) => anos.includes(p.ano) && p.funcoes.includes('INSTRUTOR')).forEach((p) => {
      const posto = p.postos[0];
      if (posto) cont.set(posto, (cont.get(posto) || 0) + 1);
    });
    let melhor = null;
    cont.forEach((n, posto) => { if (melhor === null || n > cont.get(melhor)) melhor = posto; });
    return melhor;
  };
  return mais([ano]) || mais([ano - 1, ano + 1]) || 'Cap';
}

function anoDeAbertura(quadro) {
  const comLacuna = quadro.find((a) => a.lacunas.length > 0);
  return comLacuna ? comLacuna.ano : quadro[0].ano;
}

function resumoCobertura(quadro) {
  const chaves = new Set();
  let aConfirmar = 0;
  quadro.forEach((a) => {
    [a.cmt, a.qema2, a.instrutores, a.outros, a.aConfirmar].forEach((l) => l.forEach((p) => chaves.add(p.chave)));
    aConfirmar += a.aConfirmar.length;
  });
  return {
    anos: quadro.length,
    anosComCmt: quadro.filter((a) => a.cmt.length > 0).length,
    anosComQema2: quadro.filter((a) => a.qema2.length > 0).length,
    militares: chaves.size,
    aConfirmar,
    anosSemCmt: quadro.filter((a) => a.cmt.length === 0).map((a) => a.ano)
  };
}

// Painel do gestor ---------------------------------------------------------------------------

// Quantas passagens há em cada situação (para os números do painel).
function contagemStatus(publico) {
  const c = { total: 0, confirmado: 0, pendente: 0, divergente: 0, rejeitado: 0 };
  publico.passagens.forEach((p) => {
    c.total++;
    const k = String(p.status).toLowerCase();
    if (k in c && k !== 'total') c[k]++;
  });
  return c;
}

// Uma linha por passagem, com o militar já resolvido: ano decrescente, depois nome (sem acento) crescente.
function linhasDoRegistro(publico) {
  const militares = mapaMilitares(publico);
  const linhas = publico.passagens.map((p) => {
    const m = militares.get(p.chave) || { nomeGuerra: '', turma: null };
    return {
      passagemId: p.id,
      ano: p.ano,
      posto: p.postos.join('/'),
      nome: m.nomeGuerra,
      turma: m.turma == null ? null : m.turma,
      funcao: p.funcoes.map((f) => (f === 'OUTRA' ? (p.funcaoOutra || 'Outra') : FUNCOES[f])).join(' e '),
      status: p.status,
      situacao: ROTULOS_STATUS[p.status],
      autodeclarado: !!p.autodeclarado
    };
  });
  return linhas.sort((a, b) => b.ano - a.ano || (semAcento(a.nome) < semAcento(b.nome) ? -1 : semAcento(a.nome) > semAcento(b.nome) ? 1 : 0));
}

// f = { ano: número|null (todos), nome: trecho (sem acento nem caixa), status: ''|CONFIRMADO|PENDENTE|DIVERGENTE }.
function filtrarLinhas(linhas, f) {
  const trecho = semAcento(f.nome || '').trim().toLowerCase();
  return linhas.filter((l) => (f.ano == null || l.ano === f.ano)
    && (!trecho || semAcento(l.nome).toLowerCase().includes(trecho))
    && (!f.status || l.status === f.status));
}

// CSV para planilha: BOM, ';', CRLF; neutraliza fórmulas (= + - @ tab) com apóstrofo.
function csvDoRegistro(linhas) {
  const cel = (v) => {
    let s = String(v);
    if (/^[=+\-@\t]/.test(s)) s = "'" + s;
    return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const corpo = linhas.map((l) => [l.ano, l.posto, l.nome, l.turma == null ? '' : l.turma, l.funcao,
    l.situacao + (l.autodeclarado ? ' (autodeclarado)' : '')].map(cel).join(';'));
  return '\ufeff' + ['Ano;Posto;Nome;Turma;Função;Situação'].concat(corpo).join('\r\n');
}

if (typeof module !== 'undefined') module.exports = {
  rotulo, rotuloCurto, montarQuadro, resumoAno, sugerirParaAno, continuaram, postoMaisComum, anoDeAbertura, resumoCobertura,
  contagemStatus, linhasDoRegistro, filtrarLinhas, csvDoRegistro
};
