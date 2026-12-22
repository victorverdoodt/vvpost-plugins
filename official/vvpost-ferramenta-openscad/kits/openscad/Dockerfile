# Ferramenta OpenSCAD: uma camada por cima da imagem do worker do community, como um plugin (manifesto em kit.json, que o
# worker lê de /opt/vvbuilder-kits/openscad/kit.json; worker/vvbuilder_worker/kits.py no community).
#   build context: a pasta do plugin (a que contém kits/); contexto extra "base" (a imagem de baixo: o worker, ou o kit
#   anterior).
# KIT=sim monta a camada; vazio ou nao devolve a base como veio.
ARG KIT=nao

FROM base AS kit-sim
USER root
# Ferramenta OpenSCAD (sem domínio: os kits de prototipagem e de gamedev dizem o que fazer com ela):
#   OpenSCAD (snapshot fixado)     o modelo paramétrico, com o backend manifold: STL, 3MF, OFF, AMF, DXF, SVG e o .echo
#   xvfb, xauth                    a tela virtual para o PNG do --render (o OpenSCAD não desenha sem uma)
#   vv-scad + trimesh, scipy       parâmetros, partes e âncoras em JSON, uma malha por parte, a conferência da malha e
#                                  as arestas internas e ocultas do contorno (numpy)
ARG OPENSCAD_VERSION=2026.12.12
ARG OPENSCAD_SHA256=ad8e706fd17b695b421ca4a7d8f30cec0ebdf8e26fd5591bc5c98a44abf07675
ARG TRIMESH_VERSION=4.6.8
# O OpenSCAD é o snapshot fixado (AppImage extraída em /opt/openscad-app), com o backend manifold ligado pelo
# /usr/local/bin/openscad: o 2021.01 do Debian usa o CGAL e leva minutos por peça num modelo grande (a Boiuna do
# Prototipas passou de mais de 10 min para ~3 min nos testes de malha). O hash confere o arquivo baixado.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl xvfb xauth python3 python3-venv \
      libgl1 libegl1 libopengl0 libglu1-mesa libfontconfig1 libfreetype6 libglib2.0-0t64 libx11-6 libharfbuzz0b \
      libcom-err2 libgpg-error0 \
 && curl -fsSL -o /tmp/openscad.AppImage "https://files.openscad.org/snapshots/OpenSCAD-${OPENSCAD_VERSION}-x86_64.AppImage" \
 && echo "${OPENSCAD_SHA256}  /tmp/openscad.AppImage" | sha256sum -c - \
 && cd /tmp && chmod +x openscad.AppImage && ./openscad.AppImage --appimage-extract > /dev/null && cd / \
 && mv /tmp/squashfs-root /opt/openscad-app && rm /tmp/openscad.AppImage && chmod -R a+rX /opt/openscad-app \
 && printf '#!/bin/sh\nexec /opt/openscad-app/AppRun --backend=manifold "$@"\n' > /usr/local/bin/openscad \
 && chmod +x /usr/local/bin/openscad && openscad --version \
 && apt-get purge -y curl && apt-get autoremove -y && rm -rf /var/lib/apt/lists/* \
 && python3 -m venv /opt/openscad \
 && /opt/openscad/bin/pip install --no-cache-dir "trimesh==${TRIMESH_VERSION}" numpy scipy networkx \
 && rm -rf /root/.cache && chmod -R a+rX /opt/openscad
COPY kits/openscad/vv-scad /usr/local/bin/vv-scad
COPY kits/openscad/teste/exemplo.scad /opt/openscad/teste/exemplo.scad
# Conferência na montagem: parâmetros e âncoras lidos, uma malha fechada por parte, e o PNG sem tela.
RUN chmod +x /usr/local/bin/vv-scad \
 && cd /tmp \
 && vv-scad params /opt/openscad/teste/exemplo.scad -D aberto=true > p.json \
 && /opt/openscad/bin/python -c "import json; d=json.load(open('p.json')); assert d['params']=={'largura':40,'aberto':True}, d; assert d['partes']==['base','tampa'], d; assert d['ancoras']=={'furo':[20,10,5]}, d" \
 && vv-scad exportar /opt/openscad/teste/exemplo.scad --saida /tmp/m > e.json \
 && vv-scad malha /tmp/m/base.stl /tmp/m/tampa.stl > m.json \
 && /opt/openscad/bin/python -c "import json; d=json.load(open('m.json')); assert all(x['fechada'] for x in d['malhas']), d; assert d['malhas'][1]['envelope']['tamanho']==[40,20,2], d" \
 && vv-scad vista /opt/openscad/teste/exemplo.scad --saida /tmp/v.png --tamanho 320,240 > v.json && test -s /tmp/v.png \
 && vv-scad contorno /opt/openscad/teste/exemplo.scad --vista iso --cotas comprimento,altura --saida /tmp/c.svg > c.json && grep -q vv-contorno /tmp/c.svg \
 && vv-scad contorno /opt/openscad/teste/exemplo.scad --vista iso --estilo cor --explodir "tampa:0,0,25" --chamadas A:tampa,B:furo --saida /tmp/x.svg > x.json && grep -q vv-chamadas /tmp/x.svg \
 && vv-scad contorno /opt/openscad/teste/exemplo.scad --vista iso --arestas ocultas --saida /tmp/a.svg > a.json && grep -q vv-ocultas /tmp/a.svg \
 && rm -rf /tmp/m /tmp/*.json /tmp/v.png /tmp/c.svg /tmp/x.svg /tmp/a.svg
COPY kits/openscad/kit.json /opt/vvbuilder-kits/openscad/kit.json
USER worker

FROM base AS kit-nao

FROM kit-${KIT:-nao}
