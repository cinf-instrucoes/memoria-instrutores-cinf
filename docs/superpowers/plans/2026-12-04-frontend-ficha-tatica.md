# Frontend "Ficha tática" — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A página mobile da Memória dos Instrutores do C Inf faz o seguinte: identificação, autocadastro, lembrar colegas, quadro por ano, confirmação, contestação e sucesso. Ela fala com o Web App já implantado e usa o visual "ficha tática".

**Architecture:** HTML/CSS/JS puro, sem build e sem dependências. A lógica de tela que dá para testar fica em `src/fluxo.js`, testado em Node junto com os módulos existentes. O DOM é montado só por `web/ui.js`, sempre com `textContent` e nunca com `innerHTML`. Um script `build-site` monta `_site/`, que é o mesmo artefato do servidor local e do GitHub Pages (Task 10 da Linha de Ação).

**Tech Stack:** HTML5, CSS com variáveis, JS ES2019 em scripts globais (UMD mínimo igual a `src/`), Node ≥ 18 (`node --test`).

**Spec:**
- Design visual: `docs/superpowers/specs/2026-12-04-frontend-ficha-tatica-design.md`.
- Fluxos, textos e regras: `docs/superpowers/plans/2026-12-03-linha-de-acao-registro-instrutores-cinf.md`, Tasks 7–9 e Global Constraints.

Este plano **substitui** as Tasks 7–9 da Linha de Ação. As Tasks 10–12 de lá continuam valendo.

## Global Constraints

### Herdadas da Linha de Ação

- Idioma pt-BR.
- Postos `Cap`, `Maj`, `TC`, `Cel`. Dois postos no mesmo ano são exibidos com `/`.
- Funções: rótulos `Cmt do Curso`, `QEMA 2`, `Instrutor`, `Outra`. Descrições em `FUNCOES_DESC`.
- Status na tela, sempre pelos rótulos amigáveis: `confirmado`, `a confirmar`, `há informações diferentes`, `rejeitado`, e o selo `autodeclarado`. Os termos internos nunca aparecem.
- Textos fixos:
  - botão de corroboração: exatamente `Eu servi com ele em {ano}`;
  - rótulo da turma: `Ano em que foi declarado Aspirante`;
  - pergunta do período: `Anos em que você foi instrutor do Curso de Infantaria (não conta outras funções na EsAO)`;
  - rodapé de toda tela: `Iniciativa de ex-instrutores · registro colaborativo, não oficial`.
- Nunca exibir nem guardar fora do aparelho do próprio informante: WhatsApp de terceiros, token, nota, nome completo.
- Acessibilidade:
  - corpo ≥ 18 px;
  - alvos de toque ≥ 48 px (botão principal ≥ 56 px);
  - sem rolagem horizontal em 360 px;
  - fonte do sistema ampliada sem cortes.
- Sem dependências externas: nenhuma fonte, CDN ou biblioteca. `<meta name="robots" content="noindex">`.
- `WEBAPP_URL = https://script.google.com/macros/s/AKfycbw--2ivQKyozWwIvCGjJAyYCl4DQejyzKgZQDs4erR_iTH1wtsTr1pcy8cOfQvU_rwy/exec`
- POST com `Content-Type: text/plain;charset=utf-8`, para não disparar preflight de CORS.

### Do design aprovado

- **Tokens de cor, exatos:**
  - `--areia #F2EEE3`, `--papel #FBF9F3`, `--tinta #1F2A1C`, `--tinta-2 #5A6150`, `--oliva #3F4B2B`;
  - `--ouro #A8873A` **nunca em texto**;
  - `--ouro-texto #7A5F22`, `--ok #2F6B3A`;
  - `--pend #7A4E00` com `--pend-fundo #FFF1CC`;
  - `--div #9B2C1F` com `--div-fundo #FBE9E5`.
- **Fontes:**
  - texto: `-apple-system, "Segoe UI", Roboto, sans-serif`, 18 px (1.125rem), `line-height` 1.5;
  - registro (anos, postos, contadores, etapa, turma): `ui-monospace, "SF Mono", "Roboto Mono", Menlo, monospace`.
- Títulos e rótulos de seção em MAIÚSCULAS com `letter-spacing: .08em`, peso 700. A frase de revisão e os textos longos não ficam em maiúsculas. Tamanhos em `rem`.
- Raio de 4 px. Cartão "ficha" com cantos em colchete dourados, feitos com pseudo-elementos. Grade de fundo com 2–3 % de opacidade. Marcador `▸` em ouro.
- Barra superior oliva: `MEMÓRIA DOS INSTRUTORES · C INF` à esquerda e a etapa em monoespaçada à direita.
- Transições de 150 ms só de cor e opacidade; nenhuma com `prefers-reduced-motion`. Sem modo escuro.

## Review Focus

1. **Nome com HTML ou script digitado por alguém** (`<img src=x onerror=alert(1)>`) aparece literalmente em toda tela e nunca executa. Coberto pelo teste `web_nao_usa_innerHTML` (Task F2) e pela vitrine.
2. **Apps Script lento (3–8 s na primeira chamada) ou sem sinal no envio:**
   - a tela abre na hora;
   - o envio tenta de novo após 1 s, 3 s e 9 s **com o mesmo `idEnvio`**;
   - na falha final aparece `Sem conexão. Seus dados estão guardados neste aparelho — toque para tentar de novo.` e o rascunho fica preservado.

   Testes `retentativa_mantem_idEnvio` e `retentativa_desiste_apos_3` (Task F1).
3. **localStorage indisponível** (navegador interno do WhatsApp, modo privado): a página funciona sem rascunho e sem erro. Teste `armazenamento_tolera_storage_quebrado` (Task F1).
4. **Toque duplo em "Enviar"** não cria envio duplicado: o botão é desabilitado enquanto envia e o `idEnvio` é gerado uma vez por envio lógico. Teste `retentativa_mantem_idEnvio` mais a verificação manual na Task F3.
5. **Voltar do WhatsApp depois de "Avisar"** mantém a tela de sucesso, com o primeiro marcado `avisado ✓`. Teste `sucesso_marca_avisado` (Task F1) e verificação manual na Task F5.

---

## Estrutura de arquivos

```
src/fluxo.js / fluxo.test.js     # lógica de tela pura (Node + navegador)
src/web-seguranca.test.js        # varre web/ proibindo innerHTML & cia.
scripts/build-site.mjs           # web/* + src/{core,periodo,regras,quadro,mensagens,fluxo}.js → _site/
web/index.html  styles.css  config.js
web/ui.js                        # componentes (único lugar que cria DOM)
web/app.js                       # CINF: roteador, api, local, informante
web/telas/inicio.js  vitrine.js  identificacao.js  autocadastro.js  colegas.js  quadro.js  confirmar.js  sucesso.js
```

O `index.html` carrega, nesta ordem:
1. `src/core.js`, `src/periodo.js`, `src/regras.js`, `src/quadro.js`, `src/mensagens.js`, `src/fluxo.js`;
2. `config.js`, `ui.js`, `app.js`;
3. `telas/*.js`.

Cada tela é um global `Tela<Nome> = { render(el, params) }`. O `.gitignore` ganha `_site/`.

---

### Task F1: Lógica de tela pura (`src/fluxo.js`)

**Files:** Create `src/fluxo.js`, `src/fluxo.test.js`; Modify `src/carregamento.test.js` (incluir `fluxo.js` **só** na ordem `navegador`; não vai para o Apps Script, então `build-gas.mjs` não muda)

**Interfaces:**
- Consumes: `periodoParaAnos`, `validarPeriodo` (periodo.js); `chaveNome`, `validarItem` (core.js); `rotulo` (quadro.js).
- Produces (todas globais + `module.exports`):
  - `Periodo = {chegada, saida, postoInicial, anoPromocao: number|null}`
  - `validarPeriodos(periodos: Periodo[], anoAtual): {erros: string[], avisos: string[]}`: junta `validarPeriodo` de cada período (com `funcao:'INSTRUTOR'`) e soma o erro `Os períodos se sobrepõem em {anos com ", "}`.
  - `itensDoAutocadastro(periodos: Periodo[], funcoesPorAno: {[ano]: {funcoes: string[], funcaoOutra?: string}}, eu: {nomeGuerra, turma, chave: string|null}): ItemRegistro[]`, em ordem crescente de ano. A função padrão é `['INSTRUTOR']`; `funcoesPorAno[ano]` substitui. Cada item recebe `nomeGuerra`, `turma` e, se houver, `chave` de `eu`.
  - `montarSubmissao(tipo, idEnvio, informante, corpo): Submissao` = `{tipo, idEnvio, informante, ...corpo}`.
  - `LinhaColega = {nomeGuerra, posto, funcao, funcaoOutra?, turma: number|null, chave: string|null, estado?: 'NOVA'|'GRAVADA'|'ERRO', erro?: string}`
  - `itensDasLinhas(linhas: LinhaColega[], ano): {itens: ItemRegistro[], indices: number[]}`: ignora linhas com nome vazio e já `GRAVADA`; `postos: [posto]`, `funcoes: [funcao]`; `indices[i]` é a posição da linha original.
  - `aplicarResultado(linhas, indices, resultado): LinhaColega[]`, uma cópia: `itens[k].ok` → linha `indices[k]` vira `GRAVADA`; senão `ERRO` com `erro = itens[k].erros.join(' ')` (D1).
  - `identidadeExistente(nomeGuerra, turma, publico): {chave, rotulo, anos: number[]}|null`: mesmo `chaveNome` e mesma turma (B3).
  - `estadoSucesso(resultado, nEnviados): {gravados: number, aConfirmar: number, avisar: {rotulo, token, avisado: false}[]}`. `gravados` conta os `itens[].ok`; `aConfirmar` = `avisar.length`.
  - `marcarAvisado(estado, token)`: cópia com `avisado: true` naquele token.
  - `decisoesConfirmacao(escolhas: {[passagemId]: 'CERTO'|'NAO_FUI'|{postos, funcoes}}): {passagemId, aceita, postos?, funcoes?}[]`: `CERTO` → `aceita:true`; `NAO_FUI` → `aceita:false`; objeto → `aceita:true` com os valores corrigidos.
  - `comRetentativa(fn: () => Promise<T>, esperas: number[] = [1000, 3000, 9000], dormir: (ms) => Promise<void>): Promise<T>`: chama `fn`; se rejeitar, dorme `esperas[i]` e tenta de novo; depois da última rejeita com o último erro.
  - `criarArmazenamento(storage): {get(chave), set(chave, valor), remover(chave)}`: JSON com try/catch em tudo. Com o storage quebrado, `get` retorna `null` e `set`/`remover` não lançam.
  - `novoIdEnvio(): string`: `crypto.randomUUID()` quando existe; senão `Date.now().toString(36) + Math.random().toString(36).slice(2)`.

- [ ] **Step 1: Testes que falham** em `src/fluxo.test.js`:

```js
const test = require('node:test'); const assert = require('node:assert/strict');
const f = require('./fluxo.js'); // fluxo.js importa core/periodo/quadro no topo, no mesmo padrão de regras.js:
// if (typeof require === 'function' && typeof module !== 'undefined') { Object.assign(globalThis, require('./core.js'), ...); }
const P = (chegada, saida, anoPromocao = null) => ({ chegada, saida, postoInicial:'Cap', anoPromocao });
const eu = { nomeGuerra:'SILVA', turma:1998, chave:null };
test('periodos_sobrepostos', () => {
  assert.match(f.validarPeriodos([P(2008,2010), P(2010,2011)], 2026).erros.join(), /sobrepõem em 2010/);
  assert.deepEqual(f.validarPeriodos([P(2008,2009), P(2012,2012)], 2026).erros, []);
});
test('itens_do_autocadastro_com_funcao_por_ano', () => {
  const it = f.itensDoAutocadastro([P(2008,2010,2009)], { 2010:{ funcoes:['QEMA2'] } }, eu);
  assert.deepEqual(it.map(i => [i.ano, i.postos.join('/'), i.funcoes[0]]),
    [[2008,'Cap','INSTRUTOR'],[2009,'Cap/Maj','INSTRUTOR'],[2010,'Maj','QEMA2']]);
  assert.equal(it[0].nomeGuerra, 'SILVA'); assert.equal(it[0].turma, 1998);
});
test('linhas_ignoram_vazias_e_gravadas_e_resultado_por_linha', () => {
  const linhas = [{ nomeGuerra:'LIMA', posto:'Cap', funcao:'INSTRUTOR', turma:null, chave:null },
    { nomeGuerra:'  ', posto:'Cap', funcao:'INSTRUTOR', turma:null, chave:null },
    { nomeGuerra:'ROCHA', posto:'Maj', funcao:'INSTRUTOR', turma:null, chave:null, estado:'GRAVADA' },
    { nomeGuerra:'COSTA', posto:'Cap', funcao:'INSTRUTOR', turma:1960, chave:null }];
  const { itens, indices } = f.itensDasLinhas(linhas, 2009);
  assert.deepEqual(indices, [0, 3]); assert.equal(itens[0].ano, 2009);
  const r = f.aplicarResultado(linhas, indices, { itens:[{indice:0, ok:true, erros:[]}, {indice:1, ok:false, erros:['Turma inválida']}] });
  assert.equal(r[0].estado, 'GRAVADA'); assert.equal(r[3].estado, 'ERRO'); assert.equal(r[3].erro, 'Turma inválida');
  assert.equal(linhas[0].estado, undefined); // não altera a entrada
});
test('identidade_existente', () => {
  const pub = { militares:[{ chave:'m1', nomeGuerra:'SILVA', turma:1998 }],
    passagens:[{ chave:'m1', ano:2009, postos:['Cap'], funcoes:['INSTRUTOR'], status:'CONFIRMADO' }] };
  assert.deepEqual(f.identidadeExistente('Silva', 1998, pub).anos, [2009]);
  assert.equal(f.identidadeExistente('Silva', 1999, pub), null);
});
test('sucesso_marca_avisado', () => {
  const e = f.estadoSucesso({ itens:[{ok:true},{ok:true}], avisar:[{rotulo:'Cap LIMA', token:'t1'},{rotulo:'Maj COSTA', token:'t2'}] }, 2);
  assert.equal(e.gravados, 2); assert.equal(e.aConfirmar, 2);
  const m = f.marcarAvisado(e, 't1');
  assert.deepEqual(m.avisar.map(a => a.avisado), [true, false]); assert.equal(e.avisar[0].avisado, false);
});
test('decisoes_confirmacao', () => {
  assert.deepEqual(f.decisoesConfirmacao({ p1:'CERTO', p2:'NAO_FUI', p3:{ postos:['Maj'], funcoes:['INSTRUTOR'] } }), [
    { passagemId:'p1', aceita:true }, { passagemId:'p2', aceita:false },
    { passagemId:'p3', aceita:true, postos:['Maj'], funcoes:['INSTRUTOR'] }]);
});
test('retentativa_mantem_idEnvio', async () => {
  const vistos = []; let n = 0; const sub = { idEnvio: f.novoIdEnvio() };
  const r = await f.comRetentativa(() => { vistos.push(sub.idEnvio); return ++n < 3 ? Promise.reject(new Error('rede')) : Promise.resolve('ok'); }, [1,1,1], () => Promise.resolve());
  assert.equal(r, 'ok'); assert.equal(new Set(vistos).size, 1); assert.equal(vistos.length, 3);
});
test('retentativa_desiste_apos_3', async () => {
  let n = 0; const esperas = [];
  await assert.rejects(f.comRetentativa(() => { n++; return Promise.reject(new Error('rede')); }, [1000,3000,9000], (ms) => { esperas.push(ms); return Promise.resolve(); }), /rede/);
  assert.equal(n, 4); assert.deepEqual(esperas, [1000,3000,9000]);
});
test('armazenamento_tolera_storage_quebrado', () => {
  const quebrado = { getItem(){ throw new Error('x'); }, setItem(){ throw new Error('x'); }, removeItem(){ throw new Error('x'); } };
  const a = f.criarArmazenamento(quebrado);
  assert.equal(a.get('k'), null); assert.doesNotThrow(() => a.set('k', {a:1})); assert.doesNotThrow(() => a.remover('k'));
  const mem = {}; const ok = f.criarArmazenamento({ getItem:k => k in mem ? mem[k] : null, setItem:(k,v) => { mem[k] = v; }, removeItem:k => { delete mem[k]; } });
  ok.set('k', {a:1}); assert.deepEqual(ok.get('k'), {a:1});
});
```

- [ ] **Step 2:** `npm test` → FAIL (`fluxo.js` inexistente).
- [ ] **Step 3:** Implementar `src/fluxo.js`. Os nomes das funções não podem colidir com globais existentes; o teste de carregamento verifica.
- [ ] **Step 4:** Incluir `fluxo.js` na ordem `navegador` de `src/carregamento.test.js`. `npm test` → PASS.
- [ ] **Step 5:** `git add src/fluxo* src/carregamento.test.js && git commit -m "feat: lógica de tela do frontend"`

---

### Task F2: Base visual, componentes, roteador e tela inicial

**Files:**
- Create: `scripts/build-site.mjs`, `web/index.html`, `web/styles.css`, `web/config.js`, `web/ui.js`, `web/app.js`, `web/telas/inicio.js`, `web/telas/vitrine.js`, `src/web-seguranca.test.js`.
- Modify: `package.json` (scripts `"site": "node scripts/build-site.mjs"`, `"serve": "npm run site && python3 -m http.server 8080 -d _site"`), `.gitignore` (`_site/`).

**Interfaces:**
- Consumes: tudo da Task F1; `montarQuadro`, `resumoCobertura` (quadro.js); `ROTULOS_STATUS`, `ROTULO_AUTODECLARADO` (core.js).
- Produces:
  - `window.CINF = {WEBAPP_URL, URL_SITE, ANO_INICIAL: 1990}` (config.js). `URL_SITE` vale `location.origin + location.pathname` até a Task 10.
  - **`ui`** (global, em `ui.js`; o único lugar que cria elementos; texto sempre por `textContent`):
    - `ui.el(tag, attrs, ...filhos)`: filhos string viram nós de texto; `attrs.on*` vira listener.
    - `ui.tela({titulo, etapa?: [n, total], voltar?: () => void, corpo: Node[], acao?: Node}): Node`: layout padrão com barra superior, Voltar, título em MAIÚSCULAS, corpo, barra de ação fixa e rodapé.
    - `ui.botao(texto, onClick, {tipo: 'principal'|'secundario'|'escolha', desabilitado?})`
    - `ui.escolhas(opcoes: {valor, rotulo, desc?}[], selecionados: any[], onMudar(selecionados), {multi?: boolean})`
    - `ui.campo({id, rotulo, tipo: 'text'|'tel'|'select', valor, opcoes?, nota?, erro?, onInput, onEnter?})`
    - `ui.ficha(titulo, filhos)`, `ui.selo(status, autodeclarado)`, `ui.erro(msg)`, `ui.aviso(msg)`, `ui.carregando(texto)`.
  - **`CINF`** (em `app.js`):
    - `CINF.api.dados()`, com cache em memória e `Promise` única compartilhada;
    - `CINF.api.confirmacao(token)`;
    - `CINF.api.enviar(sub)`, usando `comRetentativa` e lançando `Error('SEM_CONEXAO')` na falha final;
    - `CINF.local = criarArmazenamento(localStorage-ou-null)`;
    - `CINF.ir(hash)`, `CINF.informante()`, `CINF.salvarInformante(inf)`;
    - roteador por `hashchange`. Rotas: `#inicio` (padrão), `#vitrine`, `#identificacao`, `#autocadastro`, `#colegas/<ano>`, `#quadro`, `#quadro/<ano>`, `#confirmar/<token>`, `#sucesso`. Rota desconhecida → `#inicio`.

- [ ] **Step 1: Teste que falha** `src/web-seguranca.test.js`. Ele varre recursivamente `web/**/*.js` e `web/index.html` e falha se encontrar qualquer um destes:
  - `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`;
  - `http://` ou `https://` fora de `config.js`, exceto `https://wa.me/`.

  Nome do teste: `web_nao_usa_innerHTML`. Com `web/` ainda vazio, o teste deve **falhar** com "web/ não encontrado", para que a pasta não fique sem ser verificada.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** `build-site.mjs` limpa `_site/`, copia `web/` inteiro e os 6 módulos de `src/` (sem os `.test.js`) para `_site/src/`.
- [ ] **Step 4:** `styles.css` com os tokens e todos os componentes do design: barra superior, ficha com cantos em colchete, grade de fundo, botões, escolhas, campos, selos, erro, aviso, barra de ação fixa e rodapé. Tamanhos em `rem` e `@media (prefers-reduced-motion)`.
- [ ] **Step 5:** `index.html` (com `lang="pt-BR"`, viewport, noindex, `og:title` "Memória dos Instrutores do C Inf" e os scripts na ordem da Estrutura), mais `config.js`, `ui.js` e `app.js`.
- [ ] **Step 6:** Tela `inicio.js`:
  - barra `▸ {militares} MILITARES · {anosComCmt}/{anos} ANOS C/ CMT`, vinda de `resumoCobertura` (`▸ CARREGANDO…` enquanto o backend não responde);
  - três botões: `Registrar meus anos` → `#identificacao`; `Lembrar de colegas` → `#colegas/<anoDeAbertura>`; `Ver o quadro por ano` → `#quadro`.

  Tela `vitrine.js` (rota não linkada): todos os componentes e estados, inclusive um selo de cada status, uma ficha com Cmt, QEMA 2 e lacuna, erro, aviso, e o nome `<img src=x onerror=alert(1)>` renderizado.
- [ ] **Step 7:** `npm test` → PASS.
- [ ] **Step 8: Verificação manual** (`npm run serve`, navegador em 360×740 e 375×812):
  - `#inicio` mostra o contador real do Web App (`0 MILITARES · 0/37 ANOS C/ CMT`) e nenhum erro no console;
  - `#vitrine`: o nome malicioso aparece como texto; contraste e tamanhos conferem com o design; não há rolagem horizontal;
  - fonte do sistema em 200 %: nada cortado;
  - Lighthouse de acessibilidade ≥ 95.
- [ ] **Step 9:** `git add -A web scripts src/web-seguranca.test.js package.json .gitignore && git commit -m "feat: base visual ficha tática, componentes e tela inicial"`

---

### Task F3: Identificação e autocadastro

**Files:** Create `web/telas/identificacao.js`, `web/telas/autocadastro.js`; Modify `web/index.html` (scripts)

**Interfaces:**
- Consumes: `ui.*`, `CINF.*` (F2); `validarPeriodos`, `itensDoAutocadastro`, `montarSubmissao`, `identidadeExistente`, `novoIdEnvio` (F1); `normalizarWhatsApp`, `FUNCOES`, `FUNCOES_DESC`, `POSTOS` (core); `lacunasCurtas`, `fraseRevisao` (periodo); `resumoAno`, `montarQuadro` (quadro).
- Produces:
  - local `cinf.informante` = `Informante` da Linha de Ação;
  - local `cinf.identidades` (`string[]`);
  - local `cinf.rascunho.autocadastro`;
  - `cinf.sucesso` gravado para a Task F5.

Fluxo, com uma pergunta por tela, a etapa `ETAPA n/6` na barra e Voltar sempre visível:
1. **`PARA QUEM É ESTE REGISTRO?`** Escolhas `Para mim` / `Para outra pessoa`.
2. **`QUEM É VOCÊ?`** Campos:
   - `Nome de guerra`;
   - `Ano em que foi declarado Aspirante` (select de 1960 até `anoAtual − 5`; opção `1998 — Turma <nome>` quando `turmas` tem o nome);
   - `WhatsApp`, com a nota `Não aparece para ninguém. Serve para confirmar que é você.` e erro `Informe um WhatsApp válido` quando `normalizarWhatsApp` for nulo.

   Em *Para outra pessoa*: esta tela pede os dados do colega (turma opcional, com a opção `Não sei`), e uma tela seguinte, `E VOCÊ, QUEM É?`, pede os de quem preenche.

   **B3:** se `identidadeExistente` achar alguém, mostrar a ficha `Já existe {rotulo}, instrutor {anos}. É você?`. "Sim" usa aquela `chave`; "Não" exige o campo `Nome completo`.
3. **Pergunta do período (texto exato da Global Constraints):**
   - selects `Cheguei em` / `Saí em`, de 1990 até `anoAtual`;
   - `+ Adicionar outro período`;
   - abaixo, uma ficha compacta por ano do período com `resumoAno`;
   - erros e avisos de `validarPeriodos`.
4. **`POSTO AO CHEGAR`**: escolhas `POSTOS`. Depois, `Foi promovido nesse período? Em que ano?`, com `Não` e um botão para cada ano do período.
5. **`FUNÇÃO`**: o padrão é `Instrutor em todos os anos ✓`. `mudar em algum ano ›` abre, por ano, as escolhas de `FUNCOES` com `FUNCOES_DESC` sob cada uma. `Outra` abre o campo `Descreva a função`.
6. **`CONFIRA`**:
   - ficha com a `fraseRevisao` em texto normal e destaque (não em maiúsculas);
   - aviso de `lacunasCurtas`: `Você não informou {anos}. Foi instrutor nesses anos também?`, com o botão `Sim, incluir`;
   - botão principal `Está certo, enviar`.
- **Envio:**
  - gera `idEnvio` **uma vez** ao tocar e desabilita o botão (`ENVIANDO…`);
  - manda `REGISTRAR`;
  - no sucesso, grava `informanteChave` em `cinf.informante`, soma a chave a `cinf.identidades`, apaga o rascunho, grava `cinf.sucesso = estadoSucesso(...)` com `proximo: '#colegas/<primeiro ano>'` e vai para `#sucesso`;
  - com `SEM_CONEXAO`, mostra o texto do Review Focus 2 e um botão para tentar de novo, que **reusa o mesmo `idEnvio`**.
- **Rascunho:** é salvo a cada mudança. Ao abrir com rascunho, aparece a ficha `CONTINUAR DE ONDE PAROU?` com `Continuar` / `Começar de novo`.
- **Enter:** avança de campo e nunca envia.

- [ ] **Step 1:** `identificacao.js` (passos 1–2, incluindo a tela de quem preenche e B3).
- [ ] **Step 2:** `autocadastro.js` (passos 3–6, envio e rascunho).
- [ ] **Step 3:** `npm test` → PASS (inclui `web_nao_usa_innerHTML`).
- [ ] **Step 4: Verificação manual** contra o Web App real (`npm run serve`, 375×812):
  - período 2008–2010, promoção em 2009 e QEMA 2 em 2010: a revisão mostra exatamente `Cap, Instrutor, em 2008; Cap/Maj, Instrutor, em 2009; Maj, QEMA 2, em 2010. Turma 1998.` e o envio leva menos de 90 s;
  - fechar a aba no passo 4, reabrir, ver `CONTINUAR DE ONDE PAROU?` e continuar;
  - toque duplo em `Está certo, enviar`: um só registro no Log;
  - com a rede desligada (DevTools offline), aparece a mensagem de sem conexão; ao religar e tocar em tentar de novo, o registro grava uma única vez;
  - fonte a 200 % sem cortes.
  - **Apagar depois as linhas de teste da planilha.**
- [ ] **Step 5:** `git commit -m "feat: identificação e autocadastro"`

---

### Task F4: Lembrar colegas

**Files:** Create `web/telas/colegas.js`; Modify `web/index.html`

**Interfaces:**
- Consumes: `ui.*`, `CINF.*`; `itensDasLinhas`, `aplicarResultado`, `montarSubmissao`, `estadoSucesso`, `novoIdEnvio` (F1); `separarLista`, `POSTOS`, `FUNCOES` (core); `sugerirParaAno`, `continuaram`, `postoMaisComum`, `resumoAno`, `rotulo` (quadro).
- Produces: local `cinf.rascunho.colegas.<ano>` (`LinhaColega[]`); `cinf.sucesso`.

Tela `#colegas/<ano>`:
- Sem informante salvo, vai antes para `#identificacao`, que volta a esta rota depois.
- Ficha do ano no topo: `ANO {ano}` em monoespaçada grande, `resumoAno` e `‹ {ano-1}` / `{ano+1} ›`.
- Bloco `ESTES ESTAVAM EM {ano-1}. CONTINUARAM EM {ano}?`: escolhas múltiplas de `continuaram()`. Cada uma marcada vira linha com a `chave` e o posto informado.
- **Linhas rápidas:**
  - campo `Nome de guerra` (só ele obrigatório);
  - posto pré-selecionado com `postoMaisComum`, trocável por toque;
  - função padrão `Instrutor` (`mudar ›`);
  - turma `Não sei` por padrão (`informar ›`);
  - ao digitar 2 ou mais letras, até 5 botões de `sugerirParaAno` logo abaixo; escolher um preenche `chave`, nome e turma;
  - Enter cria a próxima linha e foca nela.
- `Colar lista`: abre um textarea; `separarLista` gera linhas para revisão (o posto vem do texto, quando houver).
- Barra fixa com `Enviar {n} nomes` (n = linhas não vazias e não gravadas):
  - envia `REGISTRAR` e aplica `aplicarResultado`;
  - linhas `GRAVADA` ficam com `✓ GRAVADO` e bloqueadas; linhas `ERRO` ficam com borda `--div` e a mensagem;
  - se todas gravaram, vai para `#sucesso` com `proximo: '#colegas/<ano+1>'`.
- Rascunho por ano a cada mudança. O mesmo tratamento de `SEM_CONEXAO` e `idEnvio` da F3.

- [ ] **Step 1:** implementar `colegas.js`.
- [ ] **Step 2:** `npm test` → PASS.
- [ ] **Step 3: Verificação manual:**
  - 10 nomes de um ano em menos de 2 min;
  - `Colar lista` com `Cap Silva, Maj. Costa; TC Lima e Silva` gera 3 linhas, inclusive `LIMA E SILVA`;
  - uma linha com turma inválida não impede as outras, e só ela fica destacada;
  - `‹ ›` troca de ano preservando o rascunho de cada um;
  - o bloco "Continuaram?" do ano seguinte lista os gravados.
  - **Apagar as linhas de teste.**
- [ ] **Step 4:** `git commit -m "feat: tela de colegas"`

---

### Task F5: Quadro, confirmação, contestação e sucesso

**Files:** Create `web/telas/quadro.js`, `web/telas/confirmar.js`, `web/telas/sucesso.js`; Modify `web/index.html`

**Interfaces:**
- Consumes: `ui.*`, `CINF.*`; `decisoesConfirmacao`, `marcarAvisado`, `montarSubmissao`, `novoIdEnvio` (F1); `montarQuadro`, `anoDeAbertura`, `rotulo` (quadro); `podeCorroborar` (regras); `linkWhatsApp`, `urlConfirmacao`, `textoPedidoConfirmacao`, `textoAvisoGrupo` (mensagens).
- Produces: `TelaContestar.abrir(passagem, rotulo, aoTerminar)`, usada pelo quadro e pela confirmação.

- **`#quadro` / `#quadro/<ano>`:**
  - abre em `anoDeAbertura`;
  - topo com seletor de ano, campo `Buscar nome` (filtra por `parecidos`) e escolha `Só o que falta`;
  - uma ficha por ano, no layout do design:
    - linha `CMT DO CURSO` e linha `QEMA 2` com rótulo em `--ouro-texto` e filete dourado;
    - `── INSTRUTORES (n) ──`, depois `OUTROS` e `A CONFIRMAR`;
    - selo em cada pessoa;
    - cada lacuna como faixa tracejada `LACUNA: CMT NÃO REGISTRADO` com `Você sabe? ›` → `#colegas/<ano>`;
  - em cada pessoa `a confirmar`, o botão `Eu servi com ele em {ano}`, **só** se `podeCorroborar(CINF.informante()?.chave, ano, passagens)` → `CORROBORAR`;
  - em toda pessoa, `Isso está errado / corrigir` → `TelaContestar`: motivos `Ano`, `Posto`, `Função`, `Nome`, `Não foi instrutor`, `Outro`, mais o campo `Explique` → `CONTESTAR`, com a mensagem `Obrigado. Vamos conferir.`.
- **`#confirmar/<token>`:**
  - `CINF.api.confirmacao`; token inválido → ficha `Link de confirmação inválido` e botão para o início;
  - pergunta `VOCÊ É O {rotulo}?`;
  - **Sim** → identifica (WhatsApp obrigatório, o mesmo componente da F3). Para cada ano: `Está certo` / `Corrigir` (escolhas de posto e função) / `Não fui instrutor neste ano`. Depois `CONFIRMAR` com `souEu:true` e `decisoesConfirmacao`;
  - **Não** → lista os anos em que `podeCorroborar` permite, com `Eu servi com ele em {ano}` → `CONFIRMAR` com `souEu:false`.
- **`#sucesso`:**
  - lê `cinf.sucesso`; sem ele → `#inicio`;
  - ficha `REGISTRO GRAVADO` com `Gravado: {gravados} registros; {aConfirmar} ficaram a confirmar.` e a linha `Os colegas que você lembrou ficam "a confirmar" até que eles mesmos ou dois colegas confirmem.`;
  - um botão `Avisar {rotulo}` por item, abrindo `linkWhatsApp(textoPedidoConfirmacao(rotulo, urlConfirmacao(URL_SITE, token)))`. Ele grava `marcarAvisado` **antes** de abrir o link e vira `avisado ✓`;
  - `Mandar uma mensagem só no grupo da turma` (`textoAvisoGrupo`);
  - botão principal `Continuar` → `proximo`.

- [ ] **Step 1:** `quadro.js` com `TelaContestar`. **Step 2:** `confirmar.js`. **Step 3:** `sucesso.js`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Verificação manual (Review Focus 5):**
  - informar 3 colegas e tocar `Avisar` no primeiro; o WhatsApp abre; ao voltar, a tela continua com o primeiro `avisado ✓` e os outros disponíveis (iPhone e Android, pelo navegador interno do WhatsApp);
  - `Eu servi com ele` não aparece para quem não serviu em ano ±1;
  - uma contestação vira `há informações diferentes` no quadro (depois do cache de até 5 min);
  - o link de confirmação respondido com "Não" não autoconfirma;
  - nenhum termo interno (`PENDENTE`, `DIVERGENTE`…) aparece em nenhuma tela;
  - Lighthouse de acessibilidade ≥ 95 no quadro.
  - **Apagar as linhas de teste.**
- [ ] **Step 6:** `git commit -m "feat: quadro, confirmação e sucesso"`

---

## Autorrevisão (feita)

- **Cobertura do design:**
  - tokens, fontes, maiúsculas, colchetes, grade e movimento → F2;
  - componentes → F2 (`ui`);
  - quadro como ficha → F5;
  - tela inicial → F2;
  - verificações de 360 px, 200 % e Lighthouse → F2, F3 e F5.
- **Cobertura das Tasks 7–9 da Linha de Ação:** A1–A9 → F3/F4; B2, B3 → F3; B5, B6 → F5; C1, C3–C10 → F2–F5; D1–D6 → F1/F3/F4.
- **Nomes consistentes:** `LinhaColega`, `estadoSucesso`, `marcarAvisado`, `comRetentativa`, `criarArmazenamento` e `SEM_CONEXAO` são usados do mesmo jeito em F1–F5.
