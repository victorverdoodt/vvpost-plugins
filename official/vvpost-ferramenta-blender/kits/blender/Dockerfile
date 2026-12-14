# Ferramenta Blender: uma camada por cima da imagem do worker do community, como um plugin (manifesto em kit.json, que o
# worker lê de /opt/vvbuilder-kits/blender/kit.json; worker/vvbuilder_worker/kits.py no community).
#   build context: a pasta do plugin (a que contém kits/); contexto extra "base" (a imagem de baixo: o worker, ou o kit
#   anterior).
# KIT=sim monta a camada; vazio ou nao devolve a base como veio.
ARG KIT=nao

FROM base AS kit-sim
USER root
# Ferramenta Blender (sem domínio: os kits dizem o que renderizar):
#   Blender 4.2 LTS oficial         o binário de download.blender.org, conferido pelo SHA-256 publicado, em /opt/blender
#   bibliotecas do X e do GL        o Blender sem tela (-b) ainda as carrega; o render é o Cycles na CPU
#   vv-blender                      render de malhas em PNG (cor, traço pelo Freestyle) e scripts Python, com JSON
ARG BLENDER_VERSION=4.2.23
ARG BLENDER_SHA256=bea0eb3146be13eae6225409a117b215184f41b7f79e799f97cb3abb8f6dc404
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates xz-utils python3 \
      libx11-6 libxi6 libxxf86vm1 libxfixes3 libxrender1 libxkbcommon0 libsm6 libice6 libgl1 libegl1 libglu1-mesa \
 && rm -rf /var/lib/apt/lists/* \
 && curl -fsSL -o /tmp/blender.tar.xz "https://download.blender.org/release/Blender${BLENDER_VERSION%.*}/blender-${BLENDER_VERSION}-linux-x64.tar.xz" \
 && echo "${BLENDER_SHA256}  /tmp/blender.tar.xz" | sha256sum -c - \
 && mkdir -p /opt/blender && tar -xJf /tmp/blender.tar.xz -C /opt/blender --strip-components=1 \
 && rm /tmp/blender.tar.xz && chmod -R a+rX /opt/blender
COPY kits/blender/vv-blender /usr/local/bin/vv-blender
COPY kits/blender/render.py /opt/blender-vv/render.py
COPY kits/blender/teste/cubo.obj /opt/blender-vv/teste/cubo.obj
# Conferência na montagem: a versão e um render pequeno, em cor e em traço.
RUN chmod +x /usr/local/bin/vv-blender \
 && vv-blender versao | grep -q "Blender ${BLENDER_VERSION}" \
 && vv-blender render /opt/blender-vv/teste/cubo.obj --saida /tmp/cor.png --tamanho 160,120 --amostras 4 > /tmp/r.json \
 && vv-blender render /opt/blender-vv/teste/cubo.obj --saida /tmp/traco.png --estilo traco --ortho --tamanho 160,120 --amostras 4 > /tmp/t.json \
 && test -s /tmp/cor.png && test -s /tmp/traco.png && rm -f /tmp/*.png /tmp/*.json
COPY kits/blender/kit.json /opt/vvbuilder-kits/blender/kit.json
USER worker

FROM base AS kit-nao

FROM kit-${KIT:-nao}
