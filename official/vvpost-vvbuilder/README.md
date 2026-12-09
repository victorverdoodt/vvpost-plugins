# VVBuilder

Opera o [VVBuilder community](https://github.com/victorverdoodt/vvbuilder-community) de dentro do VVPost. O **VVBuilder**
vira um módulo da barra lateral (em Integrações) e fala com o orquestrador pelo conector `vvbuilder` do workspace, no
ambiente escolhido no topo da tela. A tela usa as cores, a fonte e os cantos do VVPost: parece parte do app.

## No Explorador

O Explorador ganha a seção **VVBuilder**, ao lado de Conectores e Fluxos, relida a cada 20 s:

- **Esperam você**: o que aguarda aprovação, resposta ou liberação, com a contagem;
- **Rodando**: o que está na fila ou rodando;
- **Últimas entregas**, **Projetos** e **Conversas**;
- **Uso e custo**, **Achados do workspace** e o conector `vvbuilder`.

Clicar num item abre o módulo já nele (a execução, o projeto ou a conversa).

| Aba | O que faz |
| --- | --- |
| Execuções | Lista com filtro por status, repositório e busca; nova execução; o detalhe com os passos e a **conversa da execução** (o canal em que Planner, Coder, Revisor e Fixer falam entre si, ao vivo, com perguntas abertas destacadas; você manda mensagem para todos ou para um papel e responde uma pergunta no meio da execução; o log do worker entra na mesma linha com "Mostrar o log"), aprovar, pedir mudança (com o comentário), recusar, responder ao Planner, cancelar e tentar de novo |
| Ao vivo | Workers e agentes, o que está rodando e o que espera alguém, atualizado a cada 5 s |
| Projetos | Lista com itens feitos e gasto contra o teto; novo projeto; retomar e cancelar |
| Repositórios e regras | Os repositórios do VVBuilder e as regras de cada um (escritas pela equipe e aprendidas pela esteira): adicionar e encerrar |
| Uso e custo | Custo, rodadas e tokens por dia, por agente, por repositório e por passo |
| Conversa | Conversas com o agente num repositório: começar, mandar mensagem, virar execução e encerrar |

Segredos, git, webhooks, histórico e relatórios ficam no próprio VVPost: o plugin não repete essas telas.

## Conector

A página precisa do conector `vvbuilder` no workspace. Dois jeitos:

- abrir no VVPost o workspace `vvpost/` do vvbuilder-community, que já traz o conector e o ambiente `local`
  (`BASE_URL` = `http://localhost:8090`);
- ou importar o contrato `vvpost/openapi/vvbuilder.json` do vvbuilder-community no seu workspace, com o id `vvbuilder`
  e a baseUrl do orquestrador.

Sem o conector, a página avisa e não faz nenhuma requisição. A página roda isolada (sem rede própria): cada chamada
passa pelo VVPost, com a baseUrl e a auth do conector, e conta no limite de requisições de uma página de plugin.

## Repositório sem GitHub

Na aba **Repositórios e regras**, **Enviar o repositório** cadastra o workspace aberto no VVPost como repositório do
VVBuilder e manda o histórico commitado da branch principal, com o Git da sua máquina (sem conexão do GitHub). Da
segunda vez em diante vai só o que mudou. Quando uma execução desse repositório é entregue, **Trazer a branch** na tela
dela cria a branch `vvbuilder/job-<id>` no workspace, sem trocar a branch atual nem mexer nos arquivos; o push e o PR
ficam no painel Git do VVPost. Para isso, o workspace do seu projeto precisa do conector `vvbuilder` (o segundo jeito
acima). As permissões do plugin mostram que a página lê o Git e cria branches `vvbuilder/*`.

## Achados

A aba **Achados** lista o que está errado no workspace aberto: os testes vermelhos ou instáveis do Histórico do VVPost,
o que o lint acusa no contrato (rota do código fora do `.obk`, rota sem cenário, backend que mudou) e na documentação.
**Virar execução** cria uma execução no repositório escolhido com o achado na issue; num teste do Histórico, o relatório
da execução que falhou vai junto como evidência, sem os segredos. As permissões do plugin mostram que a página lê os
achados do workspace.

Precisa do VVPost 0.5.6 ou mais novo (página como módulo, tema do app e seção no Explorador).
