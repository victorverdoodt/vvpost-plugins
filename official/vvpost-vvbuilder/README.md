# VVBuilder

## Editores de jogos

No VVPost 0.5.64-beta ou posterior, abra **MCP → Editores de jogos** e vincule o adaptador local. Com a Central aberta, o worker pode solicitar uma operação via `engine_request`. Confira o commit, a cena e a operação antes de autorizar. O recibo volta ao canal da execução. [Guia do adaptador](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/engine-integration.md)

## Ambientes e verificações

Em uma conversa de edição, use **Verificações** para testar o projeto, revisar o diff e aplicar os controles do kit de segurança. Em **Ambiente**, abra uma prévia do Dockerfile, leia os logs e reinicie ou remova os serviços. Use somente dados de teste. Uma prévia pode ser reutilizada no mesmo projeto e worker até expirar.

Em **Configuração → Instalação → Build de ambientes**, deixe **Rede durante o build** desmarcada para manter os comandos RUN sem rede. Se o Dockerfile precisar baixar pacotes, marque a opção, salve e confirme a montagem no VVPost. Essa permissão vale para todos os projetos do worker. Revogue desmarcando e aplicando novamente. A mudança entra em vigor quando o worker é recriado.

O MCP expõe `vvbuilder_verify` e `vvbuilder_environment`. Aguarde o resultado de cada operação antes de iniciar a próxima. [Exemplo de Compose e limites de execução](https://github.com/victorverdoodt/vvbuilder-community/blob/main/docs/verification.md).

## Chat e Flow Studio

Escolha o agente, o modelo e o esforço abaixo da mensagem. Em conversas locais sem esteira, **CLI · Pedir aprovação** mostra as solicitações de edição e terminal do Claude Code ou Codex na própria thread. Confira a ação antes de permitir uma vez ou recusar. **CLI · Automático** mantém a execução direta dentro das permissões da CLI. O ajuste de merge é independente. Em **Configurações → Esteira do projeto**, defina o modo e a aprovação de entregas da pasta ativa. A esteira começa desligada.

Na Central do VVPost, use **Novo pedido** para começar. Conversas livres e execuções aparecem na mesma lista. Abra uma delas para responder ao agente ou revisar o resultado. Use **Voltar à Central** para retomar seu rascunho ou escolha outra thread na barra lateral. No rodapé da mensagem, **Merge com aprovação** e **Merge automático** controlam as entregas do projeto. Para definir a esteira, peça ao agente uma proposta pelo chat e revise antes de aplicar.

No ambiente isolado, **Enviar depois** mantém o rascunho enquanto a conversa estiver aberta. **Parar resposta** interrompe o turno e permite outra orientação. Em repositórios sincronizados pelo VVPost, use **Ver alterações** para comparar e **Aplicar no projeto** para juntar a versão conferida ao Git de origem. **Descartar e encerrar** fecha a conversa sem aplicar mudanças pendentes e mantém o histórico. A entrega pela esteira continua opcional.

Com a esteira ligada nas configurações do projeto, **Abrir modelo no Flow Studio** gera um rascunho editável. Configure o conector `vvbuilder`, defina `VVB_REPO` com o nome do repositório já sincronizado no VVBuilder e `VVB_REQUEST` com o pedido no ambiente. O modelo não copia o texto, os anexos nem as alterações locais do chat.

Ao rodar o fluxo, Start cria uma conversa ou execução. Status consulta o mesmo ID a cada cinco segundos por até cinco minutos. Em uma execução, Rounds também busca as rodadas. As aprovações continuam no chat. Se a espera terminar, consulte o mesmo ID no VVBuilder. Rodar Start outra vez cria outro pedido. O grafo coordena chamadas à API e preserva as etapas internas do `esteira.yaml`.


Liga o [VVBuilder community](https://github.com/victorverdoodt/vvbuilder-community) ao VVPost. O plugin não traz telas
próprias para o que o VVPost já tem: ele entra nas partes do app pelos contratos de extensão de página
(`chat`, `docs`, `menu`, `status` e `explorer`) e fala com o orquestrador pelo conector `vvbuilder` do workspace, no
ambiente escolhido no topo da tela.

## Instalação (Docker ou Rancher Desktop)

Logo depois de instalar o plugin, a tela **Instalação** (em **Configuração**) da página do VVBuilder sobe o orquestrador, o worker e o banco
nesta máquina, sem clonar o vvbuilder-community nem editar `.env` (precisa do VVPost 0.5.9 ou mais novo). A página abre
nela sozinha quando o workspace não tem o conector `vvbuilder` ou o orquestrador não responde.

- **As CLIs de agente são plugins** (VVPost 0.5.22-beta ou mais novo, VVBuilder 0.22.0): a imagem do worker vem sem
  CLI. Instale em Extensões e Plugins a de cada CLI que você usa: **Claude Code para o VVBuilder**
  (`vvpost-vvbuilder-claude-code`), **Codex** (`-codex`), **Gemini CLI** (`-gemini`), **OpenCode** (`-opencode`) e
  **GitHub Copilot CLI** (`-copilot`). Cada uma traz o kit dela (`contributes.kits`): aparece já marcada em **Agentes**,
  na Instalação, e entra no worker na próxima subida; as formas de entrar dela ficam em Agentes e contas. Uma
  CLI de terceiro é um plugin igual, com o `kit.json` dela.
- **O relay** (`acp-relay`, kit `cli-relay`, sem chave nem login; o kit vem neste plugin, em `kits/cli-relay`, e aparece
  em **Agentes** como as outras): um chat com MCP personalizado (ChatGPT, Claude ou
  outro cliente MCP) conduz os passos da esteira pelo MCP do próprio VVPost, publicado por um túnel. O túnel e o
  pareamento ficam na tela do MCP do VVPost (**Ativar túnel**, ou o VVPost aberto com `--relay`; VVPost 0.5.42-beta ou
  mais novo), não nesta página: veja [Relay no MCP do VVPost](#relay-no-mcp-do-vvpost) e o roteiro do zero em
  [INSTALAR.md](INSTALAR.md).
- O VVPost acha o runtime pela API do Docker: Docker Desktop, Docker Engine, Rancher Desktop no modo dockerd (moby),
  Colima, OrbStack ou o `DOCKER_HOST`. Rancher Desktop no modo containerd, ou o app instalado e parado, aparece com o
  que fazer e **Verificar de novo**. Sem nenhum runtime, a aba mostra o Rancher Desktop (gratuito, inclusive para
  empresas) e o Docker Desktop para instalar.
- **Subir** baixa as imagens da versão que o plugin fixa (as três estão na aba, e nas permissões antes de instalar),
  gera as senhas uma vez, escolhe outra porta se a 8090 estiver ocupada (só em `127.0.0.1`) e mostra o progresso.
  **Parar** e **Remover** mantêm os dados. **Apagar tudo e começar do zero** (em **Mais opções**, pede um segundo clique) apaga as
  execuções, os repositórios cadastrados, os projetos, o banco e o `.env`; depois é só **Subir** e escolher as CLIs.
- Quando o **Subir** termina com os serviços no ar, o conector `vvbuilder` do workspace aberto liga sozinho nesta máquina
  (desde a 0.41.0). **Ligar** fica para um workspace aberto depois, num cartão que só aparece com o VVBuilder no ar;
  **Usar este endereço** (em **Mais opções**) liga a um VVBuilder que já roda em outro lugar.
- **Agentes** (desde a 0.42.0, um cartão só): o relay e cada CLI instalada numa linha, e embaixo de cada CLI **Usar o
  login desta máquina** (VVPost 0.5.10-beta ou mais novo), com o que já tem login na sua pasta de usuário. Marque e
  **Salvar** (ou **Salvar e subir de novo**, com o VVBuilder no ar), um botão para as duas listas: a pasta de login vai montada no sandbox e o VVBuilder usa a sua assinatura sem chave de API. A
  página nunca vê o caminho da sua pasta; sem login, a linha mostra o comando para entrar uma vez no terminal.
- **Kits do worker** (VVPost 0.5.19-beta ou mais novo; o plugin pede esse VVPost desde a 0.22.0): o ferramental de um
  tipo de trabalho que a imagem do worker não traz (o kit de PS1, o de vídeo), montado por cima dela nesta máquina, como
  plugins, em **Outras ferramentas do worker**, no cartão Agentes. **Escolher a pasta dos kits…** abre o diálogo do VVPost (uma pasta com `kits/<id>/kit.json` e `Dockerfile`,
  como a `kits/` do VVBuilder); marque os kits e **Salvar e subir de novo**. O VVPost pede a confirmação, constrói a
  imagem com os kits antes de subir (a primeira do kit de PS1 compila o emulador e demora; depois só o que mudou é
  refeito) e sobe o worker e os sandboxes com ela. Desmarcar tudo volta à imagem como veio. Pelo terminal:
  `vvpost vvbuilder containers kits --source <pasta> --use ps1,video`.

O Compose é o `setup/compose.yml`, gerado por `scripts/compose_vvpost.py` do vvbuilder-community na versão fixada.

## Chat (balão do canto)

O balão do canto, ao lado do log do agente, ganha a aba **VVBuilder**: uma conversa por execução e por conversa aberta,
com as que esperam você primeiro e a contagem no balão fechado (e um aviso do sistema quando chega uma nova). A
conversa aberta de uma execução que foi apagada (por exemplo, com **Apagar tudo e começar do zero**) diz isso, em vez
de um erro 404.

- A Central reúne as conversas livres e as execuções. O agente local pode trabalhar em pastas sem Git. Para executar no worker, sincronize os commits do repositório.
- Numa conversa em modo edição, **Rodar os gates** roda os gates do `vvbuilder.json` na pasta da conversa e **Gates e
  Revisor** roda também o Revisor sobre o que ela mudou (VVBuilder 0.23.0), sem virar execução. O resultado chega como
  uma mensagem **Verificação** no balão, que o agente lê no turno seguinte e que vai junto no **Virar execução**.
- Anexos na conversa: o clipe da caixa (ou colar com Ctrl+V) manda imagem, vídeo, log ou texto junto da mensagem, até
  10 por mensagem e 25 MB cada; o agente lê o arquivo na pasta da conversa, fora do Git (VVBuilder 0.25.1, VVPost com
  anexos no balão). **Executar** não leva anexo: use **Conversar**.
- **Conversar, aprovando cada ferramenta** abre a conversa em que o agente pede antes de mudar um arquivo ou rodar um
  comando: o pedido aparece no balão com o comando ou o trecho, e **Aprovar**, **Sempre** (as próximas da mesma
  ferramenta nesta conversa) ou **Negar** (com o motivo na caixa) respondem. Sem resposta em 30 minutos, o pedido
  expira e conta como negado. Vale com o Claude Code e com as CLIs ACP; as outras recusam a conversa nesse modo.

- As execuções que terminaram nas últimas 6 horas continuam no chat, com o resultado (entregue, falhou, gates falharam)
  no selo e na cor. A que foi entregue ou falhou depois que o VVPost abriu chega como as que esperam você: aviso do
  sistema, contagem no balão e o resultado na barra de status, até você abrir a conversa dela. Cancelar e recusar não
  avisam, porque foi você.
- Quando uma ação falha, a mensagem é a do orquestrador ou uma explicação pelo status ("a execução mudou de estado
  enquanto isso: recarregue e tente de novo"), sem método nem caminho da API.

- A execução que roda no relay (`acp-relay`) aparece como **VVBuilder (relay)**, sem caixa de
  escrever: só o log das ações que o chat ligado ao MCP do VVPost pediu (ler, rodar, as ferramentas do VVPost), os erros
  e os controles da execução. O relay instalado conta como agente pronto no preparo, sem chave nem login, enquanto o
  MCP do VVPost está no ar (o servidor, o túnel ou um `vvpost-mcp` em uso; VVPost 0.5.55-beta ou mais novo diz isso ao
  plugin). Com o MCP desligado e só o relay, o passo **Agentes prontos** falta, com o botão **Ligar o túnel**, e
  Executar e Conversar dizem o que falta em vez de abrir uma execução que ninguém pega.
- O cabeçalho da execução (no balão e na Console) mostra o repositório dela e, quando o job gravou a origem, a pasta de
  onde o pedido saiu (o caminho inteiro na dica da Console).
- Enquanto a integração não está pronta, a aba mostra o que falta no lugar das conversas: o conector `vvbuilder` no
  workspace (com "Importar o contrato"), o orquestrador respondendo, ao menos um worker online (abre o ao vivo) e um
  agente com login (abre "Agentes e login"). Cada passo com o estado em palavras; a lista some quando tudo está pronto.
- No topo da execução, as etapas da esteira (Planner, Coder, Gates, Revisor, Entrega), a atual em destaque e há quanto
  tempo ela roda. Rodando tem cor própria, diferente do entregue, no chat, no Explorador e na barra de status.
- Na execução, as mensagens do canal em que Planner, Coder, Revisor e Fixer falam entre si, ao vivo, com a pergunta
  aberta destacada. Você manda mensagem para todos ou para um papel, e responde a pergunta no meio da execução.
- Na Console, a execução entregue que não volta ao workspace diz onde os arquivos ficaram (repositório, branch e PR),
  já que o Explorador mostra só a pasta aberta. Os Eventos se atualizam sem perder a rolagem (colados no fim, se
  estavam no fim) nem o comentário que você está digitando. Eles mostram os últimos 200; **Mostrar os N anteriores**
  volta ao começo da execução, e o filtro por passo (plan, spec, code, gates...) mostra só os eventos daquele passo.
- A pergunta do Planner aparece com o texto e, quando ela traz opções ("(a) …; (b) …" ou uma por linha), um botão por
  opção, no balão e na Console: o botão responde na hora, com o comentário da caixa junto; a resposta livre continua.
- Enquanto a execução roda, o balão mostra o **agora** acima das mensagens (VVPost 0.5.15-beta ou mais novo): quem está
  trabalhando e o que faz ("Coder: editando src/app.js", "Spec: VVPost backend_contract"), há quanto tempo, e os arquivos
  que o agente já escreveu. No Explorador, a execução em **Rodando** lista os mesmos arquivos. Os dois leem só as linhas
  novas do log do passo atual a cada volta.
- Na Instalação, depois de atualizar o plugin, um aviso quando a pilha ainda roda as imagens da versão anterior
  (VVPost 0.5.12-beta ou mais novo), com o botão de subir de novo. O ao vivo se atualiza a cada 10 s e o balão a cada
  15 s, dentro do limite de requisições por minuto da página.
- Ações conforme o estado: revisar no painel Git, aprovar, pedir mudança (com o comentário), recusar, responder ao Planner, cancelar, tentar de
  novo, **Assumir no terminal** e **Trazer para o projeto**; na conversa, virar execução e encerrar. Recusar, cancelar,
  encerrar e aprovar sem ter lido o diff pedem um segundo clique.

## Na CLI e no MCP do VVPost

Com o VVPost 0.5.12-beta ou mais novo, o plugin acrescenta os comandos `vvpost vvbuilder ...` ao terminal e as mesmas
ações como ferramentas `vvbuilder_*` no MCP do VVPost, pelo conector `vvbuilder` do workspace (a credencial fica no
VVPost). `vvpost vvbuilder` lista os comandos e `vvpost vvbuilder <comando> --help` mostra os argumentos.

| Comando | O que faz | No MCP |
| --- | --- | --- |
| `status` | O que espera você, o que roda, workers e agentes com login | leitura |
| `jobs [--status esperam\|rodando\|terminadas] [--busca] [--limite]` | Lista as execuções | leitura |
| `job <id> [--eventos]` | Estado, passo, branch e PR, a pergunta do Planner e o próximo comando; `--eventos` traz o canal | leitura |
| `pedir "<pedido>" [--repo] [--titulo] [--conversar] [--objetivo] [--pronto] [--area] [--nao-tocar]` | Abre uma execução (ou uma conversa) num repositório que o VVBuilder já conhece; a da central precisa das quatro partes do brief e volta com as frentes irmãs | escrita |
| `responder <id> --texto` | Responde ao Planner | escrita |
| `mensagem <id> --texto [--para]` | Fala com os agentes de uma execução rodando | escrita |
| `pedir-mudanca <id> --comentario` | O Fixer corrige e volta para a revisão | escrita |
| `aprovar <id> [--nota]`, `recusar <id> [--nota]`, `cancelar <id>` | Decide a execução | destrutiva: o cliente do agente pede confirmação; no terminal, `--yes` ou a pergunta |
| `tentar-de-novo <id> [--nota] [--rodadas]` | Põe de volta na fila; a nota vira orientação do gerente e, nos gates, vale uma correção a mais (`--rodadas` até 10) | escrita |
| `travas [--simultaneas] [--por-hora] [--tentativas] [--disjuntor] [--padrao]` | Mostra ou grava os tetos da central no orquestrador | só a pessoa, no terminal |
| `rearmar` | Rearma o disjuntor da central do VVPost no orquestrador (frentes dela que falharam seguidas) | só a pessoa, no terminal |
| `liberar <id>` | Liberar tudo numa conversa "aprovando cada ferramenta": o agente roda tudo sem perguntar até o fim (o botão **Liberar tudo** no balão faz o mesmo) | destrutiva |
| `contas` | As contas de modelo (login de CLI ou chave), as cotas da esteira com o uso de agora, as que bateram e os limites dos planos | leitura |
| `cota <conta> --ate "60%" [--janela] [--bater pular\|parar] [--tirar]` | Põe, troca ou tira uma cota da esteira numa conta | escrita |
| `regras` | As regras de escolha de modelo, os grupos e as etapas antigas | leitura |
| `regras-aplicar --config '{"regras": [...], "grupos": {...}}'` | Troca a lista inteira de regras e/ou os grupos | escrita |
| `simular [--etapa] [--nivel] [--correcao] [--repo] [--config]` | Qual regra casa e o que seria escolhido agora, sem gravar; `--config` testa uma lista antes | leitura |

## Relay no MCP do VVPost

Consulte o [roteiro de instalação, pareamento e cron](INSTALAR.md). O túnel publica diretamente as ferramentas do VVPost e dos plugins. Use `relay_list_pending` para o chat, `vvbuilder_inbox` para mensagens das etapas e `vvbuilder_list_tasks` para tarefas. Cada agente tem sessão e projetos próprios.

## Assumir no terminal

Uma execução que parou nos gates, falhou ou espera aprovação ganha **Assumir no terminal** (no chat e em Terminadas): o
orquestrador a marca como sua e o balão abre na conversa da execução com a linha para colar no terminal, na pasta do
repositório, num bloco com **Copiar** que não some; ela também fica na mensagem fixa da conversa. Ela cria a
pasta de trabalho `../<repo>-job-<id>` (branch `vvbuilder/job-<id>`) com o que os agentes fizeram e abre a CLI do job
(Claude Code, Codex, Gemini ou OpenCode) com o seu login e o contexto do job (pedido, plano, o que os gates e o Revisor
acusaram e as últimas ações do agente). Quando terminar, `python3 assumir.py devolver` na pasta de trabalho manda o que
mudou, e o job volta nos gates. Enquanto está com você, o chat mostra só **Soltar sem mudar**. Precisa do
vvbuilder-community 0.8.0 ou mais novo.

## Revisar no painel Git

Antes de aprovar, leia o diff no painel Git do VVPost, e não um resumo em texto. A cada gates, o worker manda a prévia do
job (o que ele fez até ali); numa execução que aguarda aprovação, **Revisar no painel Git** (no chat, ou no botão direito
do item em **Esperam você**) abre o painel Git na revisão: os commits e o diff lado a lado de cada arquivo contra a
branch principal. Aprovar, pedir mudança (com o comentário) e recusar ficam ali mesmo. A prévia fica numa ref escondida
do workspace, não numa branch, e some quando a revisão fecha; depois da entrega, **Trazer para o projeto** traz a branch e a
junta na atual. A decisão vale só para a prévia que você leu: se o job andou, a revisão pede para abrir de novo.

Para pedir uma mudança num ponto exato, clique no número da linha no diff e escreva a nota: ela fica presa ao arquivo e
à linha, e as notas bastam para **Pedir mudança** sem o comentário. Cada nota chega ao Fixer com o arquivo, a linha e o
trecho que você leu; com o mecanismo `canal`, vira uma mensagem aberta para ele no canal da execução, que ele responde
(resolvida ou contestada), e a revisão seguinte confere cada uma. Em aprovar e recusar, as notas ficam no texto da
decisão. As notas pedem o VVPost com notas na revisão e o vvbuilder-community 0.12.0 ou mais novo.

## Explorador

A seção **VVBuilder**, relida a cada 30 s. Com a pilha parada ou reiniciando, ela mostra um nó só, **VVBuilder fora do ar**, que abre a aba Instalação (em vez do erro de rede em vermelho), e volta sozinha quando o orquestrador responde:

- **o repositório**: o workspace aberto já é o repositório do VVBuilder. O plugin cadastra e manda os commits da branch
  principal com o Git da sua máquina (sem GitHub), e de novo quando ela anda. Debaixo dele, a **principal** do
  VVBuilder (o que os projetos já juntaram), os projetos desse repositório e **Pedir ao VVBuilder**. Quando o VVBuilder
  juntou algo que o workspace ainda não tem, o item e o nó do repositório dizem **trazer a principal** e o envio espera até você trazê-la
  (um clique em qualquer dos dois: ela chega como `vvbuilder/principal` e o balão oferece **Juntar na branch atual**; num Git sem commit, como
  o projeto novo do VVPost, juntar faz a sua branch começar nela, com os arquivos da pasta como mudança por cima). Com a
  principal já trazida e commits seus por cima, o envio segue sozinho: o VVPost (0.5.24 ou mais novo) confere na história
  local e só manda quando ela tem o que o VVBuilder juntou. Workspace fora do Git ou num Git sem
  commits: o item é **Workspace sem Git** e abre a Visão geral, que diz o que fazer. Com remoto no GitHub, o VVBuilder local
  (sem GitHub App) continua recebendo os commits daqui e devolvendo a entrega como branch, e o push e o PR saem do painel
  Git com o seu login. Se esse repositório do GitHub já está conectado ao VVBuilder pelo GitHub App (VVBuilder em
  servidor), o plugin usa esse cadastro, sem mandar commits nem criar uma cópia: o VVBuilder clona do GitHub e entrega
  por PR, e o pull no painel Git traz a entrega;
- **um nó por Git do workspace** (VVPost 0.5.12-beta ou mais novo, com projetos): cada projeto com Git próprio
  (`git` no `vvpost.project.json`) tem o nó dele, e os que usam o Git da raiz ficam no nó da raiz. O projeto aberto no
  VVPost e os repositórios que o VVBuilder já conhece se ligam e mandam os commits sozinhos (um envio por leitura); os
  outros ficam **ainda não ligado** até o primeiro pedido nele, para o VVBuilder não receber o histórico de um projeto
  em que ninguém pediu nada. Clicar num nó abre a Visão geral com aquele projeto escolhido;
- **Esperam você**, **Rodando** e **Terminadas**, com o estado escrito à direita de cada execução (aprovar, rodando,
  entregue, falhou...), e não só na cor da bolinha. Numa execução entregue, **Trazer para o projeto** traz
  `vvbuilder/job-<id>` e, no mesmo clique, a junta na branch atual com merge de verdade (desde a 0.41.0, com o VVPost
  0.5.47-beta): também sem ancestral comum, quando a doc foi escrita na pasta e o código ficou no VVBuilder; as mudanças
  sem commit voltam depois do merge, e um conflito fica no painel Git com o aviso dos arquivos. Num VVPost mais antigo,
  o botão só traz a branch, e o **Juntar na branch atual** do balão faz o resto. O push e o PR ficam no painel Git do VVPost. A prévia de **Revisar
  no painel Git** abre no mesmo Git. Os dois vão ao repositório de onde o pedido saiu: o job grava a pasta e o remoto
  do Git aberto no VVPost na hora do pedido (`origem`), e o VVPost abre o Git dessa pasta, confere o remoto e recusa
  com uma mensagem clara se ela não existe mais ou é outro repositório, em vez de trazer para o workspace aberto agora.
  O job antigo, sem origem, vai ao Git do projeto que recebe aquele repositório (o aberto, se for dele). As frentes da
  central ainda vão sem a pasta: o campo `origem` delas marca que foi a central;
- **Projetos** e **Configuração** (a esteira, as etapas e o uso e custo).

## Documentos

Debaixo do conector `vvbuilder` no Explorador (ou em **Documentos**, num VVPost anterior ao 0.5.10-beta), **Agentes e login** mostra as CLIs dos workers: pronta, sem credencial ou no login da própria CLI, com o
comando para entrar (a sua assinatura do Claude, ChatGPT, Copilot ou Google, sem chave de API). Cada repositório do VVBuilder traz **Regras e aprendizados** (as escritas pela equipe e as que a
esteira aprendeu) e o **Índice do código**, só leitura, com o workspace aberto primeiro.

## Botão direito e barra de status

- **Pedir ao VVBuilder** no menu de arquivo, conector, endpoint, cenário e fluxo: abre o balão com o pedido sugerido
  para esse alvo, para você dizer o que quer antes de mandar; a execução abre com o título do item. (Num VVPost sem a
  caixa de pedido, abre a execução na hora, com o pedido sugerido.)
- A barra de status mostra "VVBuilder: N esperam você", o resultado que você ainda não viu ("1 falhou · 1 entregue",
  até abrir a conversa), "N rodando", "livre" ou "sem worker".

## Histórico e Catálogo

- Os cenários que o VVBuilder roda no gate do contrato de cada job entram no **Histórico** do VVPost, uma execução por
  rodada de gates, com o selo e o filtro **VVBuilder** ao lado de Agente. O inspector diz "Rodado pelo VVBuilder,
  execução #12" e abre a conversa do job no chat do balão. São lidos com o Histórico aberto, no máximo a cada minuto.
- No **Catálogo**, a aba **História** de cada endpoint mostra as execuções do Histórico que passaram por ele (as do
  VVBuilder também) e as execuções do VVBuilder que mexeram nele: as que rodaram cenários dele e as pedidas nele pelo
  botão direito, com o estado de agora e o link para o chat.

## Console

O módulo **VVBuilder** reúne **Visão geral**, **Execuções**, **Configuração** e **Análises**.
Crie projetos no Explorador do VVPost. Envie pedidos pelo chat, pelo MCP ou pelo agente.
A Visão geral mostra o preparo, o Git do projeto selecionado, as pendências e as execuções recentes.

Ao instalar ou atualizar um plugin com kits do VVBuilder na tela de plugins, use **Reiniciar agora**
quando não houver trabalho ou **Reiniciar quando terminar**. Mantenha a tela aberta durante a espera.
Você pode cancelar a espera. Se o serviço estiver desligado, os kits entram na próxima inicialização.

Com o VVPost 0.5.48-beta ou mais novo, quando um chat pede acesso ao MCP pelo túnel, a Visão geral mostra em cima **Um chat
pede acesso**, com o código que o chat também mostra e os botões **Aprovar** (o VVPost pede a confirmação com o
código), **Recusar** e **Abrir o MCP**. Com o túnel ligado e nenhum pedido, fica uma linha só dizendo isso. O túnel em
si, o endereço e o token continuam só na tela do MCP do VVPost; num VVPost mais antigo, a Visão geral fica como era e o
código aparece no balão.

Com o VVPost 0.5.51-beta ou mais novo e a plugin 0.43.0, o cartão do chat na Visão geral ganha a linha **Eventos**: sem
campainha, com campainha ligada e sem teste respondido, ou **Eventos · ok** com a hora em que o agente respondeu ao
teste da campainha do Slack. O webhook nunca chega à página. O comando `estado-da-esteira` também aceita `vigia` (com
`espera`, em segundos, e `campainha`): é a leitura que o VVPost usa para tocar a campainha quando uma etapa espera o
relay. Ela lê `GET /api/relay/vigia`, que não conta como uso do relay (VVBuilder v0.46.0 ou mais novo); com a campainha
ligada e testada, o modo `auto` conta o relay como ativo. Num VVBuilder mais antigo, a vigia só diz que não tem.

O detalhe de uma execução mostra em cima a barra das etapas (Planner, Coder, Gates, Revisor, Entrega), a mesma do
balão, com a atual em destaque e há quanto tempo ela roda, e embaixo o que fazer agora: aprovar, responder, trazer a
branch, **Tentar de novo** numa que falhou, ou a frase dizendo que nada espera você. O Pedido, os Passos (com o nome do
papel: "Coder 1", "Gates 2") e os Eventos ficam recolhidos, e continuam abertos quando a tela se atualiza. O **Ao vivo**
mostra o que espera você e o que roda, com o passo pelo nome, e os workers num cartão recolhido.

- **Projeto de destino**: a lista dos projetos do workspace, cada um com o Git dele (o da raiz, um próprio ou um do
  conector), o aberto no VVPost primeiro. A execução e o projeto do VVBuilder trabalham no Git do projeto escolhido e a
  entrega volta para ele; num projeto que usa o Git da raiz, o pedido diz a pasta do projeto. **+ Projeto novo no
  workspace** cria a pasta com o `vvpost.project.json`, com Git próprio (um projeto do zero) ou o da raiz, sem trocar o
  que está aberto (VVPost 0.5.13-beta ou mais novo). Projeto sem Git: **Iniciar o Git do projeto** (com o commit inicial
  do que já está na pasta). Um repositório do GitHub entra pela árvore Workspace do Explorador do VVPost (Escolher do
  conector) e aparece aqui. Escolher um projeto que ainda não fala com o VVBuilder e pedir liga o repositório e manda os
  commits antes (ou **Ligar e mandar os commits**). Os repositórios do VVBuilder fora do workspace continuam no pedido,
  marcados: a entrega deles não volta à pasta.
- **Git do workspace**: num VVPost sem projetos, fora do Git, mostra o caminho pelo painel Git (Inicializar repositório) ou **Começar vazio**,
  que cria no VVBuilder um repositório com o primeiro commit para você trazer. Os projetos rodam no repositório do
  workspace sem GitHub: cada item entregue é juntado na principal do VVBuilder, que você traz e junta na branch atual com
  **Trazer para o projeto** (precisa do vvbuilder-community 0.17.0 ou mais novo).
- **Ambiente dos cenários**: os gates do VVBuilder rodam os cenários no ambiente do VVPost escolhido no topo da tela
  (**Usar este ambiente**), sem outro cadastro.
- **Agentes e contas** (vvbuilder-community 0.18.3 ou mais novo): os limites dos planos por fornecedor, com quanto
  falta para cada janela voltar; as contas (uma por CLI com login e uma por chave nos workers) com as cotas da esteira
  em barras; as **cotas** (até quanto a esteira usa de cada conta: "60%" deixa o resto da janela para você, ou "30 usd",
  "tokens", "passos" por 5 h, dia, 7 dias ou mês; ao bater, a conta vai para o fim da fila ou fica de fora); e as
  **regras de escolha de modelo** em cartões (quando: etapa, nível, correção, repositório, cliente, etiqueta; usar:
  `cli:modelo` com peso, `grupo:<nome>` ou `dificuldade`; como: em ordem, folga de cota, peso, rodízio ou o mais barato;
  evitar a CLI ou a conta do Coder; nunca), com ↑ ↓ para a ordem, os grupos e **Simular**, que mostra a regra e o
  modelo escolhidos com a lista da tela antes de salvar.
- **Contas** (vvbuilder-community 0.21.0 ou mais novo): a tela Agentes e contas se divide em **Contas**, **Cotas**,
  **Regras** e **Chaves (avançado)**. Em Contas, um resumo por CLI (quantas contas prontas, quantas faltam configurar e
  quantas bateram a cota) e um cartão por conta, agrupado pela CLI: a forma de entrar, a cobrança, as janelas do plano e
  as cotas da esteira em barras, a cota nova ali mesmo, e o que falta (o comando de entrar na máquina, com Copiar, ou o
  segredo, cifrado do cofre do VVPost como `VAR@conta` num clique). **Nova conta** é um assistente: a CLI, a forma de
  entrar que ela aceita (as que o manifesto da CLI declara: assinatura, token longo, chave de API, gateway, Bedrock,
  Vertex, Foundry, BYOK, provedores do OpenCode...), o nome, a máquina e a pasta de login, os campos da forma, os
  segredos do cofre e uma cota inicial. As formas vêm dos workers: uma CLI nova trazida por kit aparece sozinha.
- **Chaves de IA** (na tela Agentes e contas; vvbuilder-community 0.19.0 e VVPost 0.5.16-beta ou mais novos): as chaves
  coladas no cofre do VVBuilder, com o escopo, os workers que têm e **Tirar**; e o formulário que cola uma chave do
  **cofre do VVPost**: a variável (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`...), o **escopo** (sem escopo, a do operador;
  uma conta, para a rota daquela conta; ou um cliente, para os jobs dele) e o segredo do ambiente escolhido. O VVPost
  pede a sua confirmação, com a impressão da chave de cada worker, e cifra o valor para cada um (X25519 e ML-KEM-768,
  o mesmo envelope do painel): nem a página nem o orquestrador veem a chave. Com um cliente, **Só com esta chave** liga o
  `so_chave_propria` dele (os passos do cliente não usam a chave do operador).
- **Conversas em paralelo** (na tela Etapas e avisos; vvbuilder-community 0.26.0 ou mais novo): quantos turnos de conversa com o
  agente respondem ao mesmo tempo, somando as máquinas (de 1 a 20, padrão 3). Vale no próximo turno, sem reiniciar o
  worker; as vagas extras de cada máquina ainda esperam folga de CPU e memória.
- **Aviso quando a execução espera você** (na tela Etapas e avisos; vvbuilder-community 0.20.0 ou mais novo): um webhook seu é
  chamado na pergunta do Planner, na revisão, no ok de produção e no job parado que precisa de você, com o link para a
  execução. Os modelos Discord ou Slack, ntfy (aviso no celular), Telegram e Outro preenchem a url e o corpo; o corpo usa
  `{{titulo}}`, `{{texto}}`, `{{link}}`, `{{job}}` e `{{tipo}}`. A url e os cabeçalhos ficam cifrados no orquestrador (a
  página só vê o servidor e os nomes dos cabeçalhos; vazios mantêm os gravados); o **endereço do painel** é o que o
  celular alcança. **Mandar um teste**, **Apagar** (com confirmação) e os últimos disparos, com o erro de entrega.
- **Esteira**: o `esteira.yaml` do orquestrador num editor, com **Simular** (mostra o que mudaria sem aplicar),
  **Aplicar** e **Descartar**.

- **Uso e custo**, a mesma aba do painel do VVBuilder: no alto, o V por job, o acerto, o US$ e as horas por job da
  janela, cada um com a variação contra a janela anterior (verde quando melhorou); o **desempenho** da esteira (taxa de
  acerto, sem intervenção, gates de primeira e tempo até o PR, e as tabelas por agente, de reprovações por gate, de tempo
  e de tokens por passo); o **custo** (por dia, em dinheiro e em tokens, e por agente, repositório e passo, com o
  endereço do Langfuse quando ligado); e a **prova**: as rodadas do benchmark dos agentes com a comparação contra a
  rodada anterior, cada caso da rodada escolhida (o resultado abre a execução), **Nova rodada** e **Cancelar a rodada**
  (com segundo clique), e o **sintético do núcleo**, que só roda quando você pede. Os limites dos planos ficam em Contas
  e regras.

Continuam Execuções, Ao vivo, Projetos, Etapas e **Achados** (os testes
vermelhos do Histórico, o lint do contrato e da documentação virando execução, com o relatório como evidência e sem os
segredos).

## Conector

A página precisa do conector `vvbuilder` no workspace:

- abrir no VVPost o workspace `vvpost/` do vvbuilder-community, que já traz o conector e o ambiente `local`
  (`BASE_URL` = `http://localhost:8090`);
- ou importar o contrato `vvpost/openapi/vvbuilder.json` do vvbuilder-community no seu workspace, com o id `vvbuilder`
  e a baseUrl do orquestrador.

Sem o conector, nada faz requisição. Cada chamada passa pelo VVPost, com a baseUrl e a auth do conector. O VVPost aceita
até 120 requisições por minuto de cada plugin, somando a Console, o balão, o Explorador e a barra de status. Por isso as
superfícies dividem as mesmas leituras: a mesma URL lida há menos de 5 s não volta ao orquestrador, o detalhe de uma
entrega terminada fica guardado por 5 min e o cadastro do repositório por 10 min. Qualquer ação (aprovar, pedir, cancelar)
esquece o que estava guardado, para a tela seguinte já mostrar o estado novo. As permissões
do plugin mostram o que ele usa: Git (ler e criar branches `vvbuilder/*`), achados, chat, documentos, menu, status e Histórico.

Precisa do VVPost 0.5.42-beta ou mais novo (desde a 0.38.0: as ferramentas do relay no MCP e a origem do job em Trazer para o projeto e Revisar no painel Git; o gate do relay e o `start_project` são do VVPost 0.5.44-beta) e do VVBuilder community com a fila do relay e a origem do job (desde a 0.39.0: o token da etapa, o papel, `GET /api/relay/etapa` e `relay_modo`; as ferramentas de plugin no relay, da 0.40.0, precisam do VVBuilder v0.44.0; a 0.42.0 sobe as imagens para a v0.45.0; a 0.43.0, para a v0.46.0, que traz `GET /api/relay/vigia` para a campainha do VVPost 0.5.51-beta ou mais novo; a 0.44.0 torna a esteira opcional no `iniciar-projeto`, e o VVPost 0.5.53-beta ou mais novo manda o modo da esteira em cada pedido do relay).

## Plugins por etapa

Abra **VVBuilder → Configuração → Esteira** e escolha o repositório. Em um fluxo com o conector VVBuilder, **Plugins por etapa** abre esse mesmo editor. As regras são compartilhadas pelas execuções do repositório. A seleção de uma etapa não a adiciona ao fluxo.

O catálogo mostra plugins anunciados por workers online. Marcar uma ferramenta altera a lista de permissões MCP da etapa. Bloqueios gerais prevalecem e a especificação herda as permissões de código enquanto não tiver regra própria.

Em Código e Correção, **Exigir** adiciona uma operação após o agente. Escreva um argumento por linha. O worker isolado executa as operações em ordem e verifica o arquivo opcional. Falta da ferramenta, saída diferente de zero ou arquivo ausente ou vazio impedem a conclusão. A validação confere a configuração sem executar as ferramentas.

**Pedir minha aprovação** pausa antes da etapa. Volte à Esteira do repositório para aprovar ou recusar. O agente de relay segue o pareamento do projeto.
