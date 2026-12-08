// Núcleo: constantes, normalização, validação e lista colada. Sem dependências.
const POSTOS = ['Cap', 'Maj', 'TC', 'Cel'];
const FUNCOES = { CMT: 'Cmt do Curso', QEMA2: 'QEMA 2', INSTRUTOR: 'Instrutor', OUTRA: 'Outra' };
const FUNCOES_DESC = {
  CMT: 'Comandou o Curso de Infantaria',
  QEMA2: 'QEMA 2 (Coordenador de Instrução)',
  INSTRUTOR: 'Instrutor do Curso de Infantaria',
  OUTRA: 'Outra função de instrutor no Curso (ex.: instrutor-chefe). Descreva.'
};
const ROTULOS_STATUS = { CONFIRMADO: 'confirmado', PENDENTE: 'a confirmar', DIVERGENTE: 'há informações diferentes', REJEITADO: 'rejeitado' };
const ROTULO_AUTODECLARADO = 'autodeclarado';
const CONFIG = {
  ANO_INICIAL: 1990, TURMA_MIN: 1980, ANOS_MIN_APOS_TURMA: 5, ANOS_AVISO_APOS_TURMA: 8,
  CORROBORACOES_PARA_CONFIRMAR: 2, PERIODO_AVISO_ANOS: 4
};

const PREFIXO_POSTO = /^(TEN\.?\s*CEL|1\s*[ºO°]?\s*TEN|2\s*[ºO°]?\s*TEN|CAP|MAJ|TC|CEL|GEN|TEN)\.?(?:\s+|$)/;

function normalizarNomeGuerra(s) {
  const t = String(s == null ? '' : s).toUpperCase().replace(/\s+/g, ' ').trim();
  const m = PREFIXO_POSTO.exec(t);
  if (m) {
    const resto = t.slice(m[0].length).trim();
    if (resto) return resto;
  }
  return t;
}

function semAcento(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function chaveNome(s) {
  return semAcento(normalizarNomeGuerra(s));
}

function normalizarWhatsApp(s) {
  let d = String(s == null ? '' : s).replace(/\D/g, '');
  if (d.length === 12 && d[0] === '0') d = d.slice(1);
  if (d.length === 10 || d.length === 11) return '55' + d;
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return d;
  return null;
}

const DDDS_BR = ('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 ' +
  '51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99').split(' ');

// Celular brasileiro: '55' + 11 dígitos (DDD válido, 9 na frente) ou null. Não substitui normalizarWhatsApp,
// que continua comparando números já guardados (inclusive fixos antigos).
function celularBR(s) {
  let d = String(s == null ? '' : s).replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('55')) d = d.slice(2);
  else if (d.length === 12 && d.startsWith('0')) d = d.slice(1);
  if (d.length !== 11 || DDDS_BR.indexOf(d.slice(0, 2)) < 0 || d[2] !== '9') return null;
  if (/^(\d)\1{8}$/.test(d.slice(2))) return null;
  return '55' + d;
}

function postoSeguinte(posto) {
  const i = POSTOS.indexOf(posto);
  return i >= 0 && i < POSTOS.length - 1 ? POSTOS[i + 1] : null;
}

function validarItem(item, opcoes, anoAtual) {
  const erros = [];
  const avisos = [];
  const exigeTurma = !!(opcoes && opcoes.exigeTurma);
  const { turma, ano } = item;
  const postos = item.postos || [];
  const funcoes = item.funcoes || [];

  const erroNome = validarNomeGuerra(item.nomeGuerra);
  if (erroNome) erros.push(erroNome);

  // ano
  const anoOk = Number.isInteger(ano);
  if (!anoOk) erros.push('Informe o ano em que serviu como instrutor.');
  else if (ano > anoAtual) erros.push('O ano não pode estar no futuro (máximo ' + anoAtual + ').');
  else if (ano < CONFIG.ANO_INICIAL) erros.push('O ano deve ser ' + CONFIG.ANO_INICIAL + ' ou posterior.');

  // turma
  const temTurma = turma !== null && turma !== undefined;
  if (!temTurma) {
    if (exigeTurma) erros.push('Informe sua turma (ano de saída da AMAN como Aspirante).');
  } else if (!Number.isInteger(turma)) {
    erros.push('A turma deve ser um ano válido.');
  } else if (turma < CONFIG.TURMA_MIN || turma > anoAtual) {
    erros.push('A turma deve estar entre ' + CONFIG.TURMA_MIN + ' e ' + anoAtual + '.');
  } else if (anoOk && ano < turma + CONFIG.ANOS_MIN_APOS_TURMA) {
    erros.push('O ano é incompatível com a turma: um instrutor serve pelo menos ' + CONFIG.ANOS_MIN_APOS_TURMA + ' anos após sair da AMAN.');
  } else if (anoOk && ano < turma + CONFIG.ANOS_AVISO_APOS_TURMA) {
    avisos.push('O ano está a menos de ' + CONFIG.ANOS_AVISO_APOS_TURMA + ' anos da turma; confira se está correto.');
  }

  // postos
  if (!postos.length) {
    erros.push('Informe ao menos um posto.');
  } else if (postos.some((p) => POSTOS.indexOf(p) < 0)) {
    erros.push('Posto inválido (use ' + POSTOS.join(', ') + ').');
  } else {
    for (let i = 1; i < postos.length; i++) {
      if (postoSeguinte(postos[i - 1]) !== postos[i]) {
        erros.push('Os postos de um mesmo ano devem ser consecutivos e em ordem (promoção no ano).');
        break;
      }
    }
  }

  // funções
  if (!funcoes.length) erros.push('Informe ao menos uma função.');
  else if (funcoes.some((f) => !Object.prototype.hasOwnProperty.call(FUNCOES, f))) erros.push('Função inválida.');
  if (funcoes.indexOf('OUTRA') >= 0 && !String(item.funcaoOutra || '').trim()) {
    erros.push('Em "Outra" função, descreva qual foi a função.');
  }
  if (funcoes.indexOf('CMT') >= 0 && postos.length && postos[postos.length - 1] === 'Cap') {
    avisos.push('Comandante do Curso como Capitão é incomum; confira o posto.');
  }
  return { erros, avisos };
}

// Mensagem (pt-BR) se o nome de guerra não serve, ou null. Limite igual ao do servidor.
function validarNomeGuerra(nome) {
  const t = String(nome == null ? '' : nome).trim();
  if (t.length < 2) return 'O nome de guerra precisa ter ao menos 2 letras.';
  if (t.length > 200) return 'O nome de guerra é longo demais (máximo 200 caracteres).';
  return null;
}

function validarProgressao(passagens) {
  const ord = passagens.slice().sort((a, b) => a.ano - b.ano);
  const idx = (p) => POSTOS.indexOf(p);
  const erros = [];
  for (let i = 0; i < ord.length; i++) {
    const maior = Math.max(...ord[i].postos.map(idx));
    for (let j = i + 1; j < ord.length; j++) {
      if (ord[j].ano <= ord[i].ano) continue;
      const menor = Math.min(...ord[j].postos.map(idx));
      if (maior > menor) {
        erros.push('Progressão de postos incoerente: ' + POSTOS[maior] + ' em ' + ord[i].ano + ' e ' + POSTOS[menor] + ' em ' + ord[j].ano + '.');
      }
    }
  }
  return erros;
}

function levenshtein(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

function parecidos(a, b) {
  const x = chaveNome(a);
  const y = chaveNome(b);
  if (levenshtein(x, y) <= 2) return true;
  return y.startsWith(x + ' ') || x.startsWith(y + ' ');
}

function separarLista(texto) {
  const saida = [];
  String(texto == null ? '' : texto).split(/[\n\r,;]+/).forEach((bruto) => {
    const item = bruto.replace(/\s+/g, ' ').trim();
    if (!item) return;
    const m = /^(TEN\.?\s*CEL|CAP|MAJ|TC|CEL)\.?\s+(\S.*)$/i.exec(item);
    if (m) {
      const k = m[1].toUpperCase().replace(/[.\s]/g, '');
      const posto = k === 'TENCEL' || k === 'TC' ? 'TC' : k === 'CAP' ? 'Cap' : k === 'MAJ' ? 'Maj' : 'Cel';
      saida.push({ posto, nomeGuerra: normalizarNomeGuerra(m[2]) });
    } else {
      saida.push({ posto: null, nomeGuerra: normalizarNomeGuerra(item) });
    }
  });
  return saida;
}

function rotuloCurto(postos, nomeGuerra) {
  return postos.join('/') + ' ' + nomeGuerra;
}

function rotulo(postos, nomeGuerra, turma) {
  const base = rotuloCurto(postos, nomeGuerra);
  return turma === null || turma === undefined ? base : base + ' (T ' + turma + ')';
}

if (typeof module !== 'undefined') module.exports = {
  validarNomeGuerra,
  POSTOS, FUNCOES, FUNCOES_DESC, ROTULOS_STATUS, ROTULO_AUTODECLARADO, CONFIG,
  normalizarNomeGuerra, semAcento, chaveNome, normalizarWhatsApp, celularBR, postoSeguinte,
  validarItem, validarProgressao, parecidos, separarLista, rotulo, rotuloCurto
};
