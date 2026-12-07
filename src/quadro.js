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

// Situação de um ano no quadro: 'cmt' (há Cmt confirmado), 'instrutores' (há gente confirmada, mas sem Cmt) ou 'vazio'.
function situacaoDoAno(a) {
  if (a.cmt.length > 0) return 'cmt';
  if (a.qema2.length + a.instrutores.length + a.outros.length > 0) return 'instrutores';
  return 'vazio';
}

// Agrupa o quadro por década. `anos` traz as 10 posições (dígito 0-9); anos fora do quadro (antes do início ou
// depois do ano atual) ficam com situacao 'fora'. `total` e `comCmt` contam só os anos que existem no quadro.
function porDecada(quadro) {
  if (!quadro.length) return [];
  const porAno = new Map(quadro.map((a) => [a.ano, a]));
  const menor = Math.min.apply(null, quadro.map((a) => a.ano));
  const maior = Math.max.apply(null, quadro.map((a) => a.ano));
  const decadas = [];
  for (let d = Math.floor(menor / 10) * 10; d <= maior; d += 10) {
    const anos = [];
    for (let i = 0; i < 10; i++) {
      const a = porAno.get(d + i);
      anos.push({ ano: d + i, situacao: a ? situacaoDoAno(a) : 'fora' });
    }
    const existentes = anos.filter((x) => x.situacao !== 'fora');
    decadas.push({ decada: d, rotulo: d + 's', anos, total: existentes.length, comCmt: existentes.filter((x) => x.situacao === 'cmt').length });
  }
  return decadas;
}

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

// Passagens que pedem decisão (divergentes antes das a confirmar; dentro de cada grupo, do ano mais recente ao mais antigo).
function paraDecidir(quadro, limite) {
  const todos = [];
  quadro.forEach((a) => a.aConfirmar.forEach((p) => todos.push({ passagemId: p.passagemId, rotulo: p.rotulo, ano: a.ano, status: p.status, rotuloStatus: p.rotuloStatus })));
  const peso = (x) => (x.status === 'DIVERGENTE' ? 0 : 1);
  const ordenados = todos.map((x, i) => ({ x, i })).sort((a, b) => peso(a.x) - peso(b.x) || a.i - b.i).map((o) => o.x);
  return { itens: ordenados.slice(0, limite), total: ordenados.length };
}

if (typeof module !== 'undefined') module.exports = {
  rotulo, rotuloCurto, montarQuadro, resumoAno, sugerirParaAno, continuaram, postoMaisComum, anoDeAbertura, resumoCobertura,
  situacaoDoAno, porDecada, contagemStatus, paraDecidir
};
