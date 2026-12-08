# VVBuilder

Opera o [VVBuilder community](https://github.com/victorverdoodt/vvbuilder-community) de dentro do VVPost. A página
**VVBuilder** aparece em **Páginas de plugins** e fala com o orquestrador pelo conector `vvbuilder` do workspace, no
ambiente escolhido no topo da página.

| Aba | O que faz |
| --- | --- |
| Execuções | Lista com filtro por status, repositório e busca; nova execução; o detalhe com passos e eventos, aprovar, pedir mudança (com o comentário), recusar, responder ao Planner, cancelar e tentar de novo |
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

Precisa do VVPost 0.5.3 ou mais novo (páginas de plugin).
