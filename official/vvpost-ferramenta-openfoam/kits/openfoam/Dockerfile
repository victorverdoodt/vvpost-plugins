# Ferramenta OpenFOAM: uma camada por cima da imagem do worker do community, como um plugin (manifesto em kit.json, que o
# worker lê de /opt/vvbuilder-kits/openfoam/kit.json; worker/vvbuilder_worker/kits.py no community).
#   build context: a pasta do plugin (a que contém kits/); contexto extra "base" (a imagem de baixo: o worker, ou o kit
#   anterior).
# KIT=sim monta a camada; vazio ou nao devolve a base como veio.
ARG KIT=nao

FROM base AS kit-sim
USER root
# Ferramenta OpenFOAM (sem domínio: os kits dizem que corpo simular e com que critério):
#   OpenFOAM (ESI/OpenCFD)          do repositório oficial dl.openfoam.com (apt confere a assinatura), fixado na versão do pacote;
#                                   blockMesh, snappyHexMesh, simpleFoam, pimpleFoam, checkMesh, decomposePar, MPI
#   python3, numpy, matplotlib      o vv-foam: caso a partir de um modelo e de um STL, rodar, resultados e cortes em PNG
#   modelos/                        modelos de caso (ponto de extensão "modelos": os kits põem os deles ao lado)
ARG OPENFOAM_PACOTE=openfoam2512-default
ARG OPENFOAM_VERSAO=2512.0-2
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl gnupg python3 python3-numpy python3-matplotlib \
 && curl -fsSL https://dl.openfoam.com/pubkey.gpg | gpg --dearmor -o /usr/share/keyrings/openfoam.gpg \
 && echo "deb [signed-by=/usr/share/keyrings/openfoam.gpg] https://dl.openfoam.com/repos/deb $(. /etc/os-release && echo $VERSION_CODENAME) main" > /etc/apt/sources.list.d/openfoam.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends -o Acquire::Retries=5 "${OPENFOAM_PACOTE}=${OPENFOAM_VERSAO}" \
 && rm -rf /var/lib/apt/lists/*
COPY kits/openfoam/vv-foam /usr/local/bin/vv-foam
COPY kits/openfoam/modelos /opt/vv-foam/modelos
COPY kits/openfoam/teste/caixa.stl /opt/vv-foam/teste/caixa.stl
# Conferência na montagem: um caso pequeno do modelo externo do STL até os coeficientes e o PNG do corte.
RUN chmod +x /usr/local/bin/vv-foam && chmod -R a+rX /opt/vv-foam \
 && cd /tmp \
 && vv-foam versao > v.json && python3 -c "import json; d=json.load(open('v.json')); assert d['openfoam'].startswith('v') or d['openfoam'][:2].isdigit(), d; assert 'externo' in d['modelos'], d" \
 && vv-foam novo /tmp/caso --stl /opt/vv-foam/teste/caixa.stl -p celulasCorpo=4 -p 'nivelSuperficie=1 2' -p nivelPerto=1 -p nivelEsteira=0 -p iteracoes=60 -p alfa=4 > n.json \
 && vv-foam rodar /tmp/caso --np 2 > r.json \
 && python3 -c "import json; d=json.load(open('r.json')); c=d['coeficientes']; assert d['malha']['celulas']>1000, d['malha']; assert 0.2<c['Cd']<5 and c['Cl']>0, c; assert 'xz' in d['cortes'], d['cortes']; assert d['yPlus']['media']>0, d; assert d['convergencia']!='não convergiu', d" \
 && vv-foam imagem /tmp/caso --corte xz --campo U --saida /tmp/u.png --tamanho 320,200 > i.json && test -s /tmp/u.png \
 && rm -rf /tmp/caso /tmp/*.json /tmp/u.png
COPY kits/openfoam/kit.json /opt/vvbuilder-kits/openfoam/kit.json
USER worker

FROM base AS kit-nao

FROM kit-${KIT:-nao}
