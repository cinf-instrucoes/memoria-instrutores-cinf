# Simplificar o preenchimento e o painel do gestor

Pedido do usuário em 08/12/2026, depois de usar o site: "tudo que puder estar exposto e for mais simples possível é melhor".

## Intenção

Quem preenche são ex-instrutores, muitos com mais de 60 anos, pelo celular. Cada toque a mais e cada opção escondida
viram desistência ou dado errado. O gestor quer ver os dados como estão, sem resumos.

## O que muda

1. **Registrar outra pessoa.**
   - Do colega, pede só o nome. A turma é opcional e o WhatsApp do colega nunca é pedido.
   - A tela de quem preenche passa a se chamar "Agora os seus dados (de quem está preenchendo)", com o campo "Seu WhatsApp".
   - A turma de quem preenche fica opcional nesse caminho. No "Para mim" continua obrigatória, porque identifica o militar.
   - O WhatsApp de quem preenche continua obrigatório, porque é o que separa dois informantes na confirmação por colegas.
2. **Lembrar colegas.**
   - Não exige mais registrar os próprios anos antes. Pede só o seu nome e o seu WhatsApp, uma vez por visita, e volta para a lista.
   - Cada colega ocupa uma linha só: nome, posto (Cap · Maj · TC · Cel) e função (Instrutor · QEMA 2 · Cmt do Curso · Outra), com as escolhas à vista e ✕ para remover.
   - A turma fica num campo opcional pequeno na própria linha. Enter abre a próxima linha.
   - "Colar lista" continua, como atalho.
3. **Função à vista (QEMA 2 e Cmt).**
   - No autocadastro, a tela "Qual foi sua função?" mostra os quatro botões já na entrada, com a descrição de cada um, valendo para o período todo.
   - Abaixo, o link "Foi diferente em algum ano?" abre a escolha ano a ano, como hoje.
4. **Painel do gestor com dados brutos.**
   - A tela vira uma tabela com todos os registros: ano, posto, nome, turma, função e situação (inclusive o selo "autodeclarado").
   - Há filtros por ano, nome e situação, e o botão "Baixar (CSV)" com as mesmas colunas.
   - No topo ficam contagens simples, sem frações: registros, militares, a confirmar e com informações diferentes.
   - Saem as barras por década, a régua de anos e a lista "Para decidir", limitada a 10.
   - O quadro por ano continua acessível por um link.
5. **WhatsApp errado.**
   - O site passa a aceitar só celular brasileiro: 11 dígitos (com ou sem +55), DDD existente e número começando com 9.
   - Recusa também números com todos os dígitos iguais.
   - Vale no site e no servidor, porque `core.js` é compartilhado. Isso exige reimplantar o Apps Script.

## Não-objetivos

- **Verificar que o número é mesmo da pessoa**, por código no WhatsApp ou SMS. Exigiria um serviço pago, e o projeto é de custo zero.
- **Mudar as regras de confirmação e divergência.**
- **Mostrar WhatsApp ou informante no painel.** Isso continua só na planilha.

## Riscos aceitos

- Um número bem formado, mas de outra pessoa, ainda passa.
- Quem lembra colegas sem registrar os próprios anos não ajuda a corroborar ninguém. A corroboração exige ter servido em ano ± 1, e essa regra fica como está.

## Consequência

Os vídeos-tutoriais mostram as telas antigas de colegas, função e painel. Depois desta mudança, é preciso refazer as capturas e remontar os dois vídeos. A narração muda pouco.

## Abordagens consideradas

- **Escolhida: ajustar as telas existentes e manter as regras do servidor.** A única exceção é a validação do WhatsApp. É o menor risco para os 167 testes e para o backend em produção.
- **Formulário único, tudo numa página:** mais simples à primeira vista, mas longo demais no celular. Também perde o rascunho por etapa.
- **Tirar o WhatsApp de quem preenche:** foi rejeitada, porque deixaria a mesma pessoa confirmar um colega duas vezes.
