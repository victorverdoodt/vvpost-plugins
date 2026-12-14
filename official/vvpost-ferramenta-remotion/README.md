# Ferramenta Remotion

O [Remotion](https://www.remotion.dev) (vídeo em React) no worker do VVBuilder, sem rede. É uma **ferramenta**: não sabe
de domínio. Kits como o de vídeo a usam pela regra deles.

Com o plugin instalado, a aba **Instalação** do VVBuilder no VVPost oferece a camada `remotion`. Marcada, a próxima
subida a monta sobre a imagem do worker. Pelo terminal: `vvpost vvbuilder containers kits --use remotion`.

## O que vem na camada

- Remotion 4 (`remotion`, `@remotion/cli`, `@remotion/renderer`, `@remotion/bundler`, React 19) em
  `/opt/video/remotion`; um projeto sem rede acha os pacotes por `NODE_PATH=$VV_REMOTION`;
- o comando `remotion`, que renderiza com o Chromium do Playwright da imagem do worker (`--browser-executable`);
- fontes livres (Inter, Noto, DejaVu) em `$VV_FONTES`.

As fontes ficam fora do fontconfig do sistema: só o `remotion` (e quem usar `FONTCONFIG_FILE=/opt/video/fontes.conf`)
as vê. No sistema, elas mudariam a fonte `sans` padrão e, com ela, os bytes de imagens com texto geradas por outras
ferramentas. A montagem confere isso e a versão do CLI.

Licença do Remotion: veja [remotion.dev/license](https://www.remotion.dev/license) (gratuita para pessoas e empresas
pequenas; empresas maiores precisam da licença da empresa).
