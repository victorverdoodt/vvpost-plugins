# ChatGPT (relay) para o VVBuilder

O ChatGPT como agente do VVBuilder. O relay (`chatgpt-relay`) é uma CLI ACP que não pensa: publica o passo da esteira
num hub e executa no repositório do job o que o ChatGPT pedir pelo MCP do hub (ler, listar, buscar, escrever, trocar
trecho, rodar comando e as ferramentas dos MCPs do passo, como o do VVPost), até o ChatGPT chamar `entregar`.

- Instale este plugin e o **VVBuilder**; na aba **Instalação**, o kit aparece marcado em **CLIs de agente** e entra no
  worker no próximo **Subir** (ou **Salvar e subir de novo**).
- Não tem chave nem login: o painel conta o relay como agente pronto assim que ele está instalado.
- O endereço do hub vai em **Contas e regras**, na forma "Hub do relay nesta máquina" (`CHATGPT_RELAY_URL`); sem ele, o
  relay procura `http://astra-hub:8080`.
- Cada chamada a um MCP do passo tem prazo (180 s, ou `CHATGPT_RELAY_MCP_TIMEOUT_S`, ou `tempo_s` na chamada, até
  30 min): passou, o ChatGPT recebe o erro com a saída de erro do servidor, e o relay segue atendendo as próximas ações.
- No balão do VVPost, a execução que roda no relay aparece como **VVBuilder (relay)**, sem caixa de escrever: só o log
  das ações que o ChatGPT pediu, os erros e os controles da execução.

O kit em `kits/cli-chatgpt-relay` é o mesmo de `kits/cli-chatgpt-relay` no
[vvbuilder-community](https://github.com/victorverdoodt/vvbuilder-community): mude os dois juntos.
