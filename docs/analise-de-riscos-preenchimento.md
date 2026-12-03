# Riscos de preenchimento — Memória dos Instrutores do C Inf

Análise feita em 2026-12-03. É a base da Linha de Ação (`docs/superpowers/plans/2026-12-03-linha-de-acao-registro-instrutores-cinf.md`).

**Foco:** preenchimento incorreto, alguém preencher em nome de outra pessoa, formulário difícil ou contraintuitivo, e formulário demorado. A confiança na mensagem do WhatsApp é dada como certa e fica fora desta análise.

**Premissas:** iniciativa informal de ex-instrutores; registro a partir de 1990.

---

## A. Preenchimento incorreto

| # | Risco | Mudança adotada |
|---|-------|-----------------|
| A1 | Ano lembrado errado (±1) | Ao escolher um ano, mostrar quem já está registrado nele; avisar quando faltar um ano no meio ("2008 e 2010, mas não 2009") |
| A2 | Marcar só o ano de chegada | Trocar a grade de anos por **período** ("Cheguei em / Saí em"), com "+ outro período" |
| A3 | Posto errado em algum ano | Perguntar o "posto ao chegar" e o "ano da promoção"; o ano da promoção fica com os dois postos (Cap/Maj) |
| A4 | Turma: ano de entrada × ano de aspirante | Rótulo "Ano em que foi declarado Aspirante", com o nome da turma ao lado |
| A5 | Não saber a turma do colega | Turma opcional para colegas; o colega é identificado pelo nome + ano em que serviu |
| A6 | Função mal entendida (QEMA 2, Cmt) | Uma linha de explicação por função, função "Outra (descreva)" e padrão "Instrutor" |
| A7 | Confusão sobre o que conta | Pergunta explícita: "instrutor do Curso de Infantaria (não conta outras funções na EsAO)" |
| A8 | Valor repetido sem perceber | Tela de revisão em frase antes de enviar |
| A9 | Grafia do nome do colega | Sugestões priorizando nomes do mesmo ano e dos anos vizinhos, prontas para tocar |
| A10 | Toque errado na tela pequena | Botões de pelo menos 48 px, além do período e da revisão em frase |

## B. Preencher em nome de outra pessoa

| # | Risco | Mudança adotada |
|---|-------|-----------------|
| B1 | Identificar-se como outro militar para "autoconfirmar" | WhatsApp obrigatório; selo "autodeclarado" até haver corroboração ou revisão do curador; conflito com registros existentes vira divergência e não sobrescreve |
| B2 | Quem ajuda colegas troca de identidade no celular | Opção "Estou preenchendo para outra pessoa": o registro fica a confirmar |
| B3 | Homônimo na identificação | "Já existe Maj SILVA (T 1998)… É você?"; quem responde "Não" informa o nome completo |
| B4 | Mesmo aparelho ou número com várias identidades | Alerta para o curador, sem bloquear o envio |
| B5 | Link de confirmação aberto por outra pessoa | A ação vira só corroboração; uma recusa vira "informações diferentes", não exclusão |
| B6 | "Confirmo" clicado por camaradagem | O botão só aparece para quem serviu no ano ±1, com o texto "Eu servi com ele em {ano}" |

## C. Difícil ou contraintuitivo

| # | Risco | Mudança adotada |
|---|-------|-----------------|
| C1 | Os fluxos não se conectam | Depois do autocadastro: "Quem serviu com você em {ano}?" |
| C2 | Grade de anos estranha | Substituída pelo período |
| C3 | Termos de sistema | "a confirmar", "há informações diferentes", "Eu servi com ele" |
| C4 | Encontrar o próprio nome registrado errado | Botão "Isso está errado / corrigir" em cada nome do quadro |
| C5 | Sugestões ruins no celular (datalist) | Lista de sugestões própria, em botões |
| C6 | Teclado envia ou cobre os botões | Enter só passa ao próximo campo; botão de envio fixo acima do teclado |
| C7 | Voltar do WhatsApp perde a tela | Tela de sucesso salva no aparelho e marcação "avisado ✓"; opção de uma mensagem única no grupo |
| C8 | Quadro longo demais | Abre no ano mais recente com lacuna; salto por ano, busca e filtro "só o que falta" |
| C9 | Sem retorno depois de enviar | Resumo do que foi gravado e "o que acontece agora" |
| C10 | Público mais velho | Texto de pelo menos 18 px, teste com a fonte do celular ampliada, uma pergunta por tela |

## D. Demorar demais

| # | Risco | Mudança adotada |
|---|-------|-----------------|
| D1 | Envio "tudo ou nada" | Cada linha é validada e salva separadamente |
| D2 | Quatro campos por colega | Só o nome é obrigatório; posto, função e turma vêm com padrões (cerca de 5 s por colega) |
| D3 | Começar do zero a cada ano | "Estes estavam em {ano-1}. Continuaram?", com caixas de marcar |
| D4 | Digitar nomes um a um | "Colar lista", separando por vírgula, ponto e vírgula ou linha, sem quebrar nomes compostos |
| D5 | Primeira carga lenta | A página abre na hora; leitura pública em cache no servidor |
| D6 | Abandono no meio | Rascunho salvo a cada campo e "Continuar de onde parou?" |

## Metas de verificação (piloto)

- Autocadastro de um período de 3 anos com promoção: menos de 90 s.
- 10 colegas de um ano: menos de 2 min.
- Nenhuma pergunta "o que é isso?" dos participantes, que incluem ao menos 2 pessoas com mais de 60 anos.
