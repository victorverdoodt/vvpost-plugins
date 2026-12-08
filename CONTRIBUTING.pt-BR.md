# Enviar um plugin

[English](CONTRIBUTING.md)

Você precisa do CLI do VVPost (`vvpost`), de um repositório público com o plugin e, de preferência, de uma
chave de assinatura.

## O caminho curto: `vvpost plugin submit`

Com a chave de assinatura e o [GitHub CLI](https://cli.github.com) logado, faça o push do commit e rode, no
repositório do plugin:

```sh
vvpost plugin keygen --out ~/.vvpost/meus-plugins.key   # uma vez
vvpost plugin submit . --key ~/.vvpost/meus-plugins.key
```

Ele monta o plugin do commit como o VVPost monta, assina, escreve a entrada (ou põe a versão no fim), o
`owners/<id>.json` na primeira vez e a assinatura, e abre o pull request pelo seu fork. O resumo vem da
`description` do `vvpost-plugin.json` (ou `--summary`) e a licença do `package.json` (ou `--license`).
`--dry-run` só mostra os arquivos; `--index-dir <checkout>` só os escreve num clone deste repositório. Os passos
abaixo são o que ele faz, para quem prefere fazer à mão.

## Primeira submissão

1. Crie a chave uma vez e guarde fora do repositório:

   ```sh
   vvpost plugin keygen --out ~/.vvpost/meus-plugins.key
   ```

2. Faça o commit do plugin e monte como o VVPost vai montar da fonte:

   ```sh
   vvpost plugin build . --key ~/.vvpost/meus-plugins.key
   ```

   Ele mostra o `artifactSha256` e a versão para a entrada, com o commit. Declare `"build": "npm"` no
   `vvpost-plugin.json` se o plugin tiver dependências (elas vêm do `package-lock.json`, sem scripts de
   instalação), e `"engines": { "vvpost": ">=0.6.0" }` se ele precisar de uma versão mínima do VVPost.

3. Faça um fork deste repositório e acrescente três arquivos:

   - `plugins/<id>.json`: a entrada, com a versão que o `build` mostrou
     ([schema](https://github.com/victorverdoodt/vvpost-community/blob/main/packages/schemas/schemas/plugin-index-entry.json));
   - `owners/<id>.json`: `{ "id": "<id>", "maintainers": ["<seu login do GitHub>"] }`;
   - `signatures/<id>/<versão>.sig.json`: o `vvpost-build/vvpost-plugin.sig.json` que o `build` gravou.

   O exemplo da entrada está no [CONTRIBUTING.md](CONTRIBUTING.md#first-submission).

4. Abra o pull request. O **Validar** monta cada versão nova a partir do commit e compara tudo com a entrada.
   Um mantenedor revisa a primeira submissão.

## Versões novas

Crie a tag e o commit no seu repositório, rode `vvpost plugin build . --key ...` de novo, acrescente a versão
nova no fim de `versions` e a assinatura dela, e abra o pull request. O merge é automático quando:

- você está em `owners/<id>.json`;
- a chave e o repositório são os mesmos;
- a versão nova não pede rede nem credenciais que a anterior não pedia;
- nada mais mudou (uma versão publicada não muda; use `"yanked": "<motivo>"` para retirar uma).

O resto espera um mantenedor, com o rótulo `precisa-revisao`.

## Plugins oficiais

Os plugins mantidos pela equipe do VVPost moram em [`official/`](official), com o código, e entram no índice sozinhos depois do merge (veja o [official/README.pt-BR.md](official/README.pt-BR.md)). Uma entrada em `plugins/` que aponta para este repositório precisa ser um deles, e um plugin da comunidade não vira oficial pela entrada.

## Regras

- O plugin precisa ser de código aberto (licença OSI) e montável só a partir do commit fixado.
- Ids que começam com `vvpost-` são reservados. Ids muito parecidos com um existente pedem revisão.
- Dois plugins não podem contribuir o mesmo tipo de nó, protocolo, exportador, publicador ou prefixo de ícones.
- Não peça rede `"*"` nem `connectorCredentials` sem dizer por quê no pull request.
