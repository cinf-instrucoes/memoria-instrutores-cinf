# Frontend — direção visual "Ficha tática"

Complementa a Linha de Ação (`docs/superpowers/plans/2026-12-03-linha-de-acao-registro-instrutores-cinf.md`), Tasks 7 a 9.
**O que** cada tela faz continua definido lá: fluxos, textos exatos e Global Constraints. Este documento define **como ela se parece** e como o front é organizado.

## Intenção

Ex-instrutores, muitos com mais de 60 anos, abrem o link no celular a partir do WhatsApp, às vezes no sol.
A página deve:
- parecer **militar e tecnológica** ao mesmo tempo: uma ficha de registro, uma ordem de operações;
- ser **simples e prática**: uma decisão por tela, botões grandes e leitura fácil;
- deixar claro, pelo visual, que é uma iniciativa informal, e não um sistema oficial.

## Objetivos, não-objetivos e antiobjetivos

- **Objetivos:**
  - identidade própria e sóbria;
  - legibilidade alta (contraste ≥ 4.5:1 em todo texto);
  - página leve, que abre na hora;
  - funcionar com a fonte do celular ampliada.
- **Não-objetivos:** modo escuro; animações elaboradas; ilustrações; ícones de biblioteca.
- **Antiobjetivos** (falha mesmo funcionando):
  - brasão, distintivo ou qualquer coisa que pareça oficial da Força;
  - camuflagem;
  - o visual "hacker", com fundo preto e verde-fósforo;
  - texto pequeno ou cinza-claro;
  - fontes ou scripts externos.

## Abordagens consideradas

| | Direção | Troca |
|---|---|---|
| A | Verde-oliva sóbrio | Muito legível, pouco tecnológico |
| B | Painel tático escuro (verde-fósforo, terminal) | Bem tecnológico, mas lê mal no sol e cansa a vista dos mais velhos |
| **C** | **Ficha tática** — escolhida pelo usuário | Une o ar militar e tecnológico de B à legibilidade de A |

A forma de construir não muda: HTML/CSS/JS puro, sem build, como no plano.

## Sistema visual (decidido)

### Cores (variáveis CSS em `web/styles.css`)

| Token | Valor | Uso | Contraste |
|---|---|---|---|
| `--areia` | `#F2EEE3` | fundo da página | — |
| `--papel` | `#FBF9F3` | cartões e campos | — |
| `--tinta` | `#1F2A1C` | texto principal | 12.9 sobre areia |
| `--tinta-2` | `#5A6150` | texto secundário e legendas | 5.6 sobre areia |
| `--oliva` | `#3F4B2B` | barra superior, botão principal, foco | texto papel: 8.9 |
| `--ouro` | `#A8873A` | **somente** filetes, cantos e marcadores (nunca texto) | 2.9, decorativo |
| `--ouro-texto` | `#7A5F22` | rótulos de destaque Cmt e QEMA 2 | 5.7 sobre papel |
| `--ok` | `#2F6B3A` | "confirmado" | 6.1 sobre papel |
| `--pend` / `--pend-fundo` | `#7A4E00` / `#FFF1CC` | "a confirmar" | 6.4 |
| `--div` / `--div-fundo` | `#9B2C1F` / `#FBE9E5` | "há informações diferentes" e erros | 6.4 |

### Tipografia

Usa só as fontes do sistema.
- **Texto:** `-apple-system, "Segoe UI", Roboto, sans-serif`, corpo em 18 px, `line-height` 1.5.
- **Registro:** `ui-monospace, "SF Mono", "Roboto Mono", Menlo, monospace`. Vale para anos, postos, contadores, a etapa ("ETAPA 2/6") e a turma.
- **Títulos e rótulos de seção:** MAIÚSCULAS com `letter-spacing: .08em`, peso 700, como numa ordem de operações. A frase de revisão e os textos longos **não** ficam em maiúsculas.
- **Tamanhos:** em `rem`, para respeitar a fonte ampliada do celular. Títulos de 1.25 a 1.5 rem.

### Formas e elementos de marca

- **Cartão "ficha":** fundo papel, borda 1 px em `--tinta-2` a 30 %, e **cantos em colchete** dourados (⌜ ⌝ ⌞ ⌟, desenhados com pseudo-elementos CSS). É o elemento que identifica a página.
- **Grade:** linhas de grade muito discretas (de 2 a 3 % de opacidade) no fundo areia, como papel milimetrado. Ficam só no fundo, nunca atrás de texto de cartão.
- **Barra superior oliva:** `MEMÓRIA DOS INSTRUTORES · C INF`, à esquerda; à direita, a etapa em monoespaçada.
- **Marcador `▸`** em ouro antes dos rótulos de seção.
- **Raio dos cantos:** 4 px. É reto e técnico, não arredondado como num app.

### Componentes

- **Botão principal:** fundo oliva, texto papel em MAIÚSCULAS, altura mínima de 56 px e largura total. Fica numa **barra fixa no rodapé**, acima do teclado.
- **Botão secundário / Voltar:** contorno oliva, 48 px. "Voltar" fica sempre visível, no canto superior esquerdo da área de conteúdo.
- **Escolhas** (posto, função, Sim/Não): botões grandes empilhados, com no mínimo 48 px. O selecionado fica com fundo oliva, um ✓ e borda dourada.
- **Campos:** fundo papel, borda de 2 px, rótulo sempre visível acima (nunca só placeholder). O foco tem contorno oliva de 3 px.
- **Selos de status:** pílula retangular em monoespaçada minúscula, com cor e fundo da tabela. "autodeclarado" tem contorno tracejado em `--tinta-2`. Os rótulos são sempre os amigáveis da Global Constraints.
- **Sugestões de nome:** até 5 botões logo abaixo do campo, com o rótulo e os anos em monoespaçada (`Maj SOUZA (T 1998) · 2009–2010`).
- **Mensagens de erro:** fundo `--div-fundo`, uma linha, junto do campo ou da linha com problema.

### Quadro por ano (a "ficha" do ano)

```
┌⌜──────────────────────────────⌝┐
  ANO 2009                ▸ ‹  › 
  CMT DO CURSO   TC COSTA (T 1985)  ✓
  QEMA 2         Maj LIMA            a confirmar
  ── INSTRUTORES (6) ───────────────
  Cap SILVA (T 1998)   ✓ autodeclarado
  ...
  ⚠ LACUNA: CMT NÃO REGISTRADO  [ VOCÊ SABE? › ]
└⌞──────────────────────────────⌟┘
```

- O ano aparece em monoespaçada grande.
- Cmt e QEMA 2 ficam em linhas próprias, com rótulo em `--ouro-texto` e um filete dourado à esquerda.
- Cada lacuna aparece como faixa tracejada com o botão "Você sabe? ›".

### Tela inicial

```
┌ MEMÓRIA DOS INSTRUTORES · C INF ┐
  ▸ 37 MILITARES · 12/36 ANOS C/ CMT
 [ REGISTRAR MEUS ANOS          › ]
 [ LEMBRAR DE COLEGAS           › ]
 [ VER O QUADRO POR ANO         › ]
 Iniciativa de ex-instrutores · registro colaborativo, não oficial
```

### Movimento

Só transições curtas (150 ms) de cor e opacidade. Tudo é desligado com `prefers-reduced-motion`. Não há carrossel nem animação de entrada.

## Organização do front (decidido)

- A estrutura de arquivos e as interfaces `CINF.*` continuam iguais às da Linha de Ação.
- `styles.css` concentra os tokens e os componentes. As telas só usam classes e não têm estilo próprio inline.
- Um pequeno conjunto de helpers em `app.js` monta os componentes (`ui.botao`, `ui.escolhas`, `ui.campo`, `ui.ficha`, `ui.selo`, `ui.barraAcao`, `ui.etapa`). Assim o visual fica consistente e as telas ficam curtas.
- **WEBAPP_URL** em `config.js`: `https://script.google.com/macros/s/AKfycbw--2ivQKyozWwIvCGjJAyYCl4DQejyzKgZQDs4erR_iTH1wtsTr1pcy8cOfQvU_rwy/exec`.

## Deixado para quem implementa

- A medida exata de espaçamentos, sombras (no máximo uma, sutil) e o desenho fino dos cantos em colchete, dentro do que está acima.
- O texto do `<meta description>` e o `og.png` (Task 10), sem brasão.

## Verificação visual (soma-se às verificações das Tasks 7–9)

- Em 360 px e em 375×812: sem rolagem horizontal; com a fonte do sistema em 200 %, nada cortado.
- Todo texto com contraste ≥ 4.5:1. O dourado nunca é usado para texto.
- O Lighthouse de acessibilidade fica em pelo menos 95.
