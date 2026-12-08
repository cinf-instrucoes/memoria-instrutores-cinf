// Identidade rápida para a confirmação pelo link pessoal: o informante vem do aparelho (informanteDoAparelho)
// e o WhatsApp é obrigatório. Sem WhatsApp salvo, pede com o mesmo campo da identificação (F3).
// Nunca sobrescreve um registro de identidade existente.
window.IdentidadeRapida = (function () {
  const C = window.CINF;
  const CHAVE_ZAP = 'cinf.whatsapp'; // WhatsApp avulso de versões antigas: não conta como identidade
  const TEXTO_SEM_CONEXAO = 'Sem conexão. Seus dados estão guardados neste aparelho — toque para tentar de novo.';

  function aparelho() { return informanteDoAparelho(C.informante(), C.local.get('cinf.identidades')); }

  function whatsappSalvo() {
    const inf = C.informante();
    if (inf && typeof inf === 'object' && typeof inf.whatsapp === 'string' && celularBR(inf.whatsapp) !== null) return inf.whatsapp;
    const z = C.local.get(CHAVE_ZAP);
    return typeof z === 'string' && celularBR(z) !== null ? z : '';
  }

  // Campo de WhatsApp. valor() devolve o texto; validar() mostra o erro e devolve o número normalizado ou null.
  function campoWhatsApp(id, inicial, opcoes) {
    const o = opcoes || {};
    let texto = inicial || '';
    const caixa = ui.el('div', null);
    function pintar(erro) {
      ui.montar(caixa, ui.campo({
        id, rotulo: o.rotulo || 'WhatsApp', tipo: 'tel', valor: texto, erro,
        nota: o.nota || 'Não aparece para ninguém. Serve para confirmar que é você.',
        onInput: (v) => { texto = v; },
        onEnter: () => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
      }));
    }
    pintar(null);
    return {
      no: caixa,
      valor: () => texto,
      validar() {
        const n = celularBR(texto);
        if (n === null) {
          pintar('Informe um celular com DDD, ex.: (21) 99876-5432');
          const e = caixa.querySelector('input');
          if (e) e.focus();
          return null;
        }
        return n;
      }
    };
  }

  // Id de envio estável por envio lógico: muda só quando o conteúdo muda (retentativa manual reaproveita o id).
  function criarEnvios() {
    let atual = null;
    return {
      idPara(assinatura) {
        if (!atual || atual.assinatura !== assinatura) atual = { id: novoIdEnvio(), assinatura };
        return atual.id;
      },
      limpar() { atual = null; }
    };
  }

  return { TEXTO_SEM_CONEXAO, aparelho, whatsappSalvo, campoWhatsApp, criarEnvios };
})();
