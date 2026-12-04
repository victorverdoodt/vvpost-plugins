# VVPost Plugins

O índice comunitário de plugins do [VVPost](https://github.com/victorverdoodt/vvpost-community).

Cada autor mantém o plugin no próprio repositório. Este repositório só lista os plugins: um JSON por plugin,
com cada versão presa a um commit. Aprovada e com o merge feito, a entrada aparece em minutos na aba
**Extensões e Plugins** do VVPost. O VVPost busca o commit fixado, monta o plugin ele mesmo com uma receita que
conhece (nunca um comando do autor) e só instala se o resultado tiver o SHA-256 que o índice anuncia.

[English](README.md) · [Enviar um plugin](CONTRIBUTING.pt-BR.md)

## Estrutura

| Caminho | O que é |
| --- | --- |
| `plugins/<id>.json` | O plugin e as versões dele (schema [`plugin-index-entry.json`](https://github.com/victorverdoodt/vvpost-community/blob/main/packages/schemas/schemas/plugin-index-entry.json)) |
| `owners/<id>.json` | Os logins do GitHub que podem propor versões novas do plugin |
| `signatures/<id>/<versão>.sig.json` | A assinatura Ed25519 do autor sobre o plugin montado, quando a entrada tem `publicKey` |
| `revoked.json` | Versões revogadas por segurança: o VVPost as desliga onde estiverem instaladas |
| `reserved.json` | Prefixos de id que ninguém pode registrar |
| `scripts/` | As conferências do CI e o script que gera o `index.json` |

## Como um plugin entra

1. O autor publica o plugin no próprio repositório e roda `vvpost plugin build . --key <chave>`, que monta como
   o VVPost vai montar e mostra a versão para a entrada, com o commit e o `artifactSha256`.
2. O autor abre um pull request aqui com `plugins/<id>.json`, `owners/<id>.json` e a assinatura.
3. O workflow **Validar** busca o commit de cada versão nova, monta e confere o hash, o manifesto, as permissões
   e a assinatura contra a entrada (`vvpost plugin check-entry`).
4. Um mantenedor revisa a primeira submissão de um plugin e toda versão que pede mais permissões. Uma versão nova
   de um dono listado, assinada pela mesma chave e sem permissão nova, entra sozinha quando as conferências passam.
5. No merge, **Publicar** gera o `index.json` e publica no GitHub Pages.

## Confiança

A revisão reduz o risco, não o elimina. Cada plugin roda na sandbox de processo do VVPost, só com a rede que
declara, e a prévia da instalação mostra o que ele pede. Veja o
[modelo de confiança](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.pt-BR.md#modelo-de-confiança).

Para avisar de um plugin malicioso ou vulnerável, abra uma issue com o rótulo `security`, ou siga o
[SECURITY.md](https://github.com/victorverdoodt/vvpost-community/blob/main/SECURITY.pt-BR.md) para o que for sensível.
