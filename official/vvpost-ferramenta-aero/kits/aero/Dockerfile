# Ferramenta aero: uma camada por cima da imagem do worker do community, como um plugin (manifesto em kit.json, que o
# worker lê de /opt/vvbuilder-kits/aero/kit.json; worker/vvbuilder_worker/kits.py no community).
#   build context: a pasta do plugin (a que contém kits/); contexto extra "base" (a imagem de baixo: o worker, ou o kit
#   anterior).
# KIT=sim monta a camada; vazio ou nao devolve a base como veio.
ARG KIT=nao

FROM base AS kit-sim
USER root
# Ferramenta aero (sem domínio: os kits dizem que avião analisar e com que critério):
#   AeroSandbox 4.2 + NeuralFoil 0.3   num venv próprio em /opt/vv-aero/venv, do PyPI só por roda (sem compilar) e com
#                                      o hash de cada pacote conferido (requirements.txt, pip --require-hashes)
#   vv-aero                            perfil, avião, estabilidade, STL para o vv-foam e motor + hélice, em JSON
#   modelos/ e perfis/                 modelos de avião e perfis .dat (pontos de extensão: os kits põem os deles ao lado)
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv \
 && rm -rf /var/lib/apt/lists/*
COPY kits/aero/requirements.txt /opt/vv-aero/requirements.txt
RUN python3 -m venv /opt/vv-aero/venv \
 && /opt/vv-aero/venv/bin/pip install --no-cache-dir --disable-pip-version-check --only-binary=:all: \
      --require-hashes -r /opt/vv-aero/requirements.txt
COPY kits/aero/vv-aero /opt/vv-aero/vv-aero
COPY kits/aero/vv-aero.sh /usr/local/bin/vv-aero
COPY kits/aero/modelos /opt/vv-aero/modelos
COPY kits/aero/teste /opt/vv-aero/teste
# Conferência na montagem: perfil (da base e de um .dat), avião do modelo convencional pelos dois métodos, estabilidade,
# STL fechado para o vv-foam e motor + hélice, cada um com o que tem de dar.
RUN chmod +x /usr/local/bin/vv-aero && mkdir -p /opt/vv-aero/perfis && chmod -R a+rX /opt/vv-aero \
 && cd /tmp && mkdir -p conf && cd conf \
 && vv-aero versao > v.json && python3 -c "import json; d=json.load(open('v.json')); assert d['aerosandbox']=='4.2.10' and d['neuralfoil']=='0.3.3', d; assert 'convencional' in d['modelos'] and d['perfis_na_base']>1000, d" \
 && vv-aero perfil naca2412 --re 2e5 --alfas -4:16:1 > p.json \
 && python3 -c "import json; r=json.load(open('p.json'))['resumo']; assert 1.1<r['Cl_max']<1.6 and 0.09<r['Cl_alfa_por_grau']<0.12 and -3.5<r['alfa_Cl0']<-1.5 and 0.006<r['Cd_min']<0.02, r" \
 && vv-aero perfil /opt/vv-aero/teste/perfil.dat --re 1e5,3e5 --alfas -2,0,4,8 --saida pp > pd.json && test -s pp/perfil.png \
 && python3 -c "import json; d=json.load(open('pd.json')); assert len(d['polares'])==2 and d['perfil']['espessura']>0.11, d['perfil']" \
 && vv-aero novo av/aviao.json -p massa=1.1 > n.json \
 && vv-aero aviao av/aviao.json --saida av > a.json && test -s av/polar-aviao.png \
 && python3 -c "import json; r=json.load(open('a.json'))['resumo']; assert 0.06<r['CL_alfa_por_grau']<0.11 and r['Cm_alfa_por_grau']<0 and r['margem_estatica']>0 and 'alfa_trim' in r and 5<r['velocidade_estol']<12 and 6<r['L_D_max']<25, r" \
 && vv-aero aviao av/aviao.json --metodo vlm --alfas -2:8:2 > vlm.json \
 && python3 -c "import json; r=json.load(open('vlm.json'))['resumo']; assert r['Cm_alfa_por_grau']<0 and r['margem_estatica']>0, r" \
 && vv-aero estabilidade av/aviao.json > e.json \
 && python3 -c "import json; d=json.load(open('e.json')); v=d['derivadas']; assert abs(d['Cm'])<1e-3 and v['Cma']<0 and v['Cnb']>0 and v['Clb']<0 and v['Cmq']<0, d" \
 && vv-aero stl av/aviao.json --saida av/aviao.stl > s.json \
 && python3 -c "import json,struct; d=json.load(open('s.json')); assert d['arestas_com_mais_de_duas_faces']==0 and d['furos_fechados']==2, d; b=open('av/aviao.stl','rb').read(); n=struct.unpack('<I',b[80:84])[0]; assert n==d['triangulos'] and len(b)==84+50*n" \
 && vv-aero propulsao /opt/vv-aero/teste/propulsao.json --velocidades 0,10 > m.json \
 && python3 -c "import json; p=json.load(open('m.json'))['pontos']; assert 800<p[0]['tracao_g']<1600 and p[1]['tracao_g']<p[0]['tracao_g'] and 0.6<p[0]['eficiencia_motor']<0.95, p" \
 && vv-aero propulsao /opt/vv-aero/teste/propulsao.json --velocidades 12 --tracao 2.5 > t.json \
 && python3 -c "import json; p=json.load(open('t.json'))['pontos'][0]; assert abs(p['tracao_N']-2.5)<0.01 and 0<p['acelerador']<1 and p['autonomia_min']>10, p" \
 && (vv-aero perfil inexistente --re 1e5 > x.json; test $? -eq 1) && grep -q '"dica"' x.json \
 && cd / && rm -rf /tmp/conf /tmp/vv-aero-matplotlib
COPY kits/aero/kit.json /opt/vvbuilder-kits/aero/kit.json
USER worker

FROM base AS kit-nao

FROM kit-${KIT:-nao}
