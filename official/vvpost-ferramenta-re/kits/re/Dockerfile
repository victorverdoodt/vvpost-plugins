# Ferramenta re: uma camada por cima da imagem do worker do community, como um plugin (manifesto em kit.json, que o
# worker lê de /opt/vvbuilder-kits/re/kit.json; worker/vvbuilder_worker/kits.py no community).
#   build context: a pasta do plugin (a que contém kits/); contexto extra "base" (a imagem de baixo: o worker, ou o kit
#   anterior) e "re" (o Ghidra e o JDK, de kits/re/toolchain.Dockerfile, refeito só quando ele muda).
# KIT=sim monta a camada; vazio ou nao devolve a base como veio.
ARG KIT=nao

FROM base AS kit-sim
USER root
# Ferramenta re (sem plataforma: os kits trazem carregadores, emulador e ferramentas):
#   Ghidra 12.1.4 + JDK 21     /opt/ghidra e /opt/jdk-21 (o REA os acha pelo GHIDRA_INSTALL_DIR e pelo JAVA_HOME)
#   vvre (kits/re/python)      o oráculo de projeto: a extensão do worker (vvre_ext), as rotas ghidra e recomp no
#                              serviço do projeto, o MCP oraculo e o script VVOraculo.java do analyzeHeadless
COPY --from=re /jdk-21 /opt/jdk-21
COPY --from=re /ghidra /opt/ghidra
COPY kits/re/python /opt/vvbuilder-kits/re/python
RUN ln -sf /opt/ghidra/support/analyzeHeadless /usr/local/bin/analyzeHeadless \
 && chmod -R a+rX /opt/vvbuilder-kits/re/python /opt/ghidra \
 && /opt/jdk-21/bin/java -version 2>&1 | grep -q '"21' \
 && PYTHONPATH=/opt/vvbuilder-kits/re/python python3 -P -s -c "import vvre.oraculo_mcp, vvre.oraculo_recomp" \
 && test -f /opt/vvbuilder-kits/re/python/vvre/ghidra/VVOraculo.java
ENV GHIDRA_INSTALL_DIR=/opt/ghidra JAVA_HOME=/opt/jdk-21
COPY kits/re/kit.json /opt/vvbuilder-kits/re/kit.json
USER worker

FROM base AS kit-nao

FROM kit-${KIT:-nao}
