# Registro Histórico dos Instrutores do Curso de Infantaria (EsAO) — Plano de Execução

> ⚠️ **SUBSTITUÍDO pela Linha de Ação de 2026-12-03** (`2026-12-03-linha-de-acao-registro-instrutores-cinf.md`). Mantido só como referência dos *Requisitos* originais; não executar as tasks abaixo.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um link único, divulgado pelo WhatsApp, em que ex-instrutores do Curso de Infantaria da EsAO registram a si mesmos e aos colegas de que se lembram, ano a ano, com os registros de terceiros ficando "a confirmar" até serem validados.

**Architecture:** Página estática mobile-first (HTML/JS puro, sem build) hospedada no GitHub Pages, com prévia de link bonita no WhatsApp. Ela conversa com um Web App do Google Apps Script que grava numa Planilha Google — a planilha é ao mesmo tempo o banco de dados e o painel de curadoria. Toda a lógica (normalização, validação, regras de confirmação, montagem do quadro por ano, textos de WhatsApp) fica em módulos JS puros, testados em Node e reutilizados tanto pela página quanto pelo Apps Script.

**Tech Stack:** HTML/CSS/JS (ES2019, sem frameworks), Google Apps Script (V8) + Google Sheets, `@google/clasp` para deploy, Node ≥ 18 (`node --test`) para testes, GitHub Pages (GitHub Actions) para hospedagem.

**Spec:** seção **Requisitos** abaixo (derivada do pedido original; não há documento de spec separado).

**Execução escolhida pelo usuário (2026-11-24):** subagentes por tarefa (superpowers:subagent-driven-development). Tasks 1–4 são só código e testes; a Task 5 em diante exige o usuário logado em `cinf.instrucoes@gmail.com`; as Tasks 8–9 são operacionais (curadores).

---

## Requisitos (spec)

1. Registrar **todos** os militares que foram instrutores do Curso de Infantaria da EsAO, desde o ano mais antigo que se conseguir resgatar.
2. Destacar quem foi **Cmt do Curso** e quem foi **QEMA 2**; os demais aparecem como **Instrutor**.
3. Dados por militar: **nome de guerra**, **turma de formação da AMAN** (ano), e, **para cada ano** em que efetivamente foi instrutor do C Inf: **posto** naquele ano (captura promoções) e **função** naquele ano.
4. Difusão via **WhatsApp** (grupos de turma e difusão geral): um link só, que abre direto no celular, sem login nem instalação.
5. O ex-instrutor preenche **o próprio** registro e pode preencher **os de outros**; registros de terceiros só valem (ficam "oficiais") **mediante confirmação**.
6. Preenchimento **rápido e intuitivo** ("vamos cavar fundo"): o informante deve conseguir lançar vários colegas de um mesmo ano em sequência.
7. **Mínimo de erros**: evitar duplicatas, grafias diferentes, anos impossíveis e postos incoerentes.

## Decisões tomadas neste plano (confirmadas pelo usuário em 2026-11-24)

| # | Decisão | Valor adotado | Por quê |
|---|---------|---------------|---------|
| D1 | Plataforma | Google Sheets + Apps Script + GitHub Pages | Custo zero, sem servidor, curadoria direto na planilha |
| D1a | Conta institucional | **`cinf.instrucoes@gmail.com`** é dona da planilha, do projeto Apps Script e da implantação do Web App (o Web App "executa como" essa conta). Login nessa conta é sempre feito pelo próprio usuário — a senha nunca entra em arquivos, chat ou scripts | Deixa o registro independente de contas pessoais e facilita a passagem de bastão entre curadores |
| D2 | Autocadastro | Entra **CONFIRMADO** na hora | Quem sabe melhor do próprio histórico é o próprio militar |
| D3 | Registro de terceiro | Entra **PENDENTE**; vira CONFIRMADO quando **(a)** o próprio militar confirma pelo link, **(b)** `2` outros ex-instrutores distintos corroboram, ou **(c)** um curador aprova na planilha | Equilibra rapidez e confiabilidade |
| D4 | Identificação do informante | Nome de guerra + turma (+ WhatsApp opcional, nunca público), lembrados no celular | Zero atrito, sem senha |
| D5 | Ano inicial do quadro | `1950` (configurável) | Ajustar ao ano mais antigo que se pretende resgatar |
| D6 | Postos aceitos | `Cap`, `Maj`, `TC`, `Cel` | Postos típicos de instrutor/Cmt na EsAO |
| D7 | Curadores | 2 a 3 militares com acesso de edição à planilha | Resolvem divergências e aprovam pendências antigas |
| D8 | Nível de segurança | Sem login: quem abre um link de confirmação declara "sou eu". Aceito para um registro histórico; toda ação fica na aba `Log` e os curadores podem reverter | Login travaria a adesão via WhatsApp |
| D9 | Nomes das turmas da AMAN | Tabela `Turmas` (ano → nome) preenchida pelos curadores | Seletor mostra "1998 — Turma <nome>", reduzindo erro de ano |

## Global Constraints

- Idioma: pt-BR. Abreviaturas de posto exatamente: `Cap`, `Maj`, `TC`, `Cel` (nessa ordem hierárquica).
- Códigos de função: `CMT`, `QEMA2`, `INSTRUTOR`; rótulos exibidos exatamente: `Cmt do Curso`, `QEMA 2`, `Instrutor`.
- Status de uma passagem (militar × ano): `CONFIRMADO`, `PENDENTE`, `DIVERGENTE`, `REJEITADO`.
- Sem login. Dados públicos: posto, nome de guerra, turma, ano, função, status. **Nunca** expor WhatsApp do informante; o token de confirmação de um militar só é devolvido na resposta do POST a quem acabou de informá-lo (para o botão "Avisar no WhatsApp"), nunca na leitura pública.
- Mobile-first; deve funcionar no navegador interno do WhatsApp (Android e iOS). Meta: autocadastro ≤ 2 min; cada colega adicional ≤ 15 s.
- Front sem etapa de build e sem dependências externas; Node ≥ 18 apenas para testes.
- Módulos em `src/` usam o padrão UMD mínimo: definem funções globais e terminam com `if (typeof module !== 'undefined') module.exports = {...}` — assim rodam no navegador, no Apps Script e no Node sem alteração.
- Toda submissão recebida é gravada na aba `Log` (auditoria), inclusive as rejeitadas.
- Custo zero de infraestrutura.

## Review Focus

1. **Nome de guerra digitado com posto ou grafia diferente** ("Maj. Silva", "silva ", "SÍLVA") — deve virar o mesmo militar `SILVA`, e nomes parecidos na mesma turma devem gerar sugestão "É este?". Testes na Task 1.
2. **Terceiro informa a turma errada** (1997 em vez de 1998) — sem cuidado, nasce um militar duplicado. A página deve sugerir militares com o mesmo nome em turmas ±2 antes de criar um novo. Teste `sugerirExistentes` na Task 1.
3. **Duplo toque em "Enviar" / reenvio com conexão ruim** — a mesma submissão não pode gerar duas corroborações nem linhas duplicadas. Cada envio leva um `idEnvio`; o segundo é ignorado. Teste na Task 2.
4. **Link de confirmação aberto por outra pessoa no grupo** — quem não é o próprio militar não pode "autoconfirmar"; a ação dele conta apenas como corroboração. Teste na Task 2.
5. **Dois Cmt (ou dois QEMA 2) no mesmo ano** — pode ser troca no meio do ano, ou erro. Ambos aparecem, mas o ano recebe um alerta para os curadores. Teste na Task 3.

---

## Estrutura de arquivos

```
Instrutores C Inf/
├── package.json                  # "test": "node --test src/"
├── .gitignore
├── README.md                     # como implantar, como curar, links
├── src/                          # lógica pura, compartilhada (browser + Apps Script + Node)
│   ├── core.js                   # constantes, normalização, validação, sugestões
│   ├── core.test.js
│   ├── regras.js                 # aplicar submissões, status, corroboração, visão pública
│   ├── regras.test.js
│   ├── quadro.js                 # quadro por ano, lacunas, alertas, cobertura
│   ├── quadro.test.js
│   ├── mensagens.js              # textos e links de WhatsApp
│   └── mensagens.test.js
├── apps-script/
│   ├── appsscript.json
│   ├── Code.gs                   # doGet/doPost, leitura/gravação da planilha, menu de curadoria
│   └── .clasp.json               # (gerado pelo clasp, não versionar o scriptId se o repo for público)
├── scripts/
│   └── build-gas.mjs             # copia src/{core,regras,quadro,mensagens}.js → apps-script/*.gs
├── web/
│   ├── index.html                # telas: início, eu, outros, quadro, confirmar
│   ├── styles.css
│   ├── app.js                    # roteamento por hash, formulários, envio, rascunho
│   ├── config.js                 # URL do Web App, ano inicial, URL pública do site
│   └── og.png                    # imagem 1200×630 para prévia no WhatsApp (fornecida pelo usuário)
└── .github/workflows/pages.yml   # publica web/ + src/ no GitHub Pages
```

## Modelo de dados (planilha "Registro Instrutores C Inf")

Abas e cabeçalhos exatos (linha 1):

- `Militares`: `chave | nome_guerra | turma | nome_completo | token | criado_em | criado_por`
- `Passagens`: `id | chave | ano | posto | funcao | status | informado_por | corroborado_por | confirmado_por | criado_em | atualizado_em`
  (`corroborado_por` = chaves separadas por `;`; `confirmado_por` ∈ `PROPRIO`, `CORROBORACAO`, `CURADOR:<email>`, vazio)
- `Informantes`: `chave | nome_guerra | turma | whatsapp | primeira_vez | ultima_vez`
- `Log`: `em | id_envio | tipo | resultado | json`
- `Turmas`: `ano | nome`

`chave` de militar = `NOMEGUERRA_SEM_ACENTO|TURMA`, ex.: `JOAO SILVA|1998`.

---

### Task 1: Núcleo — normalização, validação e sugestões (`src/core.js`)

**Files:**
- Create: `package.json`, `.gitignore`, `src/core.js`
- Test: `src/core.test.js`

**Interfaces:**
- Produces:
  - `POSTOS: string[]` = `['Cap','Maj','TC','Cel']`
  - `FUNCOES: {CMT:'Cmt do Curso', QEMA2:'QEMA 2', INSTRUTOR:'Instrutor'}`
  - `CONFIG: {ANO_INICIAL:1950, TURMA_MIN:1940, ANOS_MIN_APOS_TURMA:5, ANOS_AVISO_APOS_TURMA:8, CORROBORACOES_PARA_CONFIRMAR:2}`
  - `normalizarNomeGuerra(s: string): string` — maiúsculas, espaços colapsados, remove prefixos de posto/graduação no início (`CAP`, `CAP.`, `MAJ`, `TC`, `TEN CEL`, `CEL`, `GEN`, `1º TEN`, `1 TEN`, `2º TEN`, `TEN`); mantém acentos.
  - `semAcento(s: string): string`
  - `chaveMilitar(nomeGuerra: string, turma: number): string`
  - `validarPassagem(p: {nomeGuerra, turma, ano, posto, funcao}, anoAtual: number): {erros: string[], avisos: string[]}`
  - `validarProgressao(passagens: {ano:number, posto:string}[]): string[]`
  - `sugerirExistentes(nomeGuerra: string, turma: number, militares: {chave, nomeGuerra, turma}[]): {chave, nomeGuerra, turma, motivo: 'MESMO_NOME_TURMA_PROXIMA'|'NOME_PARECIDO'}[]` — mesmo nome (sem acento) com turma a ±2 anos; ou distância de Levenshtein ≤ 2 na mesma turma. Exclui correspondência exata (mesma chave).

- [ ] **Step 1: Criar `package.json` (`{"name":"registro-instrutores-cinf","private":true,"scripts":{"test":"node --test src/"}}`), `.gitignore` (`node_modules/`, `.clasp.json`) e rodar `git init`.**

- [ ] **Step 2: Escrever os testes que falham em `src/core.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const c = require('./core.js');

test('normalizarNomeGuerra remove posto e padroniza', () => {
  assert.equal(c.normalizarNomeGuerra('  maj.  silva '), 'SILVA');
  assert.equal(c.normalizarNomeGuerra('Ten Cel Araújo'), 'ARAÚJO');
  assert.equal(c.normalizarNomeGuerra('1º Ten Costa Neto'), 'COSTA NETO');
  assert.equal(c.normalizarNomeGuerra('Cap'), 'CAP'); // não apaga o nome inteiro
});

test('chaveMilitar ignora acento e caixa', () => {
  assert.equal(c.chaveMilitar('Sílva', 1998), 'SILVA|1998');
  assert.equal(c.chaveMilitar('Maj Silva', 1998), 'SILVA|1998');
});

test('validarPassagem: erros', () => {
  const ok = { nomeGuerra: 'SILVA', turma: 1998, ano: 2010, posto: 'Cap', funcao: 'INSTRUTOR' };
  assert.deepEqual(c.validarPassagem(ok, 2026).erros, []);
  assert.match(c.validarPassagem({ ...ok, nomeGuerra: ' ' }, 2026).erros[0], /nome de guerra/i);
  assert.match(c.validarPassagem({ ...ok, ano: 2027 }, 2026).erros[0], /ano/i);
  assert.match(c.validarPassagem({ ...ok, ano: 1949 }, 2026).erros[0], /ano/i);
  assert.match(c.validarPassagem({ ...ok, ano: 2002 }, 2026).erros[0], /turma/i); // < turma+5
  assert.match(c.validarPassagem({ ...ok, posto: 'Ten' }, 2026).erros[0], /posto/i);
  assert.match(c.validarPassagem({ ...ok, funcao: 'S3' }, 2026).erros[0], /fun/i);
});

test('validarPassagem: avisos', () => {
  const base = { nomeGuerra: 'SILVA', turma: 1998, posto: 'Cap', funcao: 'INSTRUTOR' };
  assert.equal(c.validarPassagem({ ...base, ano: 2004 }, 2026).avisos.length, 1); // < turma+8
  assert.equal(c.validarPassagem({ ...base, ano: 2012, funcao: 'CMT' }, 2026).avisos.length, 1); // Cmt como Cap
});

test('validarProgressao detecta posto regredindo', () => {
  assert.deepEqual(c.validarProgressao([{ ano: 2008, posto: 'Cap' }, { ano: 2009, posto: 'Maj' }]), []);
  assert.equal(c.validarProgressao([{ ano: 2009, posto: 'Maj' }, { ano: 2008, posto: 'Cap' }, { ano: 2010, posto: 'Cap' }]).length, 1);
});

test('sugerirExistentes: turma vizinha e nome parecido', () => {
  const ms = [
    { chave: 'SILVA|1998', nomeGuerra: 'SILVA', turma: 1998 },
    { chave: 'SOUZA|1998', nomeGuerra: 'SOUZA', turma: 1998 },
    { chave: 'SILVA|2005', nomeGuerra: 'SILVA', turma: 2005 },
  ];
  const r1 = c.sugerirExistentes('Silva', 1997, ms);
  assert.deepEqual(r1.map(x => [x.chave, x.motivo]), [['SILVA|1998', 'MESMO_NOME_TURMA_PROXIMA']]);
  const r2 = c.sugerirExistentes('SOUSA', 1998, ms);
  assert.deepEqual(r2.map(x => x.chave), ['SOUZA|1998']);
  assert.deepEqual(c.sugerirExistentes('SILVA', 1998, ms).filter(x => x.chave === 'SILVA|1998'), []);
});
```

- [ ] **Step 3: Rodar `npm test` — Esperado: FAIL ("Cannot find module './core.js'").**

- [ ] **Step 4: Implementar `src/core.js` com as assinaturas acima.** Mensagens de erro em pt-BR contendo as palavras testadas ("nome de guerra", "ano", "turma", "posto", "função"). Prefixos de posto removidos só se sobrar nome depois deles. Levenshtein simples em `semAcento(...)`.

- [ ] **Step 5: Rodar `npm test` — Esperado: PASS.**

- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: núcleo de normalização e validação"`

---

### Task 2: Regras de submissão e confirmação (`src/regras.js`)

**Files:**
- Create: `src/regras.js`
- Test: `src/regras.test.js`

**Interfaces:**
- Consumes: `chaveMilitar`, `normalizarNomeGuerra`, `validarPassagem`, `validarProgressao`, `CONFIG` (Task 1).
- Produces:
  - Tipos (JSDoc):
    - `Militar = {chave, nomeGuerra, turma, nomeCompleto, token, criadoEm, criadoPor}`
    - `Passagem = {id, chave, ano, posto, funcao, status, informadoPor, corroboradoPor: string[], confirmadoPor, criadoEm, atualizadoEm}`
    - `Estado = {militares: Militar[], passagens: Passagem[], idsEnvio: string[]}`
    - `Submissao =`
      `{tipo:'REGISTRAR', idEnvio, informante:{nomeGuerra, turma, whatsapp?}, itens:[{nomeGuerra, turma, nomeCompleto?, ano, posto, funcao}]}`
      `| {tipo:'CORROBORAR', idEnvio, informante, passagemIds: string[]}`
      `| {tipo:'CONFIRMAR', idEnvio, informante, token, decisoes:[{passagemId, aceita: boolean, posto?, funcao?}]}`
    - `Ctx = {agora: string /*ISO*/, anoAtual: number, gerarId: () => string, gerarToken: () => string}`
    - `Resultado = {ok: boolean, erros: {item: number|null, msg: string}[], avisos: string[], militaresNovos: Militar[], passagensNovas: Passagem[], passagensAlteradas: Passagem[]}`
  - `aplicarSubmissao(estado: Estado, sub: Submissao, ctx: Ctx): Resultado` — pura; **não** muta `estado`; tudo-ou-nada (qualquer erro de validação → `ok:false` e listas vazias).
  - `paraPublico(estado: Estado): {militares: {chave, nomeGuerra, turma}[], passagens: (Omit<Passagem,'corroboradoPor'|'informadoPor'> & {nCorroboracoes: number})[]}` — nunca inclui `token`, `nomeCompleto` nem WhatsApp; exclui `REJEITADO`.

Regras de `aplicarSubmissao` (a implementar exatamente):
1. `idEnvio` já presente em `estado.idsEnvio` → `ok:true` sem alterações (idempotência).
2. REGISTRAR — para cada item, `chave = chaveMilitar(item)`; `ehProprio = chave === chaveMilitar(informante)`. Militar inexistente → cria com `token = ctx.gerarToken()`.
   - Sem passagem (chave, ano): cria com status `CONFIRMADO` (+`confirmadoPor:'PROPRIO'`) se `ehProprio`, senão `PENDENTE`.
   - Com passagem e mesmo posto+função: se informante ≠ `informadoPor` e ∉ `corroboradoPor` e não é o próprio → adiciona corroboração; se `ehProprio` → `CONFIRMADO/PROPRIO`.
   - Com passagem e valores diferentes: `ehProprio` → sobrescreve e `CONFIRMADO/PROPRIO`; passagem existente já `CONFIRMADO/PROPRIO` → cria nova passagem `DIVERGENTE` (a existente permanece); caso contrário → existente e nova ficam `DIVERGENTE`.
   - Após juntar com as passagens existentes do militar, `validarProgressao` com erro → falha a submissão.
3. CORROBORAR — para cada id: ignora se o informante é o `informadoPor` ou já corroborou; adiciona; ao atingir `CONFIG.CORROBORACOES_PARA_CONFIRMAR` corroboradores distintos, `PENDENTE` → `CONFIRMADO/CORROBORACAO`.
4. CONFIRMAR — localiza militar por `token` (inexistente → erro "Link de confirmação inválido"). Se `chaveMilitar(informante) !== militar.chave` → trata como CORROBORAR das decisões aceitas (Review Focus 4). Senão: aceita → aplica posto/função se vierem, `CONFIRMADO/PROPRIO`; recusa → `REJEITADO`.

- [ ] **Step 1: Escrever os testes que falham em `src/regras.test.js`**, com um `ctx` determinístico (`agora:'2026-11-24T12:00:00Z'`, `anoAtual:2026`, `gerarId` e `gerarToken` contadores `'p1','p2'…` / `'t1','t2'…`). Casos e asserções:
  - `autocadastro_confirma_na_hora`: informante SILVA/1998 registra a si em 2010 Cap INSTRUTOR → 1 militar novo com `token:'t1'`, 1 passagem `status:'CONFIRMADO'`, `confirmadoPor:'PROPRIO'`.
  - `terceiro_fica_pendente`: SOUZA/1997 registra SILVA/1998 → passagem `PENDENTE`, `informadoPor:'SOUZA|1997'`.
  - `duas_corroboracoes_confirmam`: PENDENTE + CORROBORAR de A, depois de B → após a 1ª `PENDENTE` com `corroboradoPor.length===1`; após a 2ª `CONFIRMADO`, `confirmadoPor:'CORROBORACAO'`.
  - `informante_nao_corrobora_a_si_mesmo`: quem informou tenta corroborar → `corroboradoPor` vazio.
  - `registro_igual_por_terceiro_conta_como_corroboracao`: dois REGISTRAR idênticos de informantes diferentes → 1 passagem com 1 corroboração, sem duplicar.
  - `divergencia_marca_ambos`: terceiro A diz 2010 Cap; terceiro B diz 2010 Maj → 2 passagens `DIVERGENTE`.
  - `proprio_sobrepoe_terceiro`: terceiro diz 2010 Cap INSTRUTOR; próprio diz 2010 Maj QEMA2 → 1 passagem Maj/QEMA2 `CONFIRMADO`.
  - `idEnvio_repetido_e_ignorado` (Review Focus 3): mesma submissão com `idEnvio:'e1'` e `estado.idsEnvio:['e1']` → `ok:true`, listas vazias.
  - `link_de_confirmacao_por_outro_vira_corroboracao` (Review Focus 4): CONFIRMAR com token de SILVA mas informante SOUZA → passagem segue `PENDENTE` com `corroboradoPor:['SOUZA|1997']`.
  - `confirmar_recusa_rejeita`: próprio recusa → `REJEITADO`; `paraPublico` não a inclui.
  - `progressao_invalida_falha_tudo`: próprio registra 2009 Maj e 2010 Cap no mesmo envio → `ok:false`, listas vazias.
  - `paraPublico_nao_vaza_token`: `JSON.stringify(paraPublico(estado))` não contém `'t1'` nem `'whatsapp'`.

- [ ] **Step 2: Rodar `npm test` — Esperado: FAIL (módulo inexistente).**
- [ ] **Step 3: Implementar `src/regras.js` seguindo as regras 1–4.** Clonar passagens alteradas (`{...p, corroboradoPor:[...p.corroboradoPor]}`) para manter a função pura.
- [ ] **Step 4: Rodar `npm test` — Esperado: PASS (todas as tasks).**
- [ ] **Step 5: Commit** — `git add src/regras.js src/regras.test.js && git commit -m "feat: regras de submissão, corroboração e confirmação"`

---

### Task 3: Quadro por ano, lacunas e alertas (`src/quadro.js`)

**Files:**
- Create: `src/quadro.js`
- Test: `src/quadro.test.js`

**Interfaces:**
- Consumes: `FUNCOES`, `POSTOS` (Task 1); saída de `paraPublico` (Task 2).
- Produces:
  - `rotulo(posto: string, nomeGuerra: string, turma: number): string` → `'Maj SILVA (T 1998)'`
  - `montarQuadro(publico, anoInicial: number, anoAtual: number): AnoQuadro[]` em ordem **decrescente** de ano, onde
    `AnoQuadro = {ano, cmt: Pessoa[], qema2: Pessoa[], instrutores: Pessoa[], pendentes: Pessoa[], lacunas: ('CMT'|'QEMA2'|'INSTRUTORES')[], alertas: string[]}`
    e `Pessoa = {passagemId, chave, rotulo, status, nCorroboracoes}`. Só `CONFIRMADO` entra em `cmt/qema2/instrutores`; `PENDENTE` e `DIVERGENTE` entram em `pendentes`. Ordenação dentro do ano: posto desc, depois nome.
  - `resumoCobertura(quadro: AnoQuadro[]): {anos: number, anosComCmt: number, anosComQema2: number, militares: number, pendentes: number, anosSemCmt: number[]}`

- [ ] **Step 1: Testes que falham**:
  - `rotulo` → `'Maj SILVA (T 1998)'`.
  - `montarQuadro` com anoInicial 2008, anoAtual 2010 → 3 entradas `[2010, 2009, 2008]`; ano sem ninguém tem `lacunas` `['CMT','QEMA2','INSTRUTORES']`.
  - Passagem `PENDENTE` aparece em `pendentes` e o ano continua com lacuna `CMT` se for a única de Cmt.
  - Dois `CMT` confirmados em 2009 → `alertas` contém `'2 Cmt do Curso registrados em 2009'` (Review Focus 5); idem para QEMA 2 com `'2 QEMA 2 registrados em 2009'`.
  - `resumoCobertura` → `anosSemCmt` lista exatamente os anos sem Cmt confirmado.
- [ ] **Step 2: `npm test` — Esperado: FAIL.**
- [ ] **Step 3: Implementar `src/quadro.js`.**
- [ ] **Step 4: `npm test` — Esperado: PASS.**
- [ ] **Step 5: Commit** — `feat: quadro por ano com lacunas e alertas`.

---

### Task 4: Textos e links de WhatsApp (`src/mensagens.js`)

**Files:**
- Create: `src/mensagens.js`
- Test: `src/mensagens.test.js`

**Interfaces:**
- Consumes: `rotulo`, `resumoCobertura` (Task 3).
- Produces:
  - `linkWhatsApp(texto: string): string` → `'https://wa.me/?text=' + encodeURIComponent(texto)`
  - `textoConvite(urlSite: string, resumo): string`
  - `textoPedidoConfirmacao(rotuloMilitar: string, urlConfirmacao: string): string`
  - `textoCacaLacunas(urlSite: string, anosSemCmt: number[], max = 10): string` — lista até `max` anos; se houver mais, termina com `e mais N anos`.
  - `urlConfirmacao(urlSite: string, token: string): string` → `urlSite + '#confirmar/' + token`
  - `urlAno(urlSite: string, ano: number): string` → `urlSite + '#outros/' + ano`

Textos exatos (copy fixada — ajustar só com aprovação do usuário):

```
textoConvite:
*Instrutores do Curso de Infantaria – EsAO* 🎖️
Estamos resgatando a história de TODOS que foram instrutores do C Inf (Cmt do Curso, QEMA 2 e instrutores).
Já temos {militares} militares e {anosComCmt} de {anos} anos com Cmt identificado.
Leva 2 minutos: registre-se e ajude a lembrar dos seus companheiros 👉 {urlSite}

textoPedidoConfirmacao:
{rotuloMilitar}, você foi lembrado como instrutor do Curso de Infantaria da EsAO! 🎖️
Confira e confirme seus anos (1 minuto): {urlConfirmacao}

textoCacaLacunas:
🔎 *Quem foi o Cmt do Curso de Infantaria em…*
{anos separados por ", "}
Se você lembra, registre aqui: {urlSite}#quadro
```

- [ ] **Step 1: Testes que falham** — `linkWhatsApp('a b&c')` → `'https://wa.me/?text=a%20b%26c'`; `textoConvite` contém o `urlSite` e os números do resumo; `textoCacaLacunas(url, [1985,1984,…12 anos], 10)` termina com `e mais 2 anos` antes da linha do link; `urlConfirmacao('https://x.org/', 't9')` → `'https://x.org/#confirmar/t9'`.
- [ ] **Step 2: `npm test` — FAIL. Step 3: implementar. Step 4: `npm test` — PASS.**
- [ ] **Step 5: Commit** — `feat: mensagens e links de WhatsApp`.

---

### Task 5: Backend no Google Apps Script + planilha

**Files:**
- Create: `apps-script/appsscript.json`, `apps-script/Code.gs`, `scripts/build-gas.mjs`, `README.md` (seção "Implantação do backend")

**Interfaces:**
- Consumes: `aplicarSubmissao`, `paraPublico` (Task 2); `CONFIG` (Task 1).
- Produces (contrato HTTP usado pela Task 6):
  - `GET  {WEBAPP_URL}?acao=dados` → `200 {ok:true, dados: paraPublico(estado), turmas: [{ano, nome}]}`
  - `GET  {WEBAPP_URL}?acao=confirmacao&token=T` → `{ok:true, militar:{chave, nomeGuerra, turma}, passagens: Passagem[] }` (só as do militar, sem `informadoPor`) ou `{ok:false, erro:'Link de confirmação inválido'}`
  - `POST {WEBAPP_URL}` com corpo `Submissao` em JSON e `Content-Type: text/plain;charset=utf-8` (evita preflight CORS) → `Resultado` (sem dados privados) + `avisar: [{rotulo, token}]` com cada militar informado por terceiro nesse envio que ainda não tem passagem `CONFIRMADO/PROPRIO` (alimenta o botão "Avisar no WhatsApp").

- [ ] **Step 1: Criar a planilha na conta `cinf.instrucoes@gmail.com`** (o usuário faz login no Google Drive com essa conta) com o nome "Registro Instrutores C Inf", as 5 abas e os cabeçalhos exatos da seção *Modelo de dados*; proteger as abas `Log` e `Informantes` (só curadores). Compartilhar edição com os e-mails pessoais dos curadores (D7).
- [ ] **Step 2: `scripts/build-gas.mjs`** — copia `src/core.js`, `src/regras.js`, `src/quadro.js`, `src/mensagens.js` para `apps-script/` com extensão `.gs` (sem transformar o conteúdo; o guarda `typeof module` já os torna compatíveis). Adicionar ao `package.json`: `"build:gas": "node scripts/build-gas.mjs"`, `"deploy:gas": "npm run build:gas && clasp push"`.
- [ ] **Step 3: `Code.gs`** com `doGet(e)`, `doPost(e)`, `lerEstado_(): Estado`, `gravarResultado_(res: Resultado, sub: Submissao): void`, `registrarInformante_(informante)`, `logar_(sub, res)`, e `onOpen()` criando o menu **Curadoria → Aprovar linhas selecionadas / Rejeitar linhas selecionadas** (altera `status` e grava `confirmado_por = 'CURADOR:' + Session.getActiveUser().getEmail()`). `doPost` envolve leitura→`aplicarSubmissao`→gravação em `LockService.getScriptLock().waitLock(20000)`. `ctx.gerarToken` = 10 caracteres de `Utilities.getUuid()` sem hífens; `ctx.gerarId` = `Utilities.getUuid()`. `idsEnvio` lidos da coluna `id_envio` de `Log`. Campo-isca `site` no corpo: se preenchido, responde `ok:true` sem gravar (anti-robô).
- [ ] **Step 4: Implantar** — ativar a API do Apps Script em script.google.com/home/usersettings **logado como `cinf.instrucoes@gmail.com`**; o usuário roda `npx @google/clasp login` e escolhe essa conta na janela do Google (o agente não digita a senha); confirmar com `npx @google/clasp show-authorized-user` que aparece `cinf.instrucoes@gmail.com`; então `clasp create --type sheets --parentId <ID_DA_PLANILHA> --rootDir apps-script` (ou `clasp clone` se o script já existir), `npm run deploy:gas`, depois *Implantar → Nova implantação → App da Web*, executar como **Eu**, acesso **Qualquer pessoa**. Anotar a URL em `web/config.js` (Task 6) e no README.
- [ ] **Step 5: Verificar com curl** (substituir `$URL`):

```bash
curl -sL "$URL?acao=dados"
```
Esperado: `{"ok":true,"dados":{"militares":[],"passagens":[]},"turmas":[...]}`

```bash
curl -sL -H 'Content-Type: text/plain' -d '{"tipo":"REGISTRAR","idEnvio":"teste-1","informante":{"nomeGuerra":"TESTE","turma":1990},"itens":[{"nomeGuerra":"TESTE","turma":1990,"ano":2000,"posto":"Cap","funcao":"INSTRUTOR"}]}' "$URL"
```
Esperado: `"ok":true`; a aba `Passagens` ganha 1 linha `CONFIRMADO`; repetir o mesmo comando não cria nova linha (idempotência). Apagar as linhas de teste depois.

- [ ] **Step 6: Commit** — `feat: backend Apps Script e planilha`.

---

### Task 6: Página mobile (`web/`)

**Files:**
- Create: `web/index.html`, `web/styles.css`, `web/app.js`, `web/config.js`
- Copy no deploy: `src/core.js`, `src/quadro.js`, `src/mensagens.js` (carregados por `<script>`)

**Interfaces:**
- Consumes: contrato HTTP da Task 5; `normalizarNomeGuerra`, `validarPassagem`, `validarProgressao`, `sugerirExistentes`, `POSTOS`, `FUNCOES` (Task 1); `montarQuadro`, `resumoCobertura`, `rotulo` (Task 3); todas de `mensagens.js` (Task 4).
- Produces: `web/config.js` define `window.CINF = {WEBAPP_URL, URL_SITE, ANO_INICIAL: 1950}`.

Telas (roteamento por hash; tudo em uma página, sem recarregar):

1. **`#inicio`** — título, contador ("{militares} instrutores registrados · {anosComCmt}/{anos} anos com Cmt"), três botões grandes:
   **"Fui instrutor do C Inf"** · **"Lembro de outros instrutores"** · **"Ver o quadro por ano"**. Rodapé: botão "Compartilhar no WhatsApp" (`textoConvite`).
2. **Identificação (uma vez só)** — antes do primeiro envio: nome de guerra + turma da AMAN (seletor `ano — Turma <nome>` a partir de `turmas`) + WhatsApp opcional. Salvo em `localStorage['cinf.informante']`; exibido como "Você: Maj SILVA (T 1998) · trocar".
3. **`#eu`** — grade de anos em chips (década por linha, de `ANO_INICIAL` ao ano atual; décadas recolhíveis, abre na década sugerida = turma+8). Tocar um ano o seleciona; cada ano selecionado mostra uma linha compacta com posto (botões segmentados Cap/Maj/TC/Cel) e função (Instrutor/QEMA 2/Cmt do Curso). **O posto e a função do último ano escolhido são repetidos automaticamente no próximo** — normalmente basta tocar os anos. Nome completo opcional. Validação ao vivo (`validarPassagem`, `validarProgressao`) com avisos em amarelo e erros em vermelho, bloqueando o envio só em erro.
4. **`#outros/<ano>`** — modo "lista rápida": escolhe o ano (ou chega já com ele, vindo do quadro); depois linhas de *nome de guerra · turma · posto · função* com foco automático; **Enter/“+ Próximo” adiciona outra linha mantendo posto/função**. Autocompletar de nomes já existentes (`<datalist>`); ao sair do campo, `sugerirExistentes` mostra "Você quis dizer Maj SILVA (T 1998)?" com um toque para aceitar (Review Focus 1 e 2). Botão "Trocar ano" mantém a lista enviada e começa outra.
5. **`#quadro`** — lista decrescente por ano (`montarQuadro`): Cmt e QEMA 2 em destaque, instrutores abaixo, pendentes em cinza com botão **"Confirmo"** (envia CORROBORAR) e contagem de corroborações. Lacunas aparecem como "❓ Cmt do Curso não registrado — **você sabe?**" levando a `#outros/<ano>`. Filtro por década e busca por nome. Alertas de ano (2 Cmt) mostrados discretamente.
6. **`#confirmar/<token>`** — "Você é o Maj SILVA (T 1998)?" → se sim, define o informante como ele; lista os anos informados por colegas com ✓/✗ e edição de posto/função; "Adicionar outro ano" (vira REGISTRAR próprio). Envia CONFIRMAR.
7. **Tela de sucesso** (após qualquer envio) — "Registrado! 🎖️"; se houve militares novos informados por terceiro, um botão por militar **"Avisar {rótulo} no WhatsApp"** (`textoPedidoConfirmacao` + `urlConfirmacao(token)`); botão "Compartilhar no grupo da turma" (`textoConvite`); atalho "Lembrar de mais alguém em {ano}".

Comportamentos transversais:
- Cada envio gera `idEnvio = crypto.randomUUID()` (fallback `Date.now()+Math.random()`); botão desabilitado enquanto envia; em falha de rede, o rascunho fica em `localStorage['cinf.rascunho']` e a página oferece "Reenviar" com o **mesmo** `idEnvio`.
- Campo-isca oculto `site`.
- Fonte ≥ 16 px, alvos de toque ≥ 44 px, contraste AA, funciona com 360 px de largura, sem rolagem horizontal.
- `<head>` com `og:title` "Instrutores do Curso de Infantaria – EsAO", `og:description` "Registre-se e ajude a resgatar quem foi Cmt, QEMA 2 e instrutor do C Inf.", `og:image` `og.png`.

- [ ] **Step 1: `config.js` + `index.html` + `styles.css` com as 7 telas estáticas.**
- [ ] **Step 2: `app.js` — roteamento, carga de `?acao=dados`, identificação, tela `#eu`, envio.**
- [ ] **Step 3: Telas `#outros`, `#quadro`, `#confirmar` e sucesso.**
- [ ] **Step 4: Verificação manual** servindo localmente (`npx serve .` na raiz, abrir `/web/`) em viewport 375×812 e contra o Web App real:
  - Autocadastro com 4 anos (Cap, Cap, Maj, Maj) em < 2 min → 4 linhas `CONFIRMADO` na planilha.
  - Lista rápida em um ano com 5 colegas em < 90 s → 5 linhas `PENDENTE`; digitar "maj silva" sugere o existente.
  - Duplo toque em Enviar → uma única gravação.
  - Desligar a rede, enviar, religar, "Reenviar" → uma única gravação.
  - Abrir `#confirmar/<token>` respondendo "Não sou eu" → só corroboração.
  - Link `wa.me` abre o WhatsApp com o texto correto.
  - `npm test` continua PASS.
- [ ] **Step 5: Commit** — `feat: página mobile de registro`.

---

### Task 7: Publicação no GitHub Pages

**Files:**
- Create: `.github/workflows/pages.yml`
- Modify: `web/config.js` (`URL_SITE` final), `README.md`

- [ ] **Step 1: Workflow** que, em push na `main`, roda `npm test`, monta `_site/` = conteúdo de `web/` + `src/core.js`, `src/quadro.js`, `src/mensagens.js` em `_site/src/`, e publica com `actions/upload-pages-artifact` + `actions/deploy-pages`.
- [ ] **Step 2: Criar repositório no GitHub** — preferencialmente numa conta GitHub cadastrada com `cinf.instrucoes@gmail.com` (criada pelo próprio usuário), para que tudo fique sob a mesma conta institucional. Repositório público (GitHub Pages gratuito exige público; não há dados sensíveis no código — a URL do Web App não é segredo). Ativar *Pages → Source: GitHub Actions* e fazer push.
- [ ] **Step 3: (Opcional) link curto** — domínio próprio ou encurtador, ex.: `cinf.<algo>` ou `bit.ly/instrutores-cinf`.
- [ ] **Step 4: Verificar** — enviar o link para si mesmo no WhatsApp: a prévia mostra título, descrição e imagem; o link abre no navegador interno e um envio de teste aparece na planilha.
- [ ] **Step 5: Commit** — `chore: publicação no GitHub Pages`.

---

### Task 8: Carga inicial e piloto (operação, sem código)

- [ ] **Step 1: Carga inicial pelos curadores direto na planilha**, com status `CONFIRMADO` e `confirmado_por = CURADOR:<email>` quando a fonte for documental: galeria/placa de ex-Cmt do Curso, almanaques, boletins internos, fotos oficiais de turma da EsAO, relação de instrutores de anos recentes. Preencher a aba `Turmas` (ano → nome da turma AMAN). Objetivo: o quadro já abrir com "esqueleto" visível — incentiva a completar.
- [ ] **Step 2: Piloto com 5–10 ex-instrutores de décadas diferentes** (incluir ao menos um com pouca familiaridade com celular). Medir tempo de autocadastro e de lista rápida; anotar onde travaram.
- [ ] **Step 3: Corrigir atritos do piloto** (textos, ordem dos campos, tamanho de botões) e repetir `npm test`.
- [ ] **Step 4: Definir rotina de curadoria**: 10 min por dia filtrando `Passagens` por `DIVERGENTE` e por `PENDENTE` com `criado_em` > 14 dias; resolver usando contato direto ou aprovação pelo menu Curadoria.

---

### Task 9: Lançamento e campanha de "escavação" (operação, sem código)

- [ ] **Step 1: Lançamento** — mensagem `textoConvite` disparada pelos curadores em todos os grupos de turma e listas de transmissão, de preferência por um militar de referência (ex-Cmt do Curso), com a imagem `og.png`.
- [ ] **Step 2: Efeito rede** — a tela de sucesso já pede para "Avisar {fulano}" e "Compartilhar no grupo da turma": cada pessoa lembrada recebe o link de confirmação, o que traz novos informantes.
- [ ] **Step 3: Campanha semanal por década** — toda semana, publicar `textoCacaLacunas` com os anos sem Cmt (e depois sem QEMA 2) da década da vez, começando pelas mais recentes (mais gente viva e ativa no WhatsApp) e descendo até as mais antigas.
- [ ] **Step 4: Acompanhar cobertura** com `resumoCobertura` (mostrado no topo do site) e divulgar marcos ("já são 300 instrutores e 40 anos com Cmt identificado").
- [ ] **Step 5: Encerramento/consolidação** — quando a cobertura estabilizar, exportar a aba `Passagens` filtrada por `CONFIRMADO` para o produto final (galeria, quadro impresso, publicação comemorativa) — fora do escopo deste plano.
