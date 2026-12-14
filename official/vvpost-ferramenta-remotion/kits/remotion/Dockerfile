# Ferramenta Remotion: uma camada por cima da imagem do worker do community, como um plugin (manifesto em kit.json, que
# o worker lê de /opt/vvbuilder-kits/remotion/kit.json; worker/vvbuilder_worker/kits.py no community).
#   build context: a pasta do plugin (a que contém kits/); contexto extra "base" (a imagem de baixo: o worker, ou o kit
#   anterior).
# KIT=sim monta a camada; vazio ou nao devolve a base como veio.
ARG KIT=nao

FROM base AS kit-sim
USER root
# Ferramenta Remotion (sem domínio: os kits dizem o que renderizar):
#   Remotion                            o renderizador de vídeo em React, pré-instalado em /opt/video/remotion para um
#                                       repositório sem rede o achar pelo NODE_PATH; usa o Chromium do Playwright da
#                                       imagem do worker (--browser-executable)
#   fontes livres                       Inter, Noto e DejaVu para o render sem baixar nada, em /opt/video/fontes e fora do
#                                       fontconfig do sistema: só o remotion (e quem usar FONTCONFIG_FILE=/opt/video/fontes.conf)
#                                       as vê. No sistema elas mudariam o "sans" padrão de DejaVu para Noto e, com ele, os
#                                       bytes de toda evidência com texto gerada por outras ferramentas (um drawtext do
#                                       ffmpeg sem fontfile, por exemplo).
ARG REMOTION_VERSION=4.0.530
RUN apt-get update \
 && apt-get install -y --no-install-recommends fontconfig \
 && padrao_antes="$(fc-match -f '%{file}' sans)" \
 && mkdir -p /tmp/fontes && cd /tmp/fontes && apt-get download fonts-inter fonts-noto-core fonts-dejavu-core \
 && for d in *.deb; do dpkg-deb -x "$d" /tmp/fontes/x; done \
 && mkdir -p /opt/video/fontes && find /tmp/fontes/x/usr/share/fonts -type f \( -name '*.ttf' -o -name '*.otf' -o -name '*.ttc' \) -exec cp {} /opt/video/fontes/ \; \
 && cd / && rm -rf /tmp/fontes /var/lib/apt/lists/* \
 && printf '<?xml version="1.0"?>\n<!DOCTYPE fontconfig SYSTEM "fonts.dtd">\n<fontconfig>\n  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>\n  <dir>/opt/video/fontes</dir>\n  <cachedir>/tmp/vv-fontes-cache</cachedir>\n</fontconfig>\n' > /opt/video/fontes.conf \
 && test "$(fc-match -f '%{file}' sans)" = "$padrao_antes" \
 && test "$(FONTCONFIG_FILE=/opt/video/fontes.conf fc-match -f '%{family[0]}' Inter)" = "Inter" \
 && mkdir -p /opt/video/remotion && cd /opt/video/remotion \
 && npm install --no-audit --no-fund --no-save remotion@${REMOTION_VERSION} @remotion/cli@${REMOTION_VERSION} @remotion/renderer@${REMOTION_VERSION} \
      @remotion/bundler@${REMOTION_VERSION} react@19 react-dom@19 \
 && printf '#!/bin/sh\n# As fontes da ferramenta Remotion só para o render (fora do fontconfig do sistema; veja o comentário de kits/remotion/Dockerfile).\nexport FONTCONFIG_FILE="${FONTCONFIG_FILE:-/opt/video/fontes.conf}"\nexec /opt/video/remotion/node_modules/.bin/remotion "$@"\n' > /usr/local/bin/remotion \
 && chmod +x /usr/local/bin/remotion \
 && npm cache clean --force && rm -rf /root/.cache /root/.npm && chmod -R a+rX /opt/video
# Conferência na montagem: o CLI responde com a versão fixada.
RUN cd /opt/video/remotion && remotion versions | grep -q "${REMOTION_VERSION}"
ENV VV_REMOTION=/opt/video/remotion/node_modules VV_FONTES=/opt/video/fontes
COPY kits/remotion/kit.json /opt/vvbuilder-kits/remotion/kit.json
USER worker

FROM base AS kit-nao

FROM kit-${KIT:-nao}
