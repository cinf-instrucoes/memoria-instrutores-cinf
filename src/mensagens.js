// Textos e links de WhatsApp (sem dependências).

function linkWhatsApp(texto) {
  return 'https://wa.me/?text=' + encodeURIComponent(texto);
}

function urlConfirmacao(urlSite, token) { return urlSite + '#confirmar/' + token; }
function urlAno(urlSite, ano) { return urlSite + '#colegas/' + ano; }

function textoConvite(urlSite, resumo) {
  return '*Memória dos Instrutores do C Inf* 🎖️\n' +
    'Iniciativa de ex-instrutores para registrar quem foi instrutor do Curso de Infantaria desde 1990 (Cmt do Curso, QEMA 2 e instrutores).\n' +
    'Já temos ' + resumo.militares + ' militares e ' + resumo.anosComCmt + ' de ' + resumo.anos + ' anos com Cmt identificado.\n' +
    'Leva 2 minutos: registre seus anos e ajude a lembrar dos companheiros 👉 ' + urlSite;
}

function textoPedidoConfirmacao(rotulo, urlConf) {
  return rotulo + ', você foi lembrado como instrutor do Curso de Infantaria! 🎖️\n' +
    'Confira e confirme seus anos (1 minuto): ' + urlConf;
}

function textoCacaLacunas(urlSite, anosSemCmt, max = 10) {
  let lista = anosSemCmt.slice(0, max).join(', ');
  const resto = anosSemCmt.length - max;
  if (resto > 0) lista += ' e mais ' + resto + (resto === 1 ? ' ano' : ' anos');
  return '🔎 *Quem foi o Cmt do Curso de Infantaria em…*\n' +
    lista + '\n' +
    'Se você lembra, registre aqui: ' + urlSite + '#quadro';
}

function textoAvisoGrupo(rotulos, urlSite) {
  return 'Lembrei de vocês como instrutores do C Inf: ' + rotulos.join(', ') + '.\n' +
    'Confiram e completem seus anos aqui: ' + urlSite;
}

if (typeof module !== 'undefined') module.exports = {
  linkWhatsApp, urlConfirmacao, urlAno, textoConvite, textoPedidoConfirmacao, textoCacaLacunas, textoAvisoGrupo
};
