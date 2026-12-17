# Relay para o VVBuilder

Um chat com MCP personalizado (ChatGPT, Claude ou outro cliente MCP) como agente do VVBuilder. O relay (`acp-relay`)
é uma CLI ACP que não pensa: publica o passo da esteira num hub e executa no repositório do job o que o chat pedir
pelo MCP do hub (ler, listar, buscar, escrever, trocar trecho, rodar comando e as ferramentas dos MCPs do passo, como
o do VVPost), até o chat chamar `entregar`.

O roteiro de instalação do zero, escrito para uma LLM seguir, com o prompt de uma conferência agendada, está em
[INSTALAR.md](INSTALAR.md).

- Instale este plugin e o **VVBuilder**; na aba **Instalação**, o kit aparece marcado em **CLIs de agente** e entra no
  worker no próximo **Subir** (ou **Salvar e subir de novo**).
- Não tem chave nem login: o painel conta o relay como agente pronto assim que ele está instalado.
- **Subir com túnel** (aba **Instalação** do VVBuilder) ou o VVPost aberto com `--relay` fazem tudo de uma vez:
  acham o Docker (ou o Rancher Desktop), marcam este kit e sobem o VVBuilder, criam o conector, sobem o hub (pasta
  `hub/`, construído na sua máquina com o nome `astra-hub` na rede da pilha) e abrem um túnel público. O túnel é o Dev
  Tunnels quando você entrou nele (`devtunnel user login`, endereço fixo); senão, um túnel rápido do Cloudflare
  (endereço novo a cada abertura). Use `--relay=cloudflare` ou `--relay=devtunnel` para escolher.
- O painel mostra o **Endereço do conector** com **Copiar**. No chat (no ChatGPT: Configurações › Conectores ›
  Criar), crie o conector com esse endereço em **Sem autenticação**: o token vai no caminho (`https://…/<token>/mcp`). O token fica em `relay/secrets.json` na pasta
  de dados do VVPost (só a sua conta lê), e não entra no código nem no plugin.
- Sem senha: o acesso é um **pareamento**. O chat chama `unlock` e mostra um código curto no chat (como `K7-42`); o
  VVPost mostra o mesmo código no chat do VVBuilder (no balão), na aba **Instalação** e num aviso do sistema, com
  **Aprovar** e **Recusar**. Confira que o código é o mesmo e aprove: o chat fica liberado por 30 minutos. Quem tiver
  só o endereço consegue, no máximo, fazer aparecer um pedido que você recusa. Um pedido por vez, que expira em 5 min.
- Pelo túnel só passa o MCP (porta 8081 do hub). As rotas `/relay/*` que o relay do worker usa ficam na porta interna
  8080, só na rede da pilha, e a aprovação passa pela porta 8082, publicada só em 127.0.0.1 com um token que só o VVPost
  tem. Rodando o hub à mão, sem o VVPost, `RELAY_PASSPHRASE` ainda funciona: `unlock` com a senha libera direto.
- O endereço do hub vai em **Contas e regras**, na forma "Hub do relay nesta máquina" (`RELAY_URL`); sem ele, o
  relay procura `http://astra-hub:8080`.
- `estado_da_esteira` responde sem `unlock`, só com contagens e tempos (passos esperando, o que está em andamento e
  há quanto tempo parado, minutos liberados), e diz o próximo passo: feita para uma conferência agendada no chat. Um
  passo em andamento sem ação há 15 min (`RELAY_PARADA_MIN`) conta como largado, e a conferência o retoma.
- Cada chamada a um MCP do passo tem prazo (180 s, ou `RELAY_MCP_TIMEOUT_S`, ou `tempo_s` na chamada, até
  30 min): passou, o chat recebe o erro com a saída de erro do servidor, e o relay segue atendendo as próximas ações.
- No balão do VVPost, a execução que roda no relay aparece como **VVBuilder (relay)**, sem caixa de escrever: só o log
  das ações que o chat pediu, os erros e os controles da execução.

O kit em `kits/cli-relay` é o mesmo de `kits/cli-relay` no
[vvbuilder-community](https://github.com/victorverdoodt/vvbuilder-community): mude os dois juntos.
