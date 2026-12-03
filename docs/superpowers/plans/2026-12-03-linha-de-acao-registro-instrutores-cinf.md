# Linha de Ação — Memória dos Instrutores do C Inf (Plano de Execução v2)

> Substitui o plano de 2026-11-24. Base de riscos: `docs/analise-de-riscos-preenchimento.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um link divulgado pelo WhatsApp em que ex-instrutores do Curso de Infantaria registram, de 1990 em diante, os próprios períodos como instrutor e os colegas de que se lembram. Deve ser rápido de preencher, resistente a erro de memória e a alguém se passar por outra pessoa. Registros de terceiros só valem após confirmação.

**Architecture:** Página estática mobile-first (HTML/JS puro, sem build) no GitHub Pages. Ela fala com um Web App do Google Apps Script que grava numa Planilha Google, que também é o painel dos curadores. Toda a regra de negócio fica em módulos JS puros em `src/`: normalização, período, regras de confirmação, quadro por ano e textos de WhatsApp. Esses módulos são testados em Node e reutilizados sem alteração pela página e pelo Apps Script.

**Tech Stack:** HTML/CSS/JS (ES2019, sem frameworks), Google Apps Script (V8) + Google Sheets, `@google/clasp`, Node ≥ 18 (`node --test`), GitHub Pages via GitHub Actions.

**Spec:** seção *Requisitos* do plano anterior (`docs/superpowers/plans/2026-11-24-registro-instrutores-cinf.md`) mais a análise de riscos `docs/analise-de-riscos-preenchimento.md` (riscos A1–A10, B1–B6, C1–C10, D1–D6). Os códigos de risco aparecem entre parênteses ao longo das tasks.

**Execução:** subagentes por tarefa (escolha do usuário em 2026-11-24). As Tasks 1–5 são só código e testes. A Task 6 em diante exige o usuário logado em `cinf.instrucoes@gmail.com`. As Tasks 11–12 são operacionais.

## Decisões

| # | Decisão | Valor |
|---|---------|-------|
| D1 | Plataforma | Google Sheets + Apps Script + GitHub Pages, custo zero |
| D1a | Conta dona | `cinf.instrucoes@gmail.com`; o usuário faz todos os logins; a senha nunca entra em arquivo, chat ou script |
| D2 | Autocadastro | Entra **CONFIRMADO** com `confirmadoPor = 'AUTODECLARADO'` e aparece como "autodeclarado" até receber uma corroboração ou a revisão do curador. **WhatsApp obrigatório** para todo informante (não é público) (B1) |
| D3 | Registro de terceiro | **PENDENTE** até: o próprio confirmar pelo link, **2** colegas elegíveis corroborarem, ou um curador aprovar |
| D4 | Conflito | Qualquer informação diferente de um registro existente, inclusive do próprio, vira **DIVERGENTE** para o curador; nunca sobrescreve (B1) |
| D5 | Alcance | `ANO_INICIAL = 1990`; turmas de 1960 em diante |
| D6 | Postos | `Cap`, `Maj`, `TC`, `Cel`; um ano pode ter dois postos consecutivos (promoção no ano) |
| D7 | Curadores | 2–3, com edição na planilha; ao menos um da reserva |
| D8 | Segurança | Sem login; dissuasão (WhatsApp, alertas de identidade, divergência em vez de sobrescrita) mais auditoria na aba `Log` |
| D9 | Turmas AMAN | Tabela `Turmas` (ano de aspirante → nome), preenchida pelos curadores |
| D10 | Natureza | **Iniciativa informal de ex-instrutores.** Nome "Memória dos Instrutores do C Inf", sem brasão oficial |
| **Pendente** | Descrição de "QEMA 2" | O usuário fornece uma linha explicando a função; até lá vale o texto provisório `[descrição a definir pelos curadores]` |

## Global Constraints

- Idioma pt-BR. Postos exatamente `Cap`, `Maj`, `TC`, `Cel`, nessa ordem hierárquica; dois postos no mesmo ano são exibidos com `/` (`Cap/Maj`).
- Funções: códigos `CMT`, `QEMA2`, `INSTRUTOR`, `OUTRA`; rótulos `Cmt do Curso`, `QEMA 2`, `Instrutor`, `Outra`. `OUTRA` exige o texto `funcaoOutra`.
- Status internos `CONFIRMADO`, `PENDENTE`, `DIVERGENTE`, `REJEITADO`. **Na tela** aparecem sempre como `confirmado`, `a confirmar`, `há informações diferentes`, `rejeitado`, e o selo `autodeclarado`. Os termos internos nunca aparecem para o usuário (C3).
- Botão de corroboração: exatamente `Eu servi com ele em {ano}` (B6).
- Rótulo da turma: `Ano em que foi declarado Aspirante` (A4).
- Pergunta do período: `Anos em que você foi instrutor do Curso de Infantaria (não conta outras funções na EsAO)` (A7).
- Rodapé de toda tela: `Iniciativa de ex-instrutores · registro colaborativo, não oficial` (D10).
- Dados públicos: nome de guerra, turma, ano, postos, funções, status, selo autodeclarado e número de corroborações. **Nunca** públicos: WhatsApp, token, nota, nome completo.
- Acessibilidade: corpo de texto ≥ 18 px, alvos de toque ≥ 48 px, sem rolagem horizontal em 360 px, e funcionar com a fonte do celular ampliada (C10).
- Front sem build e sem dependências externas. Os módulos `src/*.js` usam UMD mínimo: funções globais mais `if (typeof module !== 'undefined') module.exports = {...}`.
- Toda submissão vai para a aba `Log`, inclusive as recusadas.

## Review Focus

1. **Uma linha inválida no envio de colegas não pode derrubar as outras** (D1). Teste `linha_invalida_nao_bloqueia_validas`, Task 3.
2. **Autocadastro com dados diferentes de um registro de terceiro não sobrescreve: vira divergência** (B1). Teste `autocadastro_em_conflito_vira_divergencia`, Task 3.
3. **Período com promoção no meio** gera os postos certos em cada ano, e a frase de revisão os mostra (A2, A3, A8). Testes `periodo_com_promocao` e `frase_agrupa_anos_consecutivos`, Task 2.
4. **Colega informado sem turma por duas pessoas diferentes é o mesmo militar, não uma duplicata** (A5). Teste `colega_sem_turma_por_dois_informantes_e_o_mesmo`, Task 3.
5. **Voltar do WhatsApp depois de "Avisar" não perde a lista de avisos** (C7). Verificação manual na Task 9, Step 4.

---

## Estrutura de arquivos

```
Instrutores C Inf/
├── package.json                    # "test": "node --test src/"
├── src/                            # lógica pura (browser + Apps Script + Node)
│   ├── core.js / core.test.js           # constantes, normalização, validação, lista colada
│   ├── periodo.js / periodo.test.js     # período → anos, lacunas, frase de revisão
│   ├── regras.js / regras.test.js       # submissões, status, corroboração, mescla, visão pública
│   ├── quadro.js / quadro.test.js       # quadro por ano, sugestões, "continuaram?", resumos
│   └── mensagens.js / mensagens.test.js # textos e links de WhatsApp
├── apps-script/ (appsscript.json, Code.gs)
├── scripts/build-gas.mjs
├── web/
│   ├── index.html, styles.css, config.js
│   ├── app.js                      # roteador por hash, API, armazenamento local
│   └── telas/ identificacao.js, autocadastro.js, colegas.js, quadro.js, confirmar.js, sucesso.js
├── docs/ (planos, análise de riscos)
└── .github/workflows/pages.yml
```

## Modelo de dados (planilha "Memória Instrutores C Inf")

Abas e cabeçalhos exatos (linha 1). O script localiza as colunas **pelo nome do cabeçalho**, nunca pela posição.

- `Militares`: `chave | nome_guerra | turma | nome_completo | token | criado_em | criado_por`
- `Passagens`: `id | chave | ano | postos | funcoes | funcao_outra | status | informado_por | corroborado_por | confirmado_por | nota | criado_em | atualizado_em`
  - `postos` e `funcoes` são gravados unidos por `/`; `corroborado_por` por `;`.
- `Informantes`: `whatsapp | chave | nome_guerra | turma | modo | primeira_vez | ultima_vez`
- `Alertas`: `em | tipo | detalhe | resolvido`
- `Log`: `em | id_envio | tipo | resultado | json`
- `Turmas`: `ano | nome`

A `chave` do militar é um id gerado (`m_` + 10 caracteres). Ela **não** é o nome nem a turma, porque a turma pode ser desconhecida (A5) e porque o curador precisa poder corrigir o nome e mesclar duplicatas sem quebrar as referências.

---

### Task 1: Núcleo — constantes, normalização, validação e lista colada (`src/core.js`)

**Files:** Create `package.json`, `.gitignore`, `src/core.js`; Test `src/core.test.js`

**Interfaces — Produces:**
- `POSTOS = ['Cap','Maj','TC','Cel']`
- `FUNCOES = {CMT:'Cmt do Curso', QEMA2:'QEMA 2', INSTRUTOR:'Instrutor', OUTRA:'Outra'}`
- `FUNCOES_DESC = {CMT:'Comandou o Curso de Infantaria', QEMA2:'[descrição a definir pelos curadores]', INSTRUTOR:'Instrutor do Curso de Infantaria', OUTRA:'Outra função de instrutor no Curso (ex.: instrutor-chefe). Descreva.'}`
- `ROTULOS_STATUS = {CONFIRMADO:'confirmado', PENDENTE:'a confirmar', DIVERGENTE:'há informações diferentes', REJEITADO:'rejeitado'}`, `ROTULO_AUTODECLARADO = 'autodeclarado'`
- `CONFIG = {ANO_INICIAL:1990, TURMA_MIN:1960, ANOS_MIN_APOS_TURMA:5, ANOS_AVISO_APOS_TURMA:8, CORROBORACOES_PARA_CONFIRMAR:2, PERIODO_AVISO_ANOS:4}`
- `normalizarNomeGuerra(s: string): string`: maiúsculas, espaços colapsados, remove o posto no início (`CAP`, `MAJ`, `TC`, `TEN CEL`, `CEL`, `GEN`, `1º TEN`, `1 TEN`, `2º TEN`, `TEN`, com ou sem ponto) só se sobrar nome; mantém acentos.
- `semAcento(s: string): string`; `chaveNome(s: string): string` = `semAcento(normalizarNomeGuerra(s))`
- `normalizarWhatsApp(s: string): string|null`: só dígitos; 10–11 dígitos → prefixa `55`; 12–13 começando com `55` → mantém; senão `null`.
- `postoSeguinte(posto: string): string|null`
- `validarItem(item: {nomeGuerra, turma: number|null, ano, postos: string[], funcoes: string[], funcaoOutra?: string}, opcoes: {exigeTurma: boolean}, anoAtual: number): {erros: string[], avisos: string[]}`
- `validarProgressao(passagens: {ano: number, postos: string[]}[]): string[]`: ordena por ano; o maior posto de um ano não pode ser superior ao menor posto de um ano posterior.
- `parecidos(a: string, b: string): boolean`: compara pelas `chaveNome`. Verdadeiro se a distância de Levenshtein for ≤ 2, ou se uma for prefixo da outra seguido de espaço (`SILVA` × `SILVA NETO`).
- `separarLista(texto: string): {posto: string|null, nomeGuerra: string}[]`: separa **só** por quebra de linha, vírgula e ponto e vírgula (nunca por " e ", que existe em nomes compostos); reconhece posto no início (`Cap`, `Maj`, `TC`/`Ten Cel`, `Cel`); ignora itens vazios.

- [ ] **Step 1:** Criar `package.json` (`{"name":"memoria-instrutores-cinf","private":true,"scripts":{"test":"node --test src/"}}`) e `.gitignore` (`node_modules/`, `.clasp.json`); rodar `git init`.
- [ ] **Step 2: Testes que falham** em `src/core.test.js`:

```js
const test = require('node:test'); const assert = require('node:assert/strict'); const c = require('./core.js');
test('normalizarNomeGuerra', () => {
  assert.equal(c.normalizarNomeGuerra('  maj.  silva '), 'SILVA');
  assert.equal(c.normalizarNomeGuerra('Ten Cel Araújo'), 'ARAÚJO');
  assert.equal(c.normalizarNomeGuerra('Cap'), 'CAP');
});
test('normalizarWhatsApp', () => {
  assert.equal(c.normalizarWhatsApp('(21) 99876-5432'), '5521998765432');
  assert.equal(c.normalizarWhatsApp('+55 21 99876-5432'), '5521998765432');
  assert.equal(c.normalizarWhatsApp('123'), null);
});
test('validarItem', () => {
  const ok = { nomeGuerra:'SILVA', turma:1998, ano:2009, postos:['Cap'], funcoes:['INSTRUTOR'] };
  const v = (i, exigeTurma = true) => c.validarItem(i, { exigeTurma }, 2026);
  assert.deepEqual(v(ok).erros, []);
  assert.deepEqual(v({ ...ok, turma:null }, false).erros, []);                 // colega sem turma (A5)
  assert.match(v({ ...ok, turma:null }).erros[0], /Aspirante/);                  // próprio exige turma
  assert.match(v({ ...ok, ano:1989 }).erros[0], /ano/i);
  assert.match(v({ ...ok, ano:2002 }).erros[0], /turma/i);                       // < turma+5
  assert.deepEqual(v({ ...ok, postos:['Cap','Maj'] }).erros, []);                // promoção no ano
  assert.match(v({ ...ok, postos:['Cap','TC'] }).erros[0], /posto/i);            // não consecutivos
  assert.match(v({ ...ok, funcoes:['OUTRA'] }).erros[0], /descreva/i);
  assert.equal(v({ ...ok, ano:2004 }).avisos.length, 1);                         // < turma+8
  assert.equal(v({ ...ok, ano:2012, funcoes:['CMT'] }).avisos.length, 1);        // Cmt como Cap
});
test('validarProgressao', () => {
  assert.deepEqual(c.validarProgressao([{ano:2008,postos:['Cap']},{ano:2009,postos:['Cap','Maj']},{ano:2010,postos:['Maj']}]), []);
  assert.equal(c.validarProgressao([{ano:2010,postos:['Cap']},{ano:2009,postos:['Maj']}]).length, 1);
});
test('parecidos', () => {
  assert.equal(c.parecidos('SOUZA','Sousa'), true);
  assert.equal(c.parecidos('SILVA','SILVA NETO'), true);
  assert.equal(c.parecidos('LUIZ','LUIS'), true);
  assert.equal(c.parecidos('SILVA','COSTA'), false);
});
test('separarLista mantém nome composto', () => {
  assert.deepEqual(c.separarLista('Cap Silva, Maj. Costa; TC Lima e Silva\nRocha\n'), [
    { posto:'Cap', nomeGuerra:'SILVA' }, { posto:'Maj', nomeGuerra:'COSTA' },
    { posto:'TC', nomeGuerra:'LIMA E SILVA' }, { posto:null, nomeGuerra:'ROCHA' }]);
});
```

- [ ] **Step 3:** `npm test` → FAIL (módulo inexistente).
- [ ] **Step 4:** Implementar `src/core.js`. As mensagens de erro, em pt-BR, contêm as palavras testadas: "Aspirante", "ano", "turma", "posto", "descreva".
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6:** `git add -A && git commit -m "feat: núcleo de normalização e validação"`

---

### Task 2: Período, lacunas e frase de revisão (`src/periodo.js`)

**Files:** Create `src/periodo.js`; Test `src/periodo.test.js`

**Interfaces:**
- Consumes: `postoSeguinte`, `FUNCOES`, `CONFIG` (Task 1).
- Produces:
  - `AnoInformado = {ano: number, postos: string[], funcoes: string[], funcaoOutra?: string}`
  - `periodoParaAnos(p: {chegada: number, saida: number, postoInicial: string, anoPromocao: number|null, funcao: string, funcaoOutra?: string}): AnoInformado[]`: antes da promoção `[postoInicial]`; no ano da promoção `[postoInicial, postoSeguinte]`; depois `[postoSeguinte]`.
  - `validarPeriodo(p, anoAtual: number): {erros: string[], avisos: string[]}`. Erros: saída antes da chegada; promoção fora do período; promoção partindo de `Cel`; anos fora de `[ANO_INICIAL, anoAtual]`. Aviso: período com mais de `PERIODO_AVISO_ANOS` anos ("Período de N anos: confira").
  - `lacunasCurtas(anos: number[]): number[]`: anos ausentes cujo anterior e posterior estão presentes (A1).
  - `fraseRevisao(anos: AnoInformado[], turma: number|null): string`: agrupa anos **consecutivos** com mesmos postos e funções; cada grupo vira `"<postos com />, <funções com ' e '>, em <anos>"`; anos: `2010` / `2008 e 2009` / `2008, 2009 e 2010`; grupos separados por `; `; fecha com `. Turma 1998.` ou `. Turma não informada.`; `OUTRA` usa o texto de `funcaoOutra` (A8).

- [ ] **Step 1: Testes que falham**:

```js
const test = require('node:test'); const assert = require('node:assert/strict'); const p = require('./periodo.js');
test('periodo_com_promocao', () => {
  assert.deepEqual(p.periodoParaAnos({ chegada:2008, saida:2010, postoInicial:'Cap', anoPromocao:2009, funcao:'INSTRUTOR' }), [
    { ano:2008, postos:['Cap'], funcoes:['INSTRUTOR'] },
    { ano:2009, postos:['Cap','Maj'], funcoes:['INSTRUTOR'] },
    { ano:2010, postos:['Maj'], funcoes:['INSTRUTOR'] }]);
});
test('validarPeriodo', () => {
  const b = { chegada:2008, saida:2010, postoInicial:'Cap', anoPromocao:null, funcao:'INSTRUTOR' };
  assert.deepEqual(p.validarPeriodo(b, 2026).erros, []);
  assert.equal(p.validarPeriodo({ ...b, saida:2007 }, 2026).erros.length, 1);
  assert.equal(p.validarPeriodo({ ...b, anoPromocao:2012 }, 2026).erros.length, 1);
  assert.equal(p.validarPeriodo({ ...b, saida:2013 }, 2026).avisos.length, 1);
});
test('lacunasCurtas', () => {
  assert.deepEqual(p.lacunasCurtas([2008, 2010]), [2009]);
  assert.deepEqual(p.lacunasCurtas([2000, 2001, 2008]), []);
});
test('frase_agrupa_anos_consecutivos', () => {
  assert.equal(p.fraseRevisao([
    { ano:2008, postos:['Cap'], funcoes:['INSTRUTOR'] }, { ano:2009, postos:['Cap'], funcoes:['INSTRUTOR'] },
    { ano:2010, postos:['Maj'], funcoes:['QEMA2'] }], 1998),
    'Cap, Instrutor, em 2008 e 2009; Maj, QEMA 2, em 2010. Turma 1998.');
  assert.equal(p.fraseRevisao([
    { ano:2000, postos:['Cap'], funcoes:['INSTRUTOR'] }, { ano:2008, postos:['TC'], funcoes:['CMT'] }], null),
    'Cap, Instrutor, em 2000; TC, Cmt do Curso, em 2008. Turma não informada.');
  assert.equal(p.fraseRevisao([{ ano:2009, postos:['Cap','Maj'], funcoes:['OUTRA'], funcaoOutra:'Instrutor-chefe' }], 1998),
    'Cap/Maj, Instrutor-chefe, em 2009. Turma 1998.');
});
```

- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implementar `src/periodo.js`. **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `git add src/periodo* && git commit -m "feat: período, lacunas e frase de revisão"`

---

### Task 3: Regras de submissão, confirmação e mescla (`src/regras.js`)

**Files:** Create `src/regras.js`; Test `src/regras.test.js`

**Interfaces:**
- Consumes: `chaveNome`, `normalizarNomeGuerra`, `normalizarWhatsApp`, `validarItem`, `validarProgressao`, `CONFIG` (Task 1).
- Produces (tipos em JSDoc):
  - `Militar = {chave, nomeGuerra, turma: number|null, nomeCompleto, token, criadoEm, criadoPor}`
  - `Passagem = {id, chave, ano, postos: string[], funcoes: string[], funcaoOutra, status, informadoPor: string, corroboradoPor: string[], confirmadoPor: ''|'AUTODECLARADO'|'CORROBORACAO'|string /* 'CURADOR:<email>' */, nota, criadoEm, atualizadoEm}`
  - `RegistroInformante = {whatsapp, chave: string|null, nomeGuerra, turma: number|null, modo}`
  - `Estado = {militares: Militar[], passagens: Passagem[], informantes: RegistroInformante[], idsEnvio: string[]}`
  - `Informante = {modo: 'PROPRIO'|'PARA_OUTRO', nomeGuerra, turma: number|null, whatsapp, chave: string|null, identidadesNoAparelho: string[]}`
  - `idInformante(inf: Informante): string` = `inf.chave || 'w:' + normalizarWhatsApp(inf.whatsapp)`
  - `ItemRegistro = {chave?: string, nomeGuerra, turma: number|null, nomeCompleto?: string, ano, postos: string[], funcoes: string[], funcaoOutra?: string}`
  - `Submissao`:
    - `{tipo:'REGISTRAR', idEnvio, informante, itens: ItemRegistro[]}`
    - `{tipo:'CORROBORAR', idEnvio, informante, passagemIds: string[]}`
    - `{tipo:'CONFIRMAR', idEnvio, informante, token, souEu: boolean, decisoes: {passagemId, aceita: boolean, postos?, funcoes?}[]}`
    - `{tipo:'CONTESTAR', idEnvio, informante, passagemId, motivo: 'ANO'|'POSTO'|'FUNCAO'|'NOME'|'NAO_FOI_INSTRUTOR'|'OUTRO', texto: string}`
  - `Ctx = {agora: string, anoAtual: number, gerarId: () => string, gerarChave: () => string, gerarToken: () => string}`
  - `Resultado = {ok: boolean, erros: string[], itens: {indice, ok, erros: string[], avisos: string[]}[], avisos: string[], informanteChave: string|null, militaresNovos: Militar[], passagensNovas: Passagem[], passagensAlteradas: Passagem[], informantesAtualizados: RegistroInformante[], alertas: {tipo, detalhe}[], avisar: {rotulo, token}[]}`
  - `aplicarSubmissao(estado: Estado, sub: Submissao, ctx: Ctx): Resultado`: função pura, não altera `estado`.
  - `resolverMilitar(item: ItemRegistro, estado: Estado): {chave: string|null, ambiguo: boolean}`
  - `podeCorroborar(chaveInformante: string|null, ano: number, passagens: Passagem[]): boolean`: o informante tem passagem que não está REJEITADA em `ano ± 1` (B6).
  - `mesclarMilitares(estado: Estado, manter: string, remover: string, ctx: Ctx): {passagensAlteradas: Passagem[]}`
  - `paraPublico(estado: Estado): {militares: {chave, nomeGuerra, turma}[], passagens: {id, chave, ano, postos, funcoes, funcaoOutra, status, autodeclarado: boolean, nCorroboracoes: number, corroboradoPor: string[]}[]}`: exclui REJEITADO; `autodeclarado` = `confirmadoPor === 'AUTODECLARADO' && corroboradoPor.length === 0`.

**Regras (a implementar exatamente):**
1. **Idempotência.** `idEnvio` já em `estado.idsEnvio` → `ok:true` sem nenhuma alteração.
2. **WhatsApp.** `normalizarWhatsApp(informante.whatsapp)` nulo → `ok:false`, `erros:['Informe um WhatsApp válido']`.
3. **Alertas de identidade (B4).**
   - O WhatsApp já está em `estado.informantes` ligado a outra `chave`, ou a outro nome em modo PROPRIO → alerta `WHATSAPP_MULTIPLAS_IDENTIDADES`.
   - Modo PROPRIO e `identidadesNoAparelho` contém uma chave diferente da atual → alerta `APARELHO_MULTIPLAS_IDENTIDADES`.
   - Os alertas nunca bloqueiam o envio.
4. **REGISTRAR, item por item (D1).** Cada item é validado e aplicado de forma independente; `ok` é verdadeiro se pelo menos um item foi gravado ou se nada havia a fazer.
   - **É próprio?** Só no modo PROPRIO. Se `informante.chave` existe: o item é próprio quando `item.chave === informante.chave`. Se não existe: o item é próprio quando nome (`chaveNome`) e turma são iguais aos do informante; nesse caso cria-se o militar do informante uma única vez e devolve-se `informanteChave`.
   - **Validação:** `validarItem` com `exigeTurma` só para itens próprios.
   - **Qual militar:**
     - `item.chave` informada → usa essa chave (inexistente → erro do item);
     - item próprio → militar do informante;
     - senão, `resolverMilitar`: um único militar com a mesma `chaveNome` e turma compatível (igual, ou uma das duas nula) **e** com passagem em `ano ± 1`, ou com a mesma turma não nula → usa esse militar;
     - nenhum → cria um militar novo e o põe em `avisar`;
     - mais de um → cria um novo e gera o alerta `POSSIVEL_DUPLICATA`.
   - **Progressão (R10):** `validarProgressao` usa só as passagens CONFIRMADAS do militar mais os itens válidos dele neste envio. Erro → **todos** os itens desse militar no envio falham, com o erro "posto".
   - **Já existe passagem (chave, ano) não REJEITADA:**
     - Mesmos postos e funções, item próprio → status vai a `CONFIRMADO`; `confirmadoPor` vira `AUTODECLARADO`, salvo se já estiver confirmado.
     - Mesmos postos e funções, terceiro → corrobora se `podeCorroborar` e se não for quem informou; atingido o limite, vira `CONFIRMADO/CORROBORACAO`.
     - Valores diferentes → nova passagem `DIVERGENTE`; a existente também vira `DIVERGENTE`, salvo se `confirmadoPor` começar com `CURADOR:`. Vale também para o próprio (B1).
   - **Não existe** → nova passagem: item próprio = `CONFIRMADO/AUTODECLARADO`; senão `PENDENTE`.
   - **Modo PARA_OUTRO (B2):** nenhum item é próprio; nenhum militar é criado para quem preenche.
5. **CORROBORAR.** Para cada id, ignora (com aviso contendo o ano) quando:
   - quem corrobora é o `informadoPor`;
   - é o próprio militar;
   - já corroborou;
   - não `podeCorroborar`.
   Caso contrário, adiciona a corroboração. Se estava PENDENTE e atingiu `CORROBORACOES_PARA_CONFIRMAR`, vira `CONFIRMADO/CORROBORACAO`; se DIVERGENTE, mantém o status.
6. **CONFIRMAR.** Token inexistente → `erros:['Link de confirmação inválido']`.
   - `souEu: false` → as decisões aceitas viram CORROBORAR (regra 5).
   - `souEu: true`, aceita sem alterar → `CONFIRMADO/AUTODECLARADO`.
   - `souEu: true`, aceita alterando → `DIVERGENTE`, com nota "Correção pelo próprio: …".
   - Recusa → `DIVERGENTE`, com nota `Recusado pelo link` (B5).
7. **CONTESTAR (C4).** Passagem → `DIVERGENTE`; a nota recebe `Contestação (<motivo>): <texto> — por <idInformante>`.
8. **Mescla.** `mesclarMilitares` move as passagens de `remover` para `manter`.
   - Mesmo ano com os mesmos valores: une as corroborações na passagem mantida e marca a outra `REJEITADO` com nota `Duplicata mesclada`.
   - Mesmo ano com valores diferentes: as duas viram `DIVERGENTE`.

- [ ] **Step 1: Testes que falham** em `src/regras.test.js`. Usar um `ctx` determinístico (`agora:'2026-12-03T12:00:00Z'`, `anoAtual:2026`, contadores `p1…`, `m1…`, `t1…`) e um construtor de estado `est({militares, passagens, informantes})`. Casos e asserções:
  - `autocadastro_primeira_vez`: SILVA/1998, PROPRIO, `chave:null`, 2008 e 2009 Cap INSTRUTOR → `informanteChave:'m1'`; 2 passagens `CONFIRMADO`/`AUTODECLARADO`; em `paraPublico`, `autodeclarado:true`.
  - `terceiro_fica_pendente_e_gera_aviso`: informante `m9` registra LIMA sem turma em 2009 → militar novo com `turma:null`, passagem `PENDENTE` com `informadoPor:'m9'`, `avisar:[{rotulo:'Cap LIMA', token:'t1'}]`.
  - `linha_invalida_nao_bloqueia_validas` (Review 1): 3 itens com o do meio em 1985 → `itens[1].ok === false` e `/ano/`; `passagensNovas.length === 2`; `ok === true`.
  - `colega_sem_turma_por_dois_informantes_e_o_mesmo` (Review 4): LIMA (`turma:null`) PENDENTE em 2009 informado por `m9`; `m8`, que tem passagem em 2010, registra "Lima" sem turma em 2009 com os mesmos valores → `militaresNovos.length === 0` e `corroboradoPor` igual a `['m8']`.
  - `autocadastro_em_conflito_vira_divergencia` (Review 2): LIMA `m2` PENDENTE em 2009 como Cap INSTRUTOR; LIMA próprio registra 2009 como Maj QEMA2 → a existente e a nova ficam `DIVERGENTE`; nenhuma `CONFIRMADO`.
  - `autocadastro_igual_confirma_pendente`: mesmos valores → a existente vira `CONFIRMADO/AUTODECLARADO`; `passagensNovas.length === 0`.
  - `corroboracao_exige_ano_em_comum`: `m7`, que só tem passagem em 2015, corrobora 2009 → sem efeito e aviso com `/2009/`; `m8` (2010) corrobora → é aceito.
  - `duas_corroboracoes_confirmam`: `m8` (2010) e `m6` (2008) → `CONFIRMADO/CORROBORACAO`.
  - `informante_nao_corrobora_o_que_informou`.
  - `corroborar_autodeclarado_tira_selo`: em `paraPublico`, `autodeclarado` passa a `false`.
  - `confirmar_sou_eu_aceita` / `confirmar_recusa_vira_divergente` (nota contendo `Recusado pelo link`) / `confirmar_nao_sou_eu_vira_corroboracao`.
  - `contestar_marca_divergente`: motivo `ANO`, texto `Foi 2010` → `DIVERGENTE`; a nota contém `ANO` e `Foi 2010`.
  - `idEnvio_repetido_e_ignorado`.
  - `progressao_ignora_pendentes_de_terceiros`: PENDENTE de terceiro diz Maj em 2005; o próprio registra Cap em 2006 → item ok, `CONFIRMADO`.
  - `progressao_invalida_no_proprio_envio`: o próprio registra Maj em 2009 e Cap em 2010 → os dois itens falham com `/posto/`.
  - `para_outra_pessoa_fica_pendente` (B2): ROCHA em PARA_OUTRO registra SILVA/1998 → `PENDENTE`, `informanteChave:null`, SILVA em `avisar`.
  - `alerta_whatsapp_com_duas_identidades` e `alerta_aparelho_com_duas_identidades`: os tipos de alerta acima; o envio é gravado mesmo assim.
  - `mesclar_militares`: duplicata do mesmo ano → `REJEITADO` com nota `Duplicata mesclada` e corroborações unidas; ano exclusivo → passa para a chave mantida.
  - `paraPublico_nao_vaza`: o `JSON.stringify` não contém `whatsapp`, `t1` nem `nota`.
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implementar as regras 1–8, clonando o que for alterado. **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `git add src/regras* && git commit -m "feat: regras de submissão, confirmação e mescla"`

---

### Task 4: Quadro por ano, sugestões e resumos (`src/quadro.js`)

**Files:** Create `src/quadro.js`; Test `src/quadro.test.js`

**Interfaces:**
- Consumes: saída de `paraPublico` (Task 3); `parecidos`, `FUNCOES`, `ROTULOS_STATUS`, `ROTULO_AUTODECLARADO` (Task 1).
- Produces:
  - `rotulo(postos: string[], nomeGuerra: string, turma: number|null): string` → `'Cap/Maj SILVA (T 1998)'` ou `'Cap LIMA'`; `rotuloCurto(postos, nomeGuerra)` → `'TC COSTA'`
  - `montarQuadro(publico, anoInicial, anoAtual): AnoQuadro[]`, decrescente, com `AnoQuadro = {ano, cmt: Pessoa[], qema2: Pessoa[], instrutores: Pessoa[], outros: Pessoa[], aConfirmar: Pessoa[], lacunas: ('CMT'|'QEMA2'|'INSTRUTORES')[], alertas: string[]}` e `Pessoa = {passagemId, chave, rotulo, status, rotuloStatus, autodeclarado, nCorroboracoes}`.
    - Só `CONFIRMADO` entra nas listas por função; prioridade CMT > QEMA2 > OUTRA > INSTRUTOR, e cada pessoa aparece numa só lista.
    - PENDENTE e DIVERGENTE vão para `aConfirmar`.
    - Mais de um Cmt confirmado → alerta `'2 Cmt do Curso registrados em 2009'`; idem `'2 QEMA 2 registrados em 2009'`.
  - `resumoAno(quadro: AnoQuadro[], ano: number): string` (A1):
    - `'Em 2009: Cmt TC COSTA, QEMA 2 Maj LIMA, 6 instrutores.'`
    - sem Cmt: `'Em 2009: Cmt não registrado, QEMA 2 Maj LIMA, 1 instrutor.'`
    - vazio: `'Ninguém registrado ainda em 2009.'`
  - `sugerirParaAno(nome: string, ano: number, publico): {chave, rotulo, anos: number[]}[]`: militares `parecidos` com passagem em `ano ± 1`, nome exato primeiro, no máximo 5 (A5, A9).
  - `continuaram(ano: number, publico): {chave, rotulo, postos: string[]}[]`: tem passagem não REJEITADA em `ano − 1` e nenhuma em `ano` (D3).
  - `postoMaisComum(ano, publico): string`: primeiro posto mais frequente entre as passagens INSTRUTOR do ano; senão o de `ano ± 1`; senão `'Cap'` (D2).
  - `anoDeAbertura(quadro): number`: ano mais recente com lacuna; senão o mais recente (C8).
  - `resumoCobertura(quadro): {anos, anosComCmt, anosComQema2, militares, aConfirmar, anosSemCmt: number[]}`
- [ ] **Step 1: Testes que falham** com as strings exatas acima:
  - a ordem decrescente;
  - lacunas de um ano vazio;
  - PENDENTE fica fora da lista de Cmt;
  - o alerta de 2 Cmt;
  - os três formatos de `resumoAno`;
  - `sugerirParaAno('Sousa', 2009, …)` devolve `SOUZA`, que serviu em 2010, e não devolve um SOUZA de 2015;
  - `continuaram(2010, …)` lista quem estava em 2009 e ainda não está em 2010;
  - `postoMaisComum` cai para `'Cap'` num ano vazio.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** commit `feat: quadro por ano, sugestões e resumos`.

---

### Task 5: Textos e links de WhatsApp (`src/mensagens.js`)

**Files:** Create `src/mensagens.js`; Test `src/mensagens.test.js`

**Interfaces — Consumes:** `rotulo`, `resumoCobertura` (Task 4). **Produces:** `linkWhatsApp(texto)`, `urlConfirmacao(urlSite, token)` → `urlSite + '#confirmar/' + token`, `urlAno(urlSite, ano)` → `urlSite + '#colegas/' + ano`, `textoConvite(urlSite, resumo)`, `textoPedidoConfirmacao(rotulo, urlConf)`, `textoCacaLacunas(urlSite, anosSemCmt, max = 10)`, `textoAvisoGrupo(rotulos: string[], urlSite)`.

Textos exatos:

```
textoConvite:
*Memória dos Instrutores do C Inf* 🎖️
Iniciativa de ex-instrutores para registrar quem foi instrutor do Curso de Infantaria desde 1990 (Cmt do Curso, QEMA 2 e instrutores).
Já temos {militares} militares e {anosComCmt} de {anos} anos com Cmt identificado.
Leva 2 minutos: registre seus anos e ajude a lembrar dos companheiros 👉 {urlSite}

textoPedidoConfirmacao:
{rotulo}, você foi lembrado como instrutor do Curso de Infantaria! 🎖️
Confira e confirme seus anos (1 minuto): {urlConf}

textoCacaLacunas:
🔎 *Quem foi o Cmt do Curso de Infantaria em…*
{anos separados por ", "}{se houver mais: " e mais N anos"}
Se você lembra, registre aqui: {urlSite}#quadro

textoAvisoGrupo:
Lembrei de vocês como instrutores do C Inf: {rótulos separados por ", "}.
Confiram e completem seus anos aqui: {urlSite}
```

- [ ] **Step 1: Testes que falham:**
  - `linkWhatsApp('a b&c')` → `'https://wa.me/?text=a%20b%26c'`;
  - `textoConvite` contém o URL e os três números;
  - 12 anos com `max` 10 → contém `e mais 2 anos`;
  - `textoAvisoGrupo(['Cap LIMA','Maj COSTA'], u)` contém `Cap LIMA, Maj COSTA.`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** commit `feat: mensagens de WhatsApp`.

---

### Task 6: Backend no Apps Script + planilha

**Files:** Create `apps-script/appsscript.json`, `apps-script/Code.gs`, `scripts/build-gas.mjs`, `README.md` (seções "Implantação", "Curadoria", "Passagem de curadoria", "Rotina anual")

**Interfaces:**
- Consumes: `aplicarSubmissao`, `mesclarMilitares`, `paraPublico` (Task 3).
- Produces o contrato HTTP usado pelas Tasks 7–9:
  - `GET ?acao=dados` → `{ok:true, publico, turmas:[{ano, nome}], anoAtual}`. Cache no `CacheService` por 300 s, invalidado a cada gravação (D5).
  - `GET ?acao=confirmacao&token=T` → `{ok:true, militar:{chave, nomeGuerra, turma}, passagens}` (as do militar, sem `nota` nem `informadoPor`), ou `{ok:false, erro:'Link de confirmação inválido'}`.
  - `POST` com corpo `Submissao` (`Content-Type: text/plain;charset=utf-8`) → o `Resultado` sem dados privados. Os alertas vão para a aba `Alertas` e não para a resposta.

- [ ] **Step 1: Planilha.** O usuário, logado em `cinf.instrucoes@gmail.com`, cria "Memória Instrutores C Inf" com as 6 abas e os cabeçalhos exatos do *Modelo de dados*. Proteger a linha 1 de todas as abas e as abas `Log`, `Informantes` e `Alertas` (só curadores). Compartilhar edição com os curadores.
- [ ] **Step 2: `build-gas.mjs`.** Copia `src/{core,periodo,regras,quadro,mensagens}.js` para `apps-script/*.gs`. Scripts no `package.json`: `"build:gas"` e `"deploy:gas": "npm run build:gas && clasp push"`.
- [ ] **Step 3: `Code.gs`.**
  - Funções: `doGet(e)`, `doPost(e)`, `lerEstado_()` (colunas pelo cabeçalho), `gravarResultado_(res, sub)`, `logar_(sub, res)`.
  - `doPost` faz ler → aplicar → gravar dentro de `LockService.getScriptLock().waitLock(20000)`.
  - Menu **Curadoria**:
    - `Aprovar linhas selecionadas` grava `CONFIRMADO` e `confirmado_por = 'CURADOR:' + e-mail`;
    - `Rejeitar linhas selecionadas`;
    - `Mesclar 2 militares selecionados` (aba Militares: a primeira linha é mantida; usa `mesclarMilitares`);
    - `Marcar alerta como resolvido`.
  - `criarBackupDiario()`, com gatilho diário, copia a planilha para a pasta "Backups Memória C Inf" e mantém as 30 últimas cópias (R13).
- [ ] **Step 4: Implantar.**
  1. O usuário ativa a API do Apps Script na conta e roda `npx @google/clasp login`.
  2. Conferir que `npx @google/clasp show-authorized-user` mostra `cinf.instrucoes@gmail.com`.
  3. Rodar `clasp create --type sheets --parentId <ID> --rootDir apps-script` e depois `npm run deploy:gas`.
  4. Implantar como **App da Web**, executando como **Eu**, com acesso **Qualquer pessoa**.
  5. Criar o gatilho diário de `criarBackupDiario`.
- [ ] **Step 5: Verificar com curl.**
  - `curl -sL "$URL?acao=dados"` → `"ok":true`.
  - POST de um autocadastro de teste (`idEnvio:"teste-1"`, WhatsApp `21999990000`) → `informanteChave` preenchida; a aba `Passagens` ganha a linha `CONFIRMADO` com `confirmado_por = AUTODECLARADO`.
  - Repetir o mesmo POST → nenhuma linha nova.
  - Apagar as linhas de teste.
- [ ] **Step 6:** commit `feat: backend Apps Script e planilha`.

---

### Task 7: Página — estrutura, identificação e autocadastro

**Files:** Create `web/index.html`, `web/styles.css`, `web/config.js`, `web/app.js`, `web/telas/identificacao.js`, `web/telas/autocadastro.js`

**Interfaces:**
- Consumes: contrato HTTP (Task 6); `normalizarWhatsApp`, `chaveNome`, `FUNCOES`, `FUNCOES_DESC`, `POSTOS` (Task 1); `periodoParaAnos`, `validarPeriodo`, `lacunasCurtas`, `fraseRevisao` (Task 2); `resumoAno`, `montarQuadro` (Task 4).
- Produces:
  - `window.CINF = {WEBAPP_URL, URL_SITE, ANO_INICIAL: 1990}` (em `config.js`).
  - Em `app.js`:
    - `CINF.api.dados(): Promise<{publico, turmas, anoAtual}>`, com cache em memória;
    - `CINF.api.confirmacao(token)`;
    - `CINF.api.enviar(sub): Promise<Resultado>`, com nova tentativa após 1 s, 3 s e 9 s;
    - `CINF.local.get(chave)` e `CINF.local.set(chave, valor)`, sempre em try/catch;
    - `CINF.ir(hash)`;
    - `CINF.informante(): Informante|null`.
  - Chaves locais: `cinf.informante`, `cinf.identidades`, `cinf.rascunho.<tela>`, `cinf.sucesso`.
  - Cada tela é um global `Tela<Nome> = { render(el, params) }`.

Fluxo do autocadastro (C10: **uma pergunta por tela**, com Voltar sempre visível):
1. **Para quem é este registro?** `Para mim` / `Para outra pessoa` (B2).
2. **Quem é você?** Nome de guerra; `Ano em que foi declarado Aspirante`, num seletor `1998 — Turma <nome>` (A4); WhatsApp (obrigatório, com a nota "não aparece para ninguém").
   - Em *Para outra pessoa*, esta tela pede os dados do colega (turma opcional) e uma tela seguinte pede os de quem preenche.
   - **B3:** se nome + turma já existem em `publico`, mostrar `Já existe {rotulo}, instrutor {anos}. É você?`. "Sim" usa aquela `chave`; "Não" exige o nome completo.
3. **Período no C Inf:** `Cheguei em` / `Saí em`, como selects de 1990 ao ano atual (A2), com `+ Adicionar outro período`. Abaixo, `resumoAno` de cada ano do período (A1).
4. **Posto ao chegar** (botões) e `Foi promovido nesse período? Em que ano?` (A3).
5. **Função:** "Instrutor em todos os anos" por padrão; `mudar em algum ano ›` abre a escolha por ano, com `FUNCOES_DESC` sob cada opção (A6).
6. **Revisão:** a `fraseRevisao` em destaque (A8), o aviso de `lacunasCurtas` (A1) e o botão `Está certo, enviar`.
- Envio: `REGISTRAR` com `idEnvio` (`crypto.randomUUID()`, com alternativa), guardando `informanteChave` e `cinf.identidades`. Em seguida, encadeia para `#colegas/<primeiro ano>` (C1).

Comportamentos: rascunho salvo a cada mudança, com "Continuar de onde parou?" ao reabrir (D6); Enter avança de campo e nunca envia (C6); o botão principal fica fixo acima do teclado; a página abre na hora e os dados chegam em segundo plano (D5); `<meta name="robots" content="noindex">`; rodapé com o aviso de iniciativa informal.

- [ ] **Step 1:** `index.html` + `styles.css` + `config.js` + `app.js` (roteador, API, armazenamento).
- [ ] **Step 2:** `telas/identificacao.js` (passos 1–2, incluindo B3).
- [ ] **Step 3:** `telas/autocadastro.js` (passos 3–6 e envio).
- [ ] **Step 4: Verificação manual** (servir com `npx serve .`, viewport 375×812, contra o Web App real):
  - período 2008–2010 com promoção em 2009 e QEMA 2 em 2010, enviado em menos de 90 s;
  - a frase mostra `Cap, Instrutor, em 2008; Cap/Maj, Instrutor, em 2009; Maj, QEMA 2, em 2010. Turma …`;
  - fechar a aba no passo 4, reabrir e continuar;
  - fonte do sistema ampliada, sem nada cortado;
  - `npm test` → PASS.
- [ ] **Step 5:** commit `feat: identificação e autocadastro`.

---

### Task 8: Página — lembrar colegas

**Files:** Create `web/telas/colegas.js`; Modify `web/index.html` (script)

**Interfaces — Consumes:** `CINF.*` (Task 7); `separarLista`, `validarItem`, `parecidos` (Task 1); `sugerirParaAno`, `continuaram`, `postoMaisComum`, `resumoAno`, `rotulo` (Task 4).

Tela `#colegas/<ano>`:
- topo com `resumoAno` e `‹ ano anterior | próximo ano ›`;
- bloco **`Estes estavam em {ano-1}. Continuaram em {ano}?`** com caixas de marcar (`continuaram`) (D3);
- **linhas rápidas:** só o nome é obrigatório (D2).
  - O posto vem de `postoMaisComum` e pode ser trocado por toque; a função padrão é Instrutor; a turma é opcional, "não sei" por padrão (A5).
  - Ao digitar, aparecem até 5 sugestões em **botões** (`sugerirParaAno`) logo abaixo do campo (A9, C5). Escolher uma preenche a `chave`.
  - Enter cria a próxima linha (C6).
- botão `Colar lista`: uma área de texto → `separarLista` → linhas para revisão (D4);
- botão fixo `Enviar {n} nomes` → `REGISTRAR`. Linhas com erro ficam destacadas com a mensagem, as demais ficam marcadas como gravadas (D1);
- rascunho por ano salvo a cada mudança (D6).

- [ ] **Step 1:** implementar a tela.
- [ ] **Step 2: Verificação manual:**
  - 10 nomes de um ano em menos de 2 min;
  - "Colar lista" com `Cap Silva, Maj. Costa; TC Lima e Silva` gera 3 linhas;
  - uma linha com ano inválido não impede as outras;
  - o bloco "Continuaram?" do ano seguinte lista os nomes do ano anterior;
  - `npm test` → PASS.
- [ ] **Step 3:** commit `feat: tela de colegas`.

---

### Task 9: Página — quadro, confirmação, contestação e sucesso

**Files:** Create `web/telas/quadro.js`, `web/telas/confirmar.js`, `web/telas/sucesso.js`; Modify `web/index.html`

**Interfaces — Consumes:** `CINF.*` (Task 7); `montarQuadro`, `anoDeAbertura`, `resumoCobertura` (Task 4); `podeCorroborar` (Task 3, carregado no navegador a partir de `src/regras.js`); todo o `mensagens.js` (Task 5).

- **`#inicio`**: contador (`resumoCobertura`) e três botões: `Registrar meus anos`, `Lembrar de colegas`, `Ver o quadro por ano`.
- **`#quadro`** (C8):
  - abre em `anoDeAbertura`; tem salto por ano, busca por nome e o filtro `Só o que falta`;
  - Cmt e QEMA 2 em destaque;
  - status com os rótulos amigáveis e o selo `autodeclarado` (C3);
  - em cada pessoa `a confirmar`, o botão `Eu servi com ele em {ano}`, mostrado **só** se `podeCorroborar` (B6);
  - em toda pessoa, `Isso está errado / corrigir` → formulário com o motivo (Ano, Posto, Função, Nome, Não foi instrutor, Outro) e um texto → `CONTESTAR` (C4);
  - lacuna → `Você sabe? ›` leva a `#colegas/<ano>`.
- **`#confirmar/<token>`**: `Você é o {rotulo}?`.
  - **Sim** → identifica (WhatsApp obrigatório) e mostra cada ano com `Está certo` / `Corrigir` / `Não fui instrutor neste ano` → `CONFIRMAR` com `souEu:true`.
  - **Não** → oferece `Eu servi com ele` nos anos elegíveis (`souEu:false`).
- **`#sucesso`** (C7, C9):
  - resumo `Gravado: {n} registros; {m} ficaram a confirmar.` e a linha `Os colegas que você lembrou ficam "a confirmar" até que eles mesmos ou dois colegas confirmem.`;
  - um botão `Avisar {rotulo}` por item de `avisar`, mais `Mandar uma mensagem só no grupo da turma` (`textoAvisoGrupo`);
  - estado salvo em `cinf.sucesso`, com cada botão marcado `avisado ✓` depois do toque; ao voltar do WhatsApp, a tela é restaurada.

- [ ] **Step 1:** `quadro.js`. **Step 2:** `confirmar.js` (com o formulário de contestação reaproveitado pelo quadro). **Step 3:** `sucesso.js`.
- [ ] **Step 4: Verificação manual (Review 5):**
  - informar 3 colegas e tocar `Avisar` no primeiro; o WhatsApp abre; voltar → a tela de sucesso continua lá, com o primeiro `avisado ✓` e os outros dois disponíveis (testar em iPhone e em Android);
  - `Eu servi com ele` não aparece para quem não serviu em ano ±1;
  - contestação vira "há informações diferentes";
  - link de confirmação respondido com "Não sou eu" não autoconfirma;
  - `npm test` → PASS.
- [ ] **Step 5:** commit `feat: quadro, confirmação e sucesso`.

---

### Task 10: Publicação no GitHub Pages

**Files:** Create `.github/workflows/pages.yml`; Modify `web/config.js` (`URL_SITE`), `README.md`

- [ ] **Step 1:** workflow: em push na `main`, roda `npm test`, monta `_site/` com `web/` + `src/*.js` (sem os testes) em `_site/src/` e publica com `actions/upload-pages-artifact` + `actions/deploy-pages`.
- [ ] **Step 2:** o usuário cria o repositório público (de preferência numa conta GitHub com o e-mail do projeto) e ativa *Pages → GitHub Actions*; fazer push.
- [ ] **Step 3:** imagem `web/og.png` (1200×630) **sem brasão oficial**, com o título "Memória dos Instrutores do C Inf" (D10); `og:title`, `og:description`.
- [ ] **Step 4: Verificar:** o link enviado para si mesmo no WhatsApp mostra a prévia e abre no navegador interno; um envio de teste aparece na planilha.
- [ ] **Step 5:** commit `chore: publicação`.

---

### Task 11: Piloto e ajustes (operação)

- [ ] **Step 1:** os curadores preenchem a aba `Turmas` (1960 → hoje) e a descrição de QEMA 2 (o item pendente). A descrição é atualizada em `FUNCOES_DESC` e publicada.
- [ ] **Step 2:** piloto com 6 a 10 ex-instrutores de décadas diferentes, **incluindo ao menos 2 com mais de 60 anos** (C10). Medir, com cronômetro e observação:
  - autocadastro de um período de 3 anos com promoção: menos de 90 s;
  - 10 colegas de um ano: menos de 2 min;
  - contar quantas vezes alguém perguntou "o que é isso?"; a meta é zero.
- [ ] **Step 3:** corrigir os textos e telas onde houve travamento; `npm test`; republicar.
- [ ] **Step 4:** conferir as abas `Alertas` e `Passagens` (DIVERGENTE) geradas no piloto e ajustar a rotina de curadoria.

### Task 12: Lançamento e rotina (operação)

- [ ] **Step 1:** dar ciência informal ao Cmt do Curso atual (cortesia; D10) e pedir autorização aos administradores dos grupos de turma.
- [ ] **Step 2:** lançamento em ondas, grupo a grupo, com `textoConvite`.
- [ ] **Step 3: Rotina dos curadores**, 10 min por dia:
  - `Alertas` não resolvidos;
  - `DIVERGENTE`;
  - `PENDENTE` com mais de 14 dias;
  - pares de `POSSIVEL_DUPLICATA` → `Mesclar`.
  - Uma vez por semana, conferir se o backup diário está sendo criado.
- [ ] **Step 4:** campanha quinzenal com `textoCacaLacunas`, da década mais recente para a mais antiga.
- [ ] **Step 5:** README com o **termo de passagem de curadoria** (conta, recuperação e acessos) e a **rotina anual**: no início do ano letivo, os instrutores do ano são registrados.

---

## Autorrevisão (feita)

- **Cobertura dos riscos:**
  - A1 → T4 `resumoAno` + T2 `lacunasCurtas` + T7;
  - A2/A3 → T2 + T7;
  - A4 → T7;
  - A5 → T1 (`exigeTurma`) + T3 `resolverMilitar` + T8;
  - A6 → T1 `FUNCOES_DESC` + T7;
  - A7 → Global Constraints;
  - A8 → T2 `fraseRevisao` + T7;
  - A9 → T1 `parecidos` + T4 `sugerirParaAno` + T8;
  - A10 → Global Constraints (48 px);
  - B1 → D2/D4 + T3;
  - B2 → T3 PARA_OUTRO + T7;
  - B3 → T7;
  - B4 → T3 alertas + T6 aba Alertas;
  - B5 → T3 regra 6;
  - B6 → T3 `podeCorroborar` + T9;
  - C1 → T7;
  - C2 → período;
  - C3 → Global Constraints + T9;
  - C4 → T3 CONTESTAR + T9;
  - C5–C6 → T7/T8;
  - C7 → T9;
  - C8 → T4 `anoDeAbertura` + T9;
  - C9 → T9;
  - C10 → Global Constraints + T7 + T11;
  - D1 → T3;
  - D2 → T4 `postoMaisComum` + T8;
  - D3 → T4 `continuaram` + T8;
  - D4 → T1 `separarLista` + T8;
  - D5 → T6 cache + T7;
  - D6 → T7/T8.
- **Nomes consistentes:** `informanteChave`, `podeCorroborar`, `paraPublico`, `AnoInformado`, `postos[]`/`funcoes[]` são usados do mesmo jeito em todas as tasks.
- **Pendências declaradas:** a descrição de QEMA 2 e a tabela de turmas (Task 11, Step 1).
