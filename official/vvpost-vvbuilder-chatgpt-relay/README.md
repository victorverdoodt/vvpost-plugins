# ChatGPT (relay) para o VVBuilder

O ChatGPT como agente do VVBuilder. O relay (`chatgpt-relay`) é uma CLI ACP que não pensa: publica o passo da esteira
num hub e executa no repositório do job o que o ChatGPT pedir pelo MCP do hub (ler, listar, buscar, escrever, trocar
trecho, rodar comando e as ferramentas dos MCPs do passo, como o do VVPost), até o ChatGPT chamar `entregar`.

- Instale este plugin e o **VVBuilder**; na aba **Instalação**, o kit aparece marcado em **CLIs de agente** e entra no
  worker no próximo **Subir** (ou **Salvar e subir de novo**).
- Não tem chave nem login: o painel conta o relay como agente pronto assim que ele está instalado.
- **Subir com túnel** (aba **Instalação** do VVBuilder) ou o VVPost aberto com `--gpt-relay` fazem tudo de uma vez:
  acham o Docker (ou o Rancher Desktop), marcam este kit e sobem o VVBuilder, criam o conector, sobem o hub (pasta
  `hub/`, construído na sua máquina com o nome `astra-hub` na rede da pilha) e abrem um túnel público. O túnel é o Dev
  Tunnels quando você entrou nele (`devtunnel user login`, endereço fixo); senão, um túnel rápido do Cloudflare
  (endereço novo a cada abertura). Use `--gpt-relay=cloudflare` ou `--gpt-relay=devtunnel` para escolher.
- O painel mostra o **Endereço do conector** e a **Senha do chat**, cada um com **Copiar**. No ChatGPT, crie o conector
  com esse endereço em **Sem autenticação**: o token vai no caminho (`https://…/<token>/mcp`). A senha e o token ficam
  em `gpt-relay/secrets.json` na pasta de dados do VVPost (só a sua conta lê), e não entram no código nem no plugin.
- Pelo túnel só passa o MCP (porta 8081 do hub). As rotas `/relay/*` que o relay do worker usa ficam na porta interna
  8080, só na rede da pilha.
- O endereço do hub vai em **Contas e regras**, na forma "Hub do relay nesta máquina" (`CHATGPT_RELAY_URL`); sem ele, o
  relay procura `http://astra-hub:8080`.
- Cada chamada a um MCP do passo tem prazo (180 s, ou `CHATGPT_RELAY_MCP_TIMEOUT_S`, ou `tempo_s` na chamada, até
  30 min): passou, o ChatGPT recebe o erro com a saída de erro do servidor, e o relay segue atendendo as próximas ações.
- No balão do VVPost, a execução que roda no relay aparece como **VVBuilder (relay)**, sem caixa de escrever: só o log
  das ações que o ChatGPT pediu, os erros e os controles da execução.

O kit em `kits/cli-chatgpt-relay` é o mesmo de `kits/cli-chatgpt-relay` no
[vvbuilder-community](https://github.com/victorverdoodt/vvbuilder-community): mude os dois juntos.
