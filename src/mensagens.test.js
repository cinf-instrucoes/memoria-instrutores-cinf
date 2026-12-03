const test = require('node:test'); const assert = require('node:assert/strict'); const m = require('./mensagens.js');

const U = 'https://ex.com/app';

test('linkWhatsApp codifica o texto', () => {
  assert.equal(m.linkWhatsApp('a b&c'), 'https://wa.me/?text=a%20b%26c');
});

test('urlConfirmacao e urlAno', () => {
  assert.equal(m.urlConfirmacao(U, 'tok'), U + '#confirmar/tok');
  assert.equal(m.urlAno(U, 1998), U + '#colegas/1998');
});

test('textoConvite: texto exato', () => {
  const r = { anos: 35, anosComCmt: 20, militares: 120 };
  assert.equal(m.textoConvite(U, r),
    '*Memória dos Instrutores do C Inf* 🎖️\n' +
    'Iniciativa de ex-instrutores para registrar quem foi instrutor do Curso de Infantaria desde 1990 (Cmt do Curso, QEMA 2 e instrutores).\n' +
    'Já temos 120 militares e 20 de 35 anos com Cmt identificado.\n' +
    'Leva 2 minutos: registre seus anos e ajude a lembrar dos companheiros 👉 ' + U);
  const t = m.textoConvite(U, r);
  assert.ok(t.includes(U) && t.includes('120') && t.includes('20 de 35'));
});

test('textoPedidoConfirmacao: texto exato', () => {
  assert.equal(m.textoPedidoConfirmacao('Cap LIMA', 'http://x#confirmar/t'),
    'Cap LIMA, você foi lembrado como instrutor do Curso de Infantaria! 🎖️\n' +
    'Confira e confirme seus anos (1 minuto): http://x#confirmar/t');
});

test('textoCacaLacunas: texto exato e limite', () => {
  assert.equal(m.textoCacaLacunas(U, [2001, 2000]),
    '🔎 *Quem foi o Cmt do Curso de Infantaria em…*\n2001, 2000\nSe você lembra, registre aqui: ' + U + '#quadro');
  const anos = Array.from({ length: 12 }, (_, i) => 2010 - i);
  const t = m.textoCacaLacunas(U, anos);
  assert.ok(t.includes('2010, 2009, 2008, 2007, 2006, 2005, 2004, 2003, 2002, 2001 e mais 2 anos'));
  assert.ok(m.textoCacaLacunas(U, anos.slice(0, 11)).includes('e mais 1 ano\n'));
  assert.ok(!m.textoCacaLacunas(U, anos, 12).includes('e mais'));
});

test('textoAvisoGrupo: texto exato', () => {
  const t = m.textoAvisoGrupo(['Cap LIMA', 'Maj COSTA'], U);
  assert.ok(t.includes('Cap LIMA, Maj COSTA.'));
  assert.equal(t,
    'Lembrei de vocês como instrutores do C Inf: Cap LIMA, Maj COSTA.\n' +
    'Confiram e completem seus anos aqui: ' + U);
});
