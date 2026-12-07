# Dois links: preenchedor e gestor

Complementa a Linha de Ação (Tasks 7 a 9, já entregues) e o design visual "Ficha tática". Decide **quem vê o quê**.

## Intenção

- **Preenchedor** (link divulgado no WhatsApp): só registra os próprios anos e lembra colegas. Não vê o conjunto, nem quantos já preencheram, nem quem, nem em que ano.
- **Gestor** (link com chave secreta, que não é divulgado): vê o painel completo.

## Regra de segurança

A separação é **no servidor**. Esconder botões não basta: hoje `?acao=dados` entrega tudo a quem pedir.

- `?acao=dados` exige `chave` igual à `CHAVE_GESTOR` guardada em Script Properties (nunca no repositório, que é público). Sem chave ou chave errada: `{ok:false, erro:'Acesso restrito'}` e nada mais. Comparação em tempo constante não é necessária, mas a mensagem deve ser a mesma nos dois casos.
- `?acao=basico` (público) devolve só `{ok:true, turmas:[{ano,nome}], anoAtual}`.
- `?acao=confirmacao&token=` continua como está: o token é pessoal e só devolve as passagens do próprio militar.
- A chave pode ser trocada (`gerarChaveGestor`, função do menu Curadoria): o link antigo morre.
- O POST continua aberto (é como o preenchedor grava), mas **nenhuma resposta do POST pode revelar dados de terceiros**: avisos e erros falam só do que o próprio informante enviou.

## Preenchedor (o que muda)

- Início: sem contadores e sem fetch de dados; botões "Registrar meus anos" e "Lembrar de colegas".
- Identificação: sem o aviso "Já existe X, instrutor …. É você?" (revelava quem existe). O servidor decide: mesmo nome e turma = mesmo militar.
- Colegas: formulário simples (ano + linhas de nome/posto/função/turma opcional); sem sugestões de nomes, sem "continuaram em {ano}?", sem resumo do ano, posto padrão fixo (Cap).
- Reenvio de um envio já recebido (mesmo idEnvio): o servidor devolve `informanteChave` do informante (achado pelo WhatsApp normalizado) em vez de `null`, para o app não precisar ler o quadro.
- Sem "Eu servi com ele", sem "corrigir/contestar", sem quadro. A confirmação por duas pessoas continua, invisível: dois informantes diferentes registrando o mesmo colega e ano com os mesmos valores já confirmam pelo servidor (regras.js, regra 4).
- Mantidos: autocadastro, link pessoal de confirmação (`#confirmar/<token>`), tela de sucesso com "Avisar".

## Gestor

- Rota `#gestor/<chave>`; busca `?acao=dados&chave=<chave>`; se recusado, mostra "Acesso restrito" sem nenhum dado.
- Painel somente leitura (KPIs, cobertura por década, régua de anos, lista "Para decidir"). Ações de curadoria continuam no menu da planilha.
- O quadro completo (`#quadro`) só abre a partir do painel do gestor, com a chave.

## Não-objetivos

Login individual, vários níveis de gestor, edição pelo painel.

## Riscos aceitos

- Quem receber o link do gestor vê tudo (mitigação: trocar a chave).
- Sem sugestões, mais duplicatas; o gestor junta pelo menu da planilha.
- O botão "Avisar" só aparece para colegas novos, o que deixa deduzir que um colega já existia. Aceito.

## Abordagens consideradas

1. **Chave secreta no link do gestor (escolhida):** simples, sem login, revogável.
2. Login Google do gestor: mais forte, mas o Web App roda como o dono e exigiria reimplantação com outro modelo de acesso; complexo demais para o ganho.
3. Só esconder no front: rejeitada, não protege nada.

## Emendas da implementação

- **Reenvio:** a chave só volta se o envio original (gravado no `Log` com o mesmo `idEnvio`) veio do mesmo WhatsApp
  normalizado, e só para um informante `PROPRIO` sem chave com exatamente uma chave registrada para esse WhatsApp.
  Sem isso, qualquer pessoa poderia reusar um `idEnvio` próprio com o WhatsApp de outra e descobrir a chave dela.
- **Respostas do POST:** para um colega (não o próprio), a coerência de postos é conferida só entre os itens enviados;
  o confronto com os anos já confirmados vira o alerta `PROGRESSAO_INCOERENTE` na planilha. No `REGISTRAR`, o aviso
  "só pode corroborar quem…" deixa de existir (revelava que um terceiro já tinha registrado o mesmo colega).
- **Rotas:** `#quadro/<ano>` antigo e `#quadro`/`#gestor` sem chave voltam ao início; chave recusada mostra só
  "Acesso restrito".
