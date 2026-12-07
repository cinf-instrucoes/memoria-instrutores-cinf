# Memória dos Instrutores do C Inf

Iniciativa informal de ex-instrutores do Curso de Infantaria: registro colaborativo, **não oficial**, de quem foi
instrutor do Curso de 1990 em diante. Não usa brasão nem nome de órgão oficial.

- `src/`: regras puras (Node, navegador e Apps Script). Testes: `npm test`.
- `apps-script/`: backend (Web App do Google Apps Script) sobre a planilha "Memória Instrutores C Inf".
  `Code.gs` é escrito à mão; os demais `.gs` são gerados por `npm run build:gas` a partir de `src/`.
- Conta dona de tudo (planilha, script, backups): `cinf.instrucoes@gmail.com`.
  **Nenhuma senha entra em arquivo, script, commit ou mensagem.** Os logins são feitos pela própria pessoa, no navegador.

## Implantação

Pré-requisitos: Node ≥ 18 e acesso à conta `cinf.instrucoes@gmail.com`.

1. **Planilha.** Logado na conta, crie no Drive a planilha "Memória Instrutores C Inf". As abas e os cabeçalhos
   (linha 1) são exatamente estes; o script acha as colunas pelo nome, então a ordem pode mudar e colunas extras
   dos curadores são preservadas:
   - `Militares`: `chave | nome_guerra | turma | nome_completo | token | criado_em | criado_por`
   - `Passagens`: `id | chave | ano | postos | funcoes | funcao_outra | status | informado_por | corroborado_por | confirmado_por | nota | criado_em | atualizado_em`
   - `Informantes`: `whatsapp | chave | nome_guerra | turma | modo | primeira_vez | ultima_vez`
   - `Alertas`: `em | tipo | detalhe | resolvido`
   - `Log`: `em | id_envio | tipo | resultado | json`
   - `Turmas`: `ano | nome`

   Depois do passo 3 há o atalho **Curadoria → Preparar planilha**, que cria as abas que faltarem, congela a linha 1
   e formata as colunas como texto simples (evita que o WhatsApp vire número). Proteja a linha 1 de todas as abas
   e as abas `Log`, `Informantes` e `Alertas` inteiras (só curadores). Compartilhe a edição com os curadores.
2. **clasp.** Ative a API do Apps Script em <https://script.google.com/home/usersettings> e rode
   `npx @google/clasp login` (o login acontece no navegador). Confira com
   `npx @google/clasp show-authorized-user` que a conta é `cinf.instrucoes@gmail.com`.
3. **Projeto.** `npx @google/clasp create --type sheets --parentId <ID da planilha> --rootDir apps-script`
   (cria o `.clasp.json`, que não é versionado) e depois `npm run deploy:gas` (gera os `.gs` e faz `clasp push`).
   Para atualizar o código no futuro, basta `npm run deploy:gas` e uma nova versão da implantação.
4. **Web App.** No editor do Apps Script: *Implantar → Nova implantação → App da Web*, executar como **Eu**,
   acesso **Qualquer pessoa**. Guarde a URL `/exec` (vai em `web/config.js`).
5. **Backup.** **Logado como `cinf.instrucoes@gmail.com`** (o dono da planilha; para outra conta o menu recusa),
   use na planilha **Curadoria → Instalar backup diário** (ou crie à mão um gatilho diário de `criarBackupDiario`).
   As cópias, com nome iniciado por "Backup Memória C Inf — ", ficam na pasta "Backups Memória C Inf"; ficam as 30
   mais recentes e as mais antigas vão para a lixeira do Drive. Outros arquivos da pasta nunca são tocados.
6. **Verificar.** `curl -sL "$URL?acao=basico"` deve trazer `"ok":true`; `curl -sL "$URL?acao=dados"` (sem chave)
   deve trazer `{"ok":false,"erro":"Acesso restrito"}`. Um POST de teste
   (`Content-Type: text/plain;charset=utf-8`) com um autocadastro deve devolver `informanteChave`; repetir o mesmo
   `idEnvio` não cria linhas novas. Apague as linhas de teste depois.

Contrato HTTP:
- `GET ?acao=basico` (público) → `{ok, turmas:[{ano, nome}], anoAtual}` e nada mais.
- `GET ?acao=dados&chave=K` (só o gestor) → `{ok, publico, turmas, anoAtual}` (cache de 5 min, limpo a cada
  gravação). Sem `chave`, com chave errada ou sem `CHAVE_GESTOR` configurada: `{ok:false, erro:'Acesso restrito'}`,
  sempre igual.
- `GET ?acao=confirmacao&token=T` → `{ok, militar:{chave, nomeGuerra, turma}, passagens}` ou
  `{ok:false, erro:'Link de confirmação inválido'}`.
- `POST` (corpo JSON da submissão, até 100 KB, até 50 itens, textos até 200 caracteres — 500 para `nomeCompleto`
  e `texto`) → `{ok, erros, avisos, itens, informanteChave, avisar}`. Nada além disso sai:
  WhatsApp, tokens de terceiros, notas e alertas ficam só na planilha. Toda submissão, aceita ou recusada, vai para
  a aba `Log`; um envio recusado pode ser reenviado com o mesmo `idEnvio`. O reenvio de um envio já aceito não
  grava nada; num autocadastro, devolve `informanteChave` de quem o mandou (se o WhatsApp for o do envio original).
  Avisos e erros falam só do que o próprio informante enviou: incoerências com dados de outras pessoas viram alerta
  na aba `Alertas` (por exemplo `PROGRESSAO_INCOERENTE`).

## Dois links

O site tem dois públicos, separados **no servidor**:

- **Quem preenche** (o link divulgado no WhatsApp, `https://cinf-instrucoes.github.io/memoria-instrutores-cinf/`):
  registra os próprios anos, lembra colegas e confirma o próprio registro pelo link pessoal (`#confirmar/<token>`).
  Não vê o registro: nem quem já preencheu, nem quantos, nem em que anos. O formulário só recebe a lista de turmas
  e o ano atual (`?acao=basico`). Quando lembra um colega novo, recebe o botão "Avisar" com o link pessoal dele.
- **Gestor** (link com chave secreta, que **não** se divulga): `…/#gestor/<chave>` abre o painel (números, cobertura
  por década, régua de anos, "Para decidir") e, a partir dele, o quadro completo (`#quadro/<chave>`), ambos somente
  leitura. Sem a chave certa, as duas telas mostram só "Acesso restrito".

Como o gestor recebe o link: na planilha, **Curadoria → Mostrar link do gestor**. Na primeira vez a chave é criada e
guardada nas Propriedades do script (`CHAVE_GESTOR`); ela nunca fica no repositório. Mande o link só a quem deve
vê-lo, de pessoa para pessoa.

Para cancelar o link (vazou, ou alguém deixou a curadoria): **Curadoria → Trocar chave do gestor**. O link antigo
deixa de funcionar na hora e o menu mostra o novo. Quem tem o link vê tudo o que o painel mostra (nunca WhatsApp,
tokens ou notas, que só existem na planilha).

## Curadoria

Os curadores (2–3, ao menos um da reserva) trabalham direto na planilha, pelo menu **Curadoria**:

- **Aprovar linhas selecionadas** (aba `Passagens`): status `CONFIRMADO` e `confirmado_por = CURADOR:<seu e-mail>`.
- **Rejeitar linhas selecionadas** (aba `Passagens`): status `REJEITADO`; some do site, mas a linha fica.
- **Mesclar 2 militares selecionados** (aba `Militares`): selecione as duas linhas; a **primeira** selecionada é
  mantida e recebe as passagens da segunda. Anos repetidos com os mesmos dados viram uma só passagem (a outra fica
  `REJEITADO`, "Duplicata mesclada"); com dados diferentes, as duas ficam `DIVERGENTE`. As referências ao militar
  removido em `informado_por`, `corroborado_por` e `Informantes.chave` passam para o mantido. A linha do militar
  removido continua na aba, sem passagens.
- **Marcar alerta como resolvido** (aba `Alertas`): preenche `resolvido` com seu e-mail e a data.

Rotina sugerida (semanal): ver a aba `Alertas` (WhatsApp ou aparelho com várias identidades, possível duplicata,
autoconfirmação suspeita, chave usada por outro WhatsApp), depois filtrar `Passagens` por `DIVERGENTE` e
`PENDENTE` antigas. Em caso de dúvida, falar com o próprio militar pelo WhatsApp registrado em `Informantes`.
Nunca copie WhatsApp, token ou nota para fora da planilha. O site guarda os dados em cache por até 5 minutos:
edições manuais na planilha podem levar até 5 minutos para aparecer (as ações do menu e os envios limpam o cache na
hora). Se o menu avisar que a planilha está ocupada, espere alguns segundos e repita. Edições manuais são possíveis, mas mantenha `postos` e
`funcoes` separados por `/` e `corroborado_por` por `;`.

## Passagem de curadoria

Quando um curador sai ou entra:

1. O curador que entra recebe acesso de edição à planilha **com o e-mail pessoal dele**; quem sai tem o acesso
   removido (Compartilhar). Ajuste também quem pode editar as abas protegidas.
2. A conta `cinf.instrucoes@gmail.com` continua dona de tudo. A senha e a verificação em duas etapas dessa conta
   são repassadas **pessoalmente** ou por um gerenciador de senhas, nunca por arquivo, e-mail ou WhatsApp; troque a
   senha depois da passagem.
3. Confira o telefone e o e-mail de recuperação da conta e o gatilho diário de backup (Apps Script → Acionadores).
4. Apresente o novo curador no grupo de WhatsApp dos ex-instrutores.
5. Se quem saiu tinha o link do gestor, use **Curadoria → Trocar chave do gestor** e mande o novo link a quem fica.

## Rotina anual

No começo de cada ano (janeiro):

1. Cadastrar na aba `Turmas` a turma de aspirantes do ano anterior (`ano | nome`).
2. O ano corrente passa a valer sozinho (o site usa o ano de São Paulo); conferir que `?acao=basico` mostra o novo
   `anoAtual`.
3. Revisar `DIVERGENTE` e `PENDENTE` antigas e os alertas não resolvidos.
4. Conferir a pasta "Backups Memória C Inf" (cópias recentes existem) e restaurar uma cópia de teste, se quiser.
5. Divulgar de novo o link no WhatsApp, com o resumo de cobertura, para quem ainda não se registrou.
