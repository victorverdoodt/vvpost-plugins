# Ferramenta re (Ghidra e oráculo de projeto)

Engenharia reversa no worker do VVBuilder: o [Ghidra](https://github.com/NationalSecurityAgency/ghidra) 12.1.4 headless
com o JDK 21 e o **oráculo de projeto**, um serviço de vida longa por projeto com o Ghidra já analisado e o C gerado
da recompilação. Os agentes o consultam pelo MCP `oraculo`, em vez de abrir o Ghidra no próprio sandbox (cada abertura
leva minutos e memória). É uma **ferramenta**: não sabe de plataforma. Os kits a estendem com os carregadores do
Ghidra, o emulador e as ferramentas deles. O de PlayStation 1, por exemplo, traz o `ghidra_psx_ldr` e o `rodar_jogo`.

Com o plugin instalado, a aba **Instalação** do VVBuilder no VVPost oferece a camada `re`. Marcada, a próxima subida a
monta sobre a imagem do worker. Pelo terminal: `vvpost vvbuilder containers kits --use re`.

## O que vem na camada

- O Ghidra 12.1.4 em `/opt/ghidra` e o JDK 21 em `/opt/jdk-21`. O `analyzeHeadless` fica no PATH, e o REA do motor
  acha os dois pelo `GHIDRA_INSTALL_DIR` e pelo `JAVA_HOME`. Eles vêm de `kits/re/toolchain.Dockerfile`, um contexto à
  parte que só é refeito quando esse arquivo muda.
- O pacote `vvre` (`kits/re/python`), que o worker importa como extensão (`extensao` no `kit.json`):
  - `ext_oraculo.py` registra a seção `oraculo` do `vvbuilder.json`, o MCP e o ponto de extensão;
  - `oraculo_servico.py` tem as rotas `ghidra` e `recomp` no serviço do projeto;
  - `oraculo_recomp.py` indexa o C gerado;
  - `oraculo_mcp.py` é o MCP que roda no sandbox;
  - `ghidra/VVOraculo.java` é o script do `analyzeHeadless`.

## Ligar o oráculo no repositório

Com o preparo do Ghidra pronto (o projeto analisado, `preparar` no `vvbuilder.json`), o repositório liga o oráculo no
`vvbuilder.json` da principal:

```json
"oraculo": {
  "ghidra": { "preparo": "ghidra", "pasta": "", "projeto": "DW3", "programa": "SLUS_012.91" },
  "recomp": { "preparo": "build-recomp", "gerado": "src/*/generated" }
}
```

No primeiro passo de agente de um item de projeto, o worker sobe o serviço do projeto (`servico_projeto.py` no
vvbuilder-community), numa rede interna sem rota para fora. Ele tem o preparo e a entrada só leitura e o caderno do
projeto. O MCP `oraculo` entra sozinho no passo, para qualquer modelo e fora do modo de investigação. Ele tem duas
ferramentas:

- `ghidra(modo, alvo, n, programa)`: `decompilar`, `desmontar`, `xrefs` e `simbolos`, no `analyzeHeadless` com uma
  cópia do projeto, `-readOnly -noanalysis`. `ORACULO_GHIDRAS` (2) limita quantos rodam juntos e
  `ORACULO_GHIDRA_MAXMEM` (2G) dá a memória.
  - Com overlays: o preparo pode importar cada overlay numa pasta do projeto (uma por slot) e deixar um `overlays.json`
    (`{"overlays": [{"programa", "pasta", "base", "tamanho"}]}`).
  - Um endereço que cai num slot também é respondido pelos overlays que o cobrem, e cada resposta vem com o nome do
    programa. `simbolos` procura em todos, e `programa` pede um só.
- `recomp(alvo, segmento)`: o C gerado de uma recompilação estática. Devolve a função `f_<SEG>_<ENDEREÇO>` de cada
  segmento que a tem, com quem a chama, direto e por chamada indireta (qualquer `<nome>_call(ctx, 0x<ENDEREÇO>)`, como o
  `dw3_call` do DW3), e o que ela chama. O índice é montado uma vez por geração do preparo.

O pedido vai do MCP ao portão (`/oraculo/<token do job>/<rota>`). O worker põe o item do job, nunca o que o agente
mandou. Nenhum pedido muda o estado de outro, então agentes em paralelo não se atrapalham.

## Estender (pontos de extensão)

- **`oraculo`**: a camada do kit (`depende: ["re"]` no `kit.json`) traz um pacote Python. A extensão dele chama
  `vvre.ext_oraculo.estender(...)` ao ser importada, com:
  - `parte`, `campos` e `validar`: uma chave nova da seção `oraculo`, como o `emulador` do kit de PS1;
  - `servico`: o módulo com `ROTAS` (e `estado()`) no serviço do projeto;
  - `mcp`: o módulo com `ferramentas(argv)` e `atender(nome, args, raiz)`, cujas ferramentas entram no MCP `oraculo`;
  - `pasta`: a pasta do pacote, que vai no PYTHONPATH do serviço e do MCP;
  - `rotas`: as rotas que o portão repassa, com o que o job exige (`{"explorar": {"exige": "explorador"}}`);
  - `nota` e `nota_se(task)`: o texto para o agente e quando ele vale.

  O módulo do serviço pode usar o que `vvre.oraculo_servico` tem (`CONFIG`, `RAIZ`, `ENTRADA`, `CADERNOS`, `NOME`,
  `Recusa`, `contagem`).
- **`ghidra`**: extensões e carregadores do Ghidra, compilados contra o 12.1.4 e copiados para
  `/opt/ghidra/Ghidra/Extensions/<nome>` pela camada do kit.

## Testes

`npm test` roda os testes Python (`tests/`) contra o worker do vvbuilder-community, baixado da `main`. Com
`VVBUILDER_COMMUNITY=<checkout>`, usa esse checkout, e `VVBUILDER_COMMUNITY_REF=<branch>` escolhe outro branch.

O histórico destes arquivos veio do vvbuilder-community (`worker/vvbuilder_worker/oraculo*.py`), onde o oráculo nasceu
no DW3.
