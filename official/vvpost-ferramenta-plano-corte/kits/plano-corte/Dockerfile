# Ferramenta plano de corte: uma camada por cima da imagem do worker do community, como um plugin (manifesto em kit.json,
# que o worker lê de /opt/vvbuilder-kits/plano-corte/kit.json; worker/vvbuilder_worker/kits.py no community).
#   build context: a pasta do plugin (a que contém kits/); contexto extra "base" (a imagem de baixo: o worker, ou o kit
#   anterior).
# KIT=sim monta a camada; vazio ou nao devolve a base como veio.
ARG KIT=nao

FROM base AS kit-sim
USER root
# Ferramenta plano de corte (sem domínio: os kits dizem que peças cortar e em que material):
#   ezdxf, shapely, matplotlib   num venv próprio em /opt/vv-corte/venv, do PyPI só por roda (sem compilar) e com o hash
#                                de cada pacote conferido (requirements.txt, pip --require-hashes)
#   vv-corte                     importar DXF, medir, encaixar nas chapas e exportar DXF, SVG e PDF 1:1, em JSON
#   chapas/                      chapas nomeadas (ponto de extensão "chapas": os kits põem as deles)
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv \
 && rm -rf /var/lib/apt/lists/*
COPY kits/plano-corte/requirements.txt /opt/vv-corte/requirements.txt
RUN python3 -m venv /opt/vv-corte/venv \
 && /opt/vv-corte/venv/bin/pip install --no-cache-dir --disable-pip-version-check --only-binary=:all: \
      --require-hashes -r /opt/vv-corte/requirements.txt
COPY kits/plano-corte/vv-corte /opt/vv-corte/vv-corte
COPY kits/plano-corte/vv-corte.sh /usr/local/bin/vv-corte
COPY kits/plano-corte/teste /opt/vv-corte/teste
# Conferência na montagem: medir, encaixar, exportar nos três formatos (folhas A4 e folha da chapa, frente e verso),
# reler o DXF exportado, importar um DXF de LINE soltas (como o do OpenSCAD) e uma chapa de kit, cada um com o que tem
# de dar.
ENV VVC=/opt/vv-corte/teste
RUN chmod +x /usr/local/bin/vv-corte && mkdir -p /opt/vv-corte/chapas && chmod -R a+rX /opt/vv-corte \
 && cd /tmp && mkdir -p conf && cd conf \
 && vv-corte versao > v.json && python3 -c "import json; d=json.load(open('v.json')); assert d['ezdxf']=='1.4.5' and d['shapely']=='2.2.0', d" \
 && vv-corte medir $VVC/pecas.json > m.json \
 && python3 -c "import json; t=json.load(open('m.json'))['total']; assert t['pecas']==5 and abs(t['vinco_mm']-320)<0.1 and 1900<t['corte_mm']<2100, t" \
 && vv-corte encaixar $VVC/pecas.json --chapa 400x300 --saida plano.json > e.json \
 && python3 -c "import json; d=json.load(open('e.json')); assert d['chapas']==1 and d['pecas_postas']==5 and not d['nao_couberam'], d" \
 && vv-corte exportar plano.json --saida out --verso > x.json \
 && python3 -c "import json,re; d=json.load(open('x.json')); a=d['arquivos']; assert [i['lado'] for i in a]==['frente','verso'], a; f=a[0]; assert f['pdf_paginas']>=3 and f['pdf_papel_mm'] in ([210,297],[297,210]), f; caixas=set(re.findall(rb'MediaBox \[ 0 0 ([0-9.]+) ([0-9.]+) \]', open(f['pdf'],'rb').read())); assert {tuple(round(float(v)*25.4/72) for v in c) for c in caixas} <= {(210,297),(297,210)}, caixas; import xml.dom.minidom as m; m.parse(f['svg'])" \
 && /opt/vv-corte/venv/bin/python -I -c "import ezdxf; d=ezdxf.readfile('out/chapa-01.dxf'); assert d.header['\$INSUNITS']==4; c={e.dxf.layer for e in d.modelspace()}; assert {'CORTE','VINCO','DECORACAO','TEXTO','CHAPA'}<=c, c" \
 && vv-corte exportar plano.json --saida inteira --pdf chapa --formatos pdf > c.json \
 && python3 -c "import json,re; f=json.load(open('c.json'))['arquivos'][0]; assert f['pdf_paginas']==1 and f['pdf_papel_mm'][0]==416, f" \
 && vv-corte importar out/chapa-01.dxf --saida volta.json > i.json \
 && python3 -c "import json; p={q['nome']:q for q in json.load(open('i.json'))['pecas']}; assert set(p)=={'caixa','disco','aleta (1/3)','aleta (2/3)','aleta (3/3)'}, p; assert abs(p['caixa']['vinco_mm']-320)<0.5 and p['disco']['furos']==1, p" \
 && vv-corte importar $VVC/pecas.dxf --saida openscad.json > o.json \
 && python3 -c "import json; p={q['nome']:q for q in json.load(open('o.json'))['pecas']}; assert len(p)==2 and p['PAINEL']['furos']==2 and p['PAINEL']['vinco_mm']==80 and p['PAINEL']['largura']==150, p" \
 && VV_CORTE_CHAPAS=$VVC/chapas vv-corte encaixar $VVC/pecas.json --chapa exemplo-400x300 --saida p2.json > k.json \
 && python3 -c "import json; d=json.load(open('k.json')); assert d['chapa']['largura']==400 and d['chapas']==1, d" \
 && (vv-corte encaixar $VVC/pecas.json --chapa 100x100 --saida p3.json > z.json; test $? -eq 1) && grep -q '"dica"' z.json \
 && cd / && rm -rf /tmp/conf /tmp/vv-corte-matplotlib
COPY kits/plano-corte/kit.json /opt/vvbuilder-kits/plano-corte/kit.json
USER worker

FROM base AS kit-nao

FROM kit-${KIT:-nao}
