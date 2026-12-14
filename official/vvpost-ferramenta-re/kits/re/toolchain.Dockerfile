# Ferramenta re, numa build à parte: o Ghidra com o JDK 21. Sai como as pastas que o Dockerfile do kit copia pelo
# contexto "re" (build.contextos do kit.json), refeita só quando este arquivo muda.
#
# O REA e os carregadores dos kits pedem Ghidra 12.x (>= 12.1) com JDK 21 completo; o 12.1.4 é o que o ghidra_psx_ldr
# do kit de PS1 compila. Trocar a versão aqui pede o mesmo nos kits que estendem o ponto "ghidra".
FROM eclipse-temurin:21-jdk AS ghidra
ARG GHIDRA_VERSION=12.1.4
RUN apt-get update && apt-get install -y --no-install-recommends curl unzip jq ca-certificates && rm -rf /var/lib/apt/lists/*
# O nome do zip leva a data do build do Ghidra: vem da própria release.
RUN url=$(curl -fsSL "https://api.github.com/repos/NationalSecurityAgency/ghidra/releases/tags/Ghidra_${GHIDRA_VERSION}_build" \
      | jq -r '.assets[] | select(.name | endswith(".zip")) | .browser_download_url' | head -n1) \
 && test -n "$url" && curl -fsSLo /tmp/ghidra.zip "$url" \
 && unzip -q /tmp/ghidra.zip -d /opt && mv /opt/ghidra_${GHIDRA_VERSION}_PUBLIC /opt/ghidra && rm /tmp/ghidra.zip \
 && grep -q "application.version=${GHIDRA_VERSION}" /opt/ghidra/Ghidra/application.properties

# O kit: só as pastas que a camada copia, sem sistema embaixo.
FROM scratch AS kit
COPY --from=ghidra /opt/java/openjdk /jdk-21
COPY --from=ghidra /opt/ghidra /ghidra
