# Plugins oficiais

[English](README.md)

Plugins mantidos pela equipe do VVPost, com o código aqui mesmo. Entram no índice como os da comunidade, com
duas diferenças: o código mora neste repositório e a versão é assinada pela chave da curadoria (a mesma do
`index.json`), sem PR de entrada.

## Formato

```
official/<id>/
  vvpost-plugin.json   o manifesto (id igual ao nome da pasta)
  catalogo.json        opcional: summary, categories, license, homepage
  README.md            opcional: o detalhe do plugin no VVPost mostra (sem ele, o índice gera um da entrada)
  package.json         opcional: dependências (com package-lock.json) e o script test
  ...                  o código do plugin
```

- `id` com letras minúsculas, números e hífen. O prefixo `vvpost-` é reservado à equipe.
- O resumo do catálogo vem de `summary` no `catalogo.json` ou, sem ele, da `description` do manifesto (até 200 caracteres).
- `categories`: até 5 de `protocolo`, `no`, `documentacao`, `diagramas`, `banco-de-dados`, `ferramenta` (um programa que o agente opera, como Ghidra ou Blender), `kit` (kit de domínio sobre ferramentas), `midia` (áudio, vídeo e imagem), `agente` (CLI de agente para o VVBuilder), `outro`. A licença padrão é MIT.
- A montagem é a do VVPost (`vvpost plugin build`): a receita `none` copia os arquivos versionados; com
  `package-lock.json`, a `npm` instala as dependências de produção sem rodar scripts. Nada de passo de build próprio:
  o que o plugin carrega precisa estar versionado.

## Publicar uma versão

1. Mude o código e suba a `version` do `vvpost-plugin.json` no mesmo PR.
2. O **Validar** monta a pasta como o VVPost monta, roda o `npm test` (se houver) e confere o que vai para o índice.
3. PR de um dono do plugin (`owners/<id>.json`) entra sozinho; plugin oficial novo ou outro autor pede um mantenedor.
4. Depois do merge, o **Oficiais** monta a versão a partir do commit da `main`, assina com a chave da curadoria, grava
   `plugins/<id>.json`, `signatures/<id>/<versão>.sig.json` e, na primeira vez, `owners/<id>.json`, e chama o
   **Publicar**. Em alguns minutos a versão aparece em **Extensões e Plugins**, com a marca de oficial.

Mudança de código sem subir a `version` não chega a ninguém: o índice prende cada versão a um commit. A exceção é o `catalogo.json`: depois do merge, o **Oficiais** leva à entrada o resumo, as categorias, a licença ou a página novos sem versão nova, porque esses campos ficam fora da assinatura de cada versão.

Testar na máquina: `vvpost plugin build official/<id> --out /tmp/build` (com o repositório limpo, monta a partir do commit).

## Drivers de banco

As pastas `vvpost-driver-*` são os drivers de banco que o VVPost baixa sob demanda. O VVPost também fixa cada versão
pelo SHA-256 do pacote (`packages/core/src/database/drivers.ts` no
[vvpost-community](https://github.com/victorverdoodt/vvpost-community)), então os arquivos daqui são os mesmos de
`drivers/<id>` de lá, onde os testes rodam contra bancos de verdade. Mudança num driver sobe a versão nos dois
repositórios com os mesmos arquivos: a montagem daqui fica com o hash fixado no VVPost. Uma versão mais nova deste
índice segue atendendo as consultas no VVPost; uma mais velha é trocada pela fixada.
