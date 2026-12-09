# Simplificar o preenchimento e o painel do gestor — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deixar à vista e com menos toques: o registro de outra pessoa, o "Lembrar colegas", a escolha de função (QEMA 2 / Cmt), o painel do gestor (dados brutos em tabela) e a validação de WhatsApp (só celular brasileiro).

**Architecture:** Ajustar as telas existentes em `web/telas/` e pôr a lógica nova em funções puras testadas em `src/`:
- `core.js`: `celularBR`;
- `fluxo.js`: `funcoesDoPeriodo`, `precisaIdentificarParaLembrar`, `identidadeParaLembrar`;
- `quadro.js`: `linhasDoRegistro`, `filtrarLinhas`, `csvDoRegistro`.

As regras de confirmação no servidor não mudam. A única exceção é a porta de entrada do WhatsApp em `regras.js`, que exige reimplantar o Apps Script.

**Tech Stack:** HTML/CSS/JS puro sem build, módulos UMD em `src/`, `node --test`, Google Apps Script e GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-08-simplificar-preenchimento-design.md` (aprovado em 08/12/2026).

## Global Constraints

- pt-BR. Postos `Cap`, `Maj`, `TC`, `Cel`. Rótulos de função vêm de `FUNCOES` (`Instrutor`, `QEMA 2`, `Cmt do Curso`, `Outra`). Situações vêm de `ROTULOS_STATUS`, mais o selo `autodeclarado`.
- Os termos internos (`PENDENTE` etc.) nunca aparecem na tela nem no CSV.
- **Celular válido:** 11 dígitos nacionais (com ou sem `+55`), DDD existente e número começando com 9. Recusa números com todos os dígitos iguais.
  - Mensagem na tela: `Informe um celular com DDD, ex.: (21) 99876-5432`.
  - A mensagem do servidor continua exatamente `Informe um WhatsApp válido`, porque há testes e linhas de Log que dependem dela.
- `normalizarWhatsApp` **não muda**. Ele continua servindo para comparar números já gravados na planilha, inclusive os fixos antigos. Só a entrada nova passa por `celularBR`.
- O WhatsApp de quem preenche continua obrigatório em todo caminho. O WhatsApp do colega nunca é pedido.
- O painel nunca mostra WhatsApp, informante, nota nem token. Ele usa só `d.publico` (saída de `paraPublico`).
- Mobile-first:
  - corpo ≥ 18 px e alvos de toque ≥ 48 px;
  - sem rolagem horizontal da página em 360 px (a tabela do gestor pode rolar dentro da própria caixa);
  - sem `innerHTML`, porque `src/web-seguranca.test.js` reprova.
- Verificação de telas: nunca fazer POST para o backend real. Substituir `window.fetch` no navegador. GET é permitido.
- Nada de push, merge ou reimplantação sem o OK do usuário no chat (Task 6).
- `npm test` passa ao fim de toda task. A base atual é de 167 testes.

## Review Focus

1. **Nome começando com `=`, `+`, `-` ou `@` no CSV.** Abrir no Excel ou no Sheets não pode executar fórmula. A célula sai com `'` na frente. Teste `csv_neutraliza_formula` (Task 5).
2. **Filtro por nome sem acento e em minúsculas.** `araujo` acha `ARAÚJO`. Teste `filtrar_por_nome_ignora_acento_e_caixa` (Task 5).
3. **Rascunho antigo de autocadastro, sem `funcaoGeral`,** aberto numa aba de antes da publicação. Vale Instrutor em todos os anos, sem erro. Teste `funcoes_do_periodo_sem_geral_e_instrutor` (Task 3).
4. **Número digitado com `0` na frente, com `+55` ou com espaços** é aceito. Fixo de 10 dígitos é recusado. Teste `celular_formatos_aceitos_e_recusados` (Task 1).
5. **Aba que já fez o autocadastro** (identidade com `chave`) abre "Lembrar colegas" sem pedir identificação de novo, e a identidade não é sobrescrita. Teste `identidade_para_lembrar_preserva_chave` (Task 4).

---

### Task 1: WhatsApp só de celular brasileiro

**Files:**
- Modify: `src/core.js` (nova função ao lado de `normalizarWhatsApp`, mais o export), `src/regras.js:334-336` (regra 2), `web/telas/identificacao.js:133`, `web/telas/identidade.js:13-15,35-37`, `web/telas/autocadastro.js:175`
- Test: `src/core.test.js`, `src/regras.test.js`

**Interfaces — Produces:** `celularBR(s: any): string|null`. Devolve `'55' + 11 dígitos` ou `null`. É global no navegador e no Apps Script e é exportado pelo `module.exports` de `core.js`.

Algoritmo:
1. `d` = só os dígitos.
2. Se `d` tem 13 dígitos e começa com `55`, tira o `55`. Senão, se tem 12 dígitos e começa com `0`, tira o `0`.
3. Exige `d.length === 11`, DDD (`d.slice(0,2)`) na lista abaixo e `d[2] === '9'`.
4. Recusa se os 9 dígitos depois do DDD forem todos iguais. Isso cobre `(21) 99999-9999`, um caso mais amplo que "todos os 11 iguais". *Ruling: a spec pede "todos os dígitos iguais"; estender ao número sem DDD barra o falso mais comum e não recusa nenhum celular real.*

DDDs válidos (Anatel, 67 códigos):

```
11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49
51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89
91 92 93 94 95 96 97 98 99
```

- [ ] **Step 1: Testes que falham** em `src/core.test.js`:

```js
test('celular_formatos_aceitos_e_recusados', () => {
  const ok = '5521998765432';
  ['(21) 99876-5432', '+55 21 99876-5432', '021 99876-5432', '5521998765432', ' 21 9 9876 5432 '].forEach((s) => assert.equal(c.celularBR(s), ok, s));
  assert.equal(c.celularBR('11987654321'), '5511987654321');
  assert.equal(c.celularBR('55998765432'), '5555998765432');   // DDD 55 (RS), sem +55
  [null, undefined, '', '123', '(21) 3876-5432', '21 88765-4321', '(20) 99876-5432', '(23) 99876-5432',
   '99999999999', '(21) 99999-9999', '+1 415 555 0100', '552199876543210'].forEach((s) => assert.equal(c.celularBR(s), null, String(s)));
});
```

  Em `src/regras.test.js`, junto do teste que já usa `whatsapp: '123'` (linha ~72):

```js
test('whatsapp_fixo_e_recusado_na_entrada', () => {
  const res = r.aplicarSubmissao(est(), reg(inf('m2', { whatsapp: '2133334444' }), [item({ chave: 'm2' })]), mkCtx());
  assert.equal(res.ok, false);
  assert.deepEqual(res.erros, ['Informe um WhatsApp válido']);
});
```

- [ ] **Step 2:** `npm test` → FAIL (`c.celularBR is not a function`; o fixo ainda é aceito).
- [ ] **Step 3: Implementar.**
  - `celularBR` em `src/core.js`, exportado.
  - Em `src/regras.js`, na regra 2 de `aplicarSubmissao`: `if (!celularBR(inf.whatsapp))` dá o mesmo erro de hoje. O resto da função continua usando `normalizarWhatsApp`.
  - Na tela:
    - `identificacao.js:133` passa a checar `celularBR(p.whatsapp) === null`, com a mensagem nova;
    - `identidade.js`: `whatsappSalvo` só devolve um número salvo se `celularBR` aceitar; `campoWhatsApp.validar` usa `celularBR` e a mensagem nova;
    - `autocadastro.js:175` envia `celularBR(r.eu.whatsapp)`.
- [ ] **Step 4:** `npm test` → PASS. Os 167 testes antigos continuam passando: todos os números deles são celulares válidos. Se algum falhar por número de teste inválido, troque o número no teste e não afrouxe a regra.
- [ ] **Step 5:** Commit, incluindo a spec e este plano:

```bash
git add src/core.js src/core.test.js src/regras.js src/regras.test.js web/telas/identificacao.js web/telas/identidade.js web/telas/autocadastro.js docs/superpowers/specs/2026-12-08-simplificar-preenchimento-design.md docs/superpowers/plans/2026-12-08-simplificar-preenchimento.md
git commit -m "feat: WhatsApp aceita só celular brasileiro (DDD válido, começa com 9)"
```

---

### Task 2: Registrar outra pessoa sem exigir a turma de ninguém

**Files:** Modify `web/telas/identificacao.js` (`formPessoa` e `desenhar`)

**Interfaces — Consumes:** `celularBR` (Task 1). `formPessoa(k, o)` ganha as opções `o.rotuloNome`, `o.rotuloZap`, `o.notaZap` e `o.rotuloSemTurma`. Quando não são passadas, valem os valores de hoje.

Textos exatos:

| Passo | Título | Nome | Turma | WhatsApp |
|---|---|---|---|---|
| `dados`, Para mim | `Quem é você?` | `Nome de guerra` | obrigatória (`Escolha o ano…`) | `WhatsApp`, nota `Não aparece para ninguém. Serve para confirmar que é você.` |
| `dados`, Para outra pessoa | `Quem é o colega?` | `Nome de guerra do colega` | opcional (`Não sei`) | não aparece |
| `voce` | `Agora os seus dados (de quem está preenchendo)` | `Seu nome de guerra` | **opcional** (`Prefiro não informar`) | `Seu WhatsApp`, nota `Não aparece para ninguém. Serve para saber quem informou.` |

- [ ] **Step 1:** Implementar a tabela acima. No passo `voce`, `exigeTurma: false`.
- [ ] **Step 2: Verificar no navegador.**
  - `npm run serve` em http://localhost:8080, viewport 375×812, `fetch` de POST substituído.
  - "Para outra pessoa" → colega só com o nome → Continuar → a tela de quem preenche tem o título novo e aceita turma em branco.
  - Um WhatsApp `(21) 3876-5432` mostra `Informe um celular com DDD, ex.: (21) 99876-5432`.
  - O caminho "Para mim" continua exigindo a turma.
  - `npm test` → PASS.
- [ ] **Step 3:** Commit: `fix: registrar outra pessoa pede só o nome do colega; turma de quem preenche é opcional`.

---

### Task 3: Função à vista no autocadastro

**Files:** Modify `src/fluxo.js`, `web/telas/autocadastro.js` (`passoFuncao` e `montarItens`), `web/telas/identificacao.js` (`novo()`); Test `src/fluxo.test.js`

**Interfaces — Produces:**
- Campo novo do rascunho: `r.funcaoGeral = { funcao: 'INSTRUTOR'|'QEMA2'|'CMT'|'OUTRA', funcaoOutra: string }`. `novo()` o cria com `INSTRUTOR` e `''`.
- `funcoesDoPeriodo(anos: number[], geral: {funcao, funcaoOutra}|undefined): {[ano]: {funcoes: string[], funcaoOutra?: string}}`:
  - `geral` ausente, ou com `INSTRUTOR` → `{}`. É o mesmo que hoje, pois `itensDoAutocadastro` já usa Instrutor por padrão.
  - Senão, cada ano recebe `{funcoes: [geral.funcao]}`, mais `funcaoOutra: geral.funcaoOutra.trim()` quando a função é `OUTRA`.

- [ ] **Step 1: Testes que falham** em `src/fluxo.test.js`:

```js
test('funcoes_do_periodo_sem_geral_e_instrutor', () => {
  assert.deepEqual(f.funcoesDoPeriodo([2008, 2009], undefined), {});
  assert.deepEqual(f.funcoesDoPeriodo([2008, 2009], { funcao: 'INSTRUTOR', funcaoOutra: '' }), {});
});
test('funcoes_do_periodo_aplica_a_todos_os_anos', () => {
  assert.deepEqual(f.funcoesDoPeriodo([2008, 2009], { funcao: 'QEMA2', funcaoOutra: '' }),
    { 2008: { funcoes: ['QEMA2'] }, 2009: { funcoes: ['QEMA2'] } });
  assert.deepEqual(f.funcoesDoPeriodo([2010], { funcao: 'OUTRA', funcaoOutra: ' Instrutor-chefe ' }),
    { 2010: { funcoes: ['OUTRA'], funcaoOutra: 'Instrutor-chefe' } });
});
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implementar.**
  - `funcoesDoPeriodo` em `fluxo.js` (no export).
  - `passoFuncao` com `!r.mudarFuncao`:
    - título `Qual foi sua função?`;
    - `ui.escolhas` de escolha única, nesta ordem: Instrutor, QEMA 2, Cmt do Curso, Outra, com `FUNCOES_DESC` como `desc` (a mesma regra de hoje de esconder descrição que começa com `[`);
    - nota `Vale para todos os anos informados.`;
    - quando a escolha é Outra, o campo `Descreva a função` (máximo 200), e Continuar fica desabilitado enquanto ele estiver vazio;
    - abaixo, um botão secundário `Foi diferente em algum ano?`, que liga `mudarFuncao` e preenche `funcoesPorAno` de cada ano com a escolha geral, não mais sempre com Instrutor.
  - O modo ano a ano fica como hoje. O botão de volta passa a se chamar `Voltar: a mesma função em todos os anos`.
  - `montarItens`: com `!r.mudarFuncao`, `porAno = funcoesDoPeriodo(anosDoRegistro(), r.funcaoGeral)`.
- [ ] **Step 4:** `npm test` → PASS. No navegador: período 2008–2010, QEMA 2 → a revisão mostra `Cap, QEMA 2, em 2008, 2009 e 2010. Turma …`. Num rascunho sem `funcaoGeral`, gravado à mão no sessionStorage, a tela abre com Instrutor marcado.
- [ ] **Step 5:** Commit: `feat: função (Instrutor, QEMA 2, Cmt, Outra) à vista no autocadastro`.

---

### Task 4: Lembrar colegas sem autocadastro e com linhas compactas

**Files:** Modify `src/fluxo.js`, `web/telas/colegas.js`, `web/styles.css` (bloco `.linha-colega`); Test `src/fluxo.test.js`

**Interfaces:**
- Consumes: `celularBR` (Task 1); `C.informante()` e `C.salvarInformante(inf)` (`web/app.js`).
- Produces:
  - `precisaIdentificarParaLembrar(inf: any): boolean`. Verdadeiro, salvo quando `inf` é um objeto com `whatsapp` aceito por `celularBR`.
  - `identidadeParaLembrar(anterior: any, nomeGuerra: string, whatsapp: string): object`:
    - se `anterior.chave` existe → `Object.assign({}, anterior, { whatsapp: celularBR(whatsapp) })`;
    - senão → `{ modo: 'PARA_OUTRO', nomeGuerra: normalizarNomeGuerra(nomeGuerra), turma: null, whatsapp: celularBR(whatsapp), chave: null }`.
    - É a regra F4/F5 de `app.js`: nunca apagar uma chave.

- [ ] **Step 1: Testes que falham** em `src/fluxo.test.js`:

```js
test('precisa_identificar_para_lembrar', () => {
  assert.equal(f.precisaIdentificarParaLembrar(null), true);
  assert.equal(f.precisaIdentificarParaLembrar({ nomeGuerra: 'EU', whatsapp: '2133334444' }), true);
  assert.equal(f.precisaIdentificarParaLembrar({ chave: null, whatsapp: '5521998765432' }), false);
});
test('identidade_para_lembrar_sem_registro', () => {
  assert.deepEqual(f.identidadeParaLembrar(null, ' maj silva ', '(21) 99876-5432'),
    { modo: 'PARA_OUTRO', nomeGuerra: 'SILVA', turma: null, whatsapp: '5521998765432', chave: null });
});
test('identidade_para_lembrar_preserva_chave', () => {
  const ant = { modo: 'PROPRIO', nomeGuerra: 'ROCHA', turma: 1995, whatsapp: '', chave: 'm_rocha' };
  assert.deepEqual(f.identidadeParaLembrar(ant, 'OUTRO', '21998765432'), { ...ant, whatsapp: '5521998765432' });
});
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implementar a identificação dentro de `colegas.js`.**
  - Sai o redirecionamento para `#identificacao` e o `C.local.set('cinf.retorno', …)` de `colegas.js`. O tratamento de `cinf.retorno` em `autocadastro.js` fica, para abas antigas.
  - Se `precisaIdentificarParaLembrar(C.informante())`, a tela desenha antes, na mesma rota:
    - título `Antes, quem está lembrando?`;
    - campo `Seu nome de guerra` (`validarNomeGuerra`);
    - o campo `campoWhatsApp` de `IdentidadeRapida`, com rótulo `Seu WhatsApp` e nota `Não aparece para ninguém. Serve para saber quem lembrou.` (adicionar os parâmetros opcionais `rotulo` e `nota` a `campoWhatsApp(id, inicial, opcoes)`);
    - botão `Continuar`, que chama `C.salvarInformante(identidadeParaLembrar(C.informante(), nome, zap))` e desenha a lista.
  - Com identidade, a lista abre direto.
- [ ] **Step 4: Implementar a linha compacta** em `linhaEl`.
  - Cada linha, de cima para baixo:
    1. o campo de nome, com `aria-label` `Nome de guerra, linha N` e placeholder `Nome de guerra`, e ao lado o botão `✕` (`aria-label` `Remover linha N`, 48×48 px);
    2. os postos `Cap · Maj · TC · Cel`, como hoje (`.posto-grade`);
    3. as funções `Instrutor · QEMA 2 · Cmt do Curso · Outra`, numa grade 2×2 (`.funcao-grade`), com o campo `Qual função?` logo abaixo quando é Outra;
    4. um select pequeno `Turma (opcional)`, com `Não sei` mais os anos, como em `opcoesTurma()`.
  - Saem o cabeçalho `Nº 01`, os botões `mudar ›` e `informar ›` e o `WeakSet abertos`.
  - A linha gravada vira uma linha única: `✓ <rotulo(...)> · <FUNCOES[funcao] ou funcaoOutra>`.
  - O texto `+ Mais uma linha` passa a `+ Mais um colega`. Enter no nome continua abrindo a próxima linha.
  - `Colar lista`, o envio, os lotes, `conferirLista` e o rascunho não mudam.
  - CSS: tirar o que só servia ao cartão antigo; `.funcao-grade .escolhas` em `grid-template-columns: 1fr 1fr`.
- [ ] **Step 5: Verificar no navegador** (aba nova, sem identidade, POST substituído):
  - `#colegas/2009` pede nome e WhatsApp e volta à lista;
  - três colegas com Enter, um deles QEMA 2 e outro com turma;
  - Enviar → tela de sucesso;
  - abrir `#colegas/2010` na mesma aba não pede identificação de novo;
  - sem rolagem horizontal em 360 px;
  - `npm test` → PASS.
- [ ] **Step 6:** Commit: `feat: lembrar colegas sem autocadastro, com posto, função e turma à vista em cada linha`.

---

### Task 5: Painel do gestor com dados brutos

**Files:**
- Modify: `src/quadro.js`, `web/telas/gestor.js` (reescrita), `web/styles.css` (bloco do painel do gestor)
- Test: `src/quadro.test.js`

**Interfaces — Produces** (em `quadro.js`, exportados):
- `Linha = { passagemId, ano: number, posto: string /* postos com '/' */, nome: string, turma: number|null, funcao: string /* rótulos com ' e '; OUTRA usa funcaoOutra ou 'Outra' */, status: string, situacao: string /* ROTULOS_STATUS[status] */, autodeclarado: boolean }`
- `linhasDoRegistro(publico): Linha[]`: uma por passagem de `publico.passagens`, com o militar vindo de `publico.militares`. Ordem: ano decrescente; depois `semAcento(nome)` crescente.
- `filtrarLinhas(linhas, f: { ano: number|null, nome: string, status: string }): Linha[]`:
  - `ano` nulo = todos;
  - `nome` = trecho procurado, sem acento e sem diferença de caixa;
  - `status` `''` = todas, ou então `CONFIRMADO`, `PENDENTE` ou `DIVERGENTE`.
- `csvDoRegistro(linhas): string`:
  - começa com `﻿`, usa `;` como separador e `\r\n` como fim de linha, sem `\r\n` no final;
  - cabeçalho `Ano;Posto;Nome;Turma;Função;Situação`;
  - turma nula sai vazia; a Situação é `situacao`, mais ` (autodeclarado)` quando é o caso;
  - célula que começa com `=`, `+`, `-`, `@` ou tab ganha `'` na frente;
  - célula com `;`, `"` ou quebra de linha vai entre aspas, com `"` dobrada.
- Saem `situacaoDoAno`, `porDecada` e `paraDecidir` (código, export e testes). `contagemStatus` fica.

- [ ] **Step 1: Testes que falham** em `src/quadro.test.js`, usando o construtor `pub(...)` que o arquivo já tem:

```js
const P = pub([mil('m1', 'SILVA', 1998), mil('m2', 'ARAÚJO'), mil('m3', '=CMD')], [
  pas('p1', 'm1', 2009, { postos: ['Cap', 'Maj'], autodeclarado: true }),
  pas('p2', 'm2', 2010, { postos: ['TC'], funcoes: ['QEMA2'], status: 'PENDENTE' }),
  pas('p3', 'm3', 2009, { postos: ['Maj'], funcoes: ['OUTRA'], funcaoOutra: 'Chefe; adjunto', status: 'DIVERGENTE' })]);
test('linhas_do_registro', () => {
  const l = q.linhasDoRegistro(P);
  assert.deepEqual(l.map((x) => [x.ano, x.nome]), [[2010, 'ARAÚJO'], [2009, '=CMD'], [2009, 'SILVA']]);
  assert.deepEqual(l[2], { passagemId: 'p1', ano: 2009, posto: 'Cap/Maj', nome: 'SILVA', turma: 1998, funcao: 'Instrutor',
    status: 'CONFIRMADO', situacao: 'confirmado', autodeclarado: true });
  assert.equal(l[0].situacao, 'a confirmar');
});
test('filtrar_por_nome_ignora_acento_e_caixa', () => {
  const l = q.linhasDoRegistro(P);
  assert.deepEqual(q.filtrarLinhas(l, { ano: null, nome: 'araujo', status: '' }).map((x) => x.nome), ['ARAÚJO']);
  assert.equal(q.filtrarLinhas(l, { ano: 2009, nome: '', status: '' }).length, 2);
  assert.deepEqual(q.filtrarLinhas(l, { ano: null, nome: '', status: 'DIVERGENTE' }).map((x) => x.nome), ['=CMD']);
});
test('csv_neutraliza_formula', () => {
  const csv = q.csvDoRegistro(q.linhasDoRegistro(P));
  assert.equal(csv, '﻿Ano;Posto;Nome;Turma;Função;Situação\r\n'
    + '2010;TC;ARAÚJO;;QEMA 2;a confirmar\r\n'
    + "2009;Maj;'=CMD;;\"Chefe; adjunto\";há informações diferentes\r\n"
    + '2009;Cap/Maj;SILVA;1998;Instrutor;confirmado (autodeclarado)');
});
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar as três funções e remover as três antigas, com seus testes.
- [ ] **Step 4: Reescrever `gestor.js`.** O carregamento, o "Acesso restrito", o "Tentar de novo", `MARCA` e `RODAPE` ficam como estão. O título passa a `Registros`. De cima para baixo:
  1. **Contagens**, com `kpi(...)`, sem frações:
     - `Registros` = `contagemStatus(publico).total`;
     - `Militares` = `publico.militares.length`;
     - `A confirmar` = `pendente`, em âmbar;
     - `Informações diferentes` = `divergente`, em vermelho.
  2. **Filtros:**
     - select `Ano`: `Todos`, mais os anos presentes, em ordem decrescente;
     - campo `Nome`, com placeholder `Parte do nome`;
     - select `Situação`: `Todas`, `confirmado`, `a confirmar`, `há informações diferentes`.
     - Abaixo, `Mostrando N de M registros`.
     - Mudar um filtro redesenha só a tabela e a contagem. O campo de nome não perde o foco.
  3. **Tabela** `<table class="tabela-registro">`, dentro de `<div class="tabela-rolagem">` (`overflow-x: auto`):
     - cabeçalhos `Ano`, `Posto`, `Nome`, `Turma`, `Função`, `Situação`;
     - turma nula aparece como `—`; a Situação usa `ui.selo(status, autodeclarado)`;
     - sem linhas: `Nenhum registro com esses filtros.`
  4. **Ações:**
     - `Baixar (CSV)` baixa as linhas **filtradas** com `Blob` e `a[download]`, no arquivo `registro-cinf-AAAA-MM-DD.csv`. *Ruling: baixa o que está na tela; sem filtro, baixa tudo.*
     - `Ver o quadro por ano` → `#quadro/<chave>`.
  - CSS: remover as regras de `.barras`, `.barra-*` (só as do painel: `.barra-topo` e `.barra-acao` ficam), `.regua*`, `.cel*`, `.legenda` e `.decidir*`, inclusive da lista da linha 39–40. Adicionar `.filtros`, `.tabela-rolagem` e `.tabela-registro`, com bordas finas, `th` à esquerda e linhas de ≥ 48 px.
- [ ] **Step 5: Verificar no navegador.**
  - `fetch` de `?acao=dados` substituído por um fixture com 3 militares e 4 passagens, um deles com nome `=CMD`.
  - O painel abre com as quatro contagens.
  - O filtro `araujo` deixa uma linha.
  - O CSV baixado tem o BOM e `'=CMD`.
  - Em 375 px a página não rola na horizontal; a tabela rola dentro da caixa.
  - `npm test` → PASS.
- [ ] **Step 6:** Commit: `feat: painel do gestor em tabela com filtros e CSV; saem barras, régua e Para decidir`.

---

### Task 6: Reimplantar o backend e publicar o site (operação, com o OK do usuário)

- [ ] **Step 1:** Pedir ao usuário, no chat, o OK para reimplantar o Apps Script e publicar o site.
- [ ] **Step 2: Apps Script** (editor já aberto no painel do navegador, conta do projeto; o usuário faz qualquer login):
  - no `Código.gs`, via `window.monaco.editor.getModels()[0]`, aplicar substituições exatas;
  - antes de cada uma, conferir que o trecho antigo aparece **uma vez só**:
    - inserir a função `celularBR` (com a lista de DDDs) logo depois de `function normalizarWhatsApp…}`;
    - em `normalizarWhatsApp`, logo depois da linha `let d = String(s == null ? '' : s).replace(/\D/g, '');`, inserir `  if (d.length === 12 && d[0] === '0') d = d.slice(1);` (linha exata de `src/core.js`; sem ela o portão aceita `0XX 9…` mas a normalização devolve null);
    - trocar `const wa = normalizarWhatsApp(inf.whatsapp);\n  if (!wa) { res.ok = false; res.erros.push('Informe um WhatsApp válido'); return res; }` pela versão da Task 1;
  - conferir que o texto final do editor contém os três trechos exatamente como em `src/core.js` e `src/regras.js`;
  - salvar (cmd+s) → Implantar → Gerenciar implantações → lápis → **Nova versão** → Implantar. Esperado: `v1 backend` passa a Versão 4, com a mesma URL.
- [ ] **Step 3:** `curl -sL "<WEBAPP_URL>?acao=basico"` → `"ok":true`. Nenhum POST de teste no backend real.
- [ ] **Step 4:** `git push origin impl/tasks-1-5:main` → o GitHub Actions publica. Abrir https://cinf-instrucoes.github.io/memoria-instrutores-cinf/ e conferir, no código servido, que existe `celularBR`.

### Task 7: Refazer as capturas e os vídeos (operação)

- [ ] **Step 1:** Atualizar `docs/video/roteiro.md` só nas cenas que mostram identificação de outra pessoa, função, "Lembrar colegas" e o painel. Mostrar o texto novo ao usuário antes de gerar o áudio.
- [ ] **Step 2:** Gerar o áudio só das cenas alteradas, pelo método gratuito por cena no HeyGen, com a voz Afonso (memória `voz-e-estilo-de-video`).
- [ ] **Step 3:** Recapturar as telas com `cenas.py` (iframe de tamanho exato mais crop), ajustar `INSTR` e `GEST` em `montar.py` e remontar `docs/video/instrutor.mp4` e `docs/video/gestor.mp4`. Entregar os dois ao usuário para aprovação.
