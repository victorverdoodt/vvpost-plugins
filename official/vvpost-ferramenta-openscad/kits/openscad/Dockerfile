# Ferramenta OpenSCAD: uma camada por cima da imagem do worker do community, como um plugin (manifesto em kit.json, que o
# worker lê de /opt/vvbuilder-kits/openscad/kit.json; worker/vvbuilder_worker/kits.py no community).
#   build context: a pasta do plugin (a que contém kits/); contexto extra "base" (a imagem de baixo: o worker, ou o kit
#   anterior).
# KIT=sim monta a camada; vazio ou nao devolve a base como veio.
ARG KIT=nao

FROM base AS kit-sim
USER root
# Ferramenta OpenSCAD (sem domínio: os kits de prototipagem e de gamedev dizem o que fazer com ela):
#   OpenSCAD (Debian trixie)       o modelo paramétrico: STL, 3MF, OFF, AMF, DXF, SVG e o .echo
#   xvfb, xauth                    a tela virtual para o PNG do --render (o OpenSCAD não desenha sem uma)
#   vv-scad + trimesh, scipy       parâmetros, partes e âncoras em JSON, uma malha por parte e a conferência da malha
ARG TRIMESH_VERSION=4.6.8
RUN apt-get update \
 && apt-get install -y --no-install-recommends openscad xvfb xauth python3 python3-venv \
 && rm -rf /var/lib/apt/lists/* \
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
 && rm -rf /tmp/m /tmp/*.json /tmp/v.png
COPY kits/openscad/kit.json /opt/vvbuilder-kits/openscad/kit.json
USER worker

FROM base AS kit-nao

FROM kit-${KIT:-nao}
