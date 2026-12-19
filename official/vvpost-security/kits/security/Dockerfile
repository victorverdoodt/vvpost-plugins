ARG KIT=nao
FROM base AS kit-sim
USER root
COPY tools/check.py /opt/vv-security/check.py
COPY kits/security/kit.json /opt/vvbuilder-kits/security/kit.json
COPY --chmod=755 kits/security/vv-security /usr/local/bin/vv-security
USER worker
FROM base AS kit-nao
FROM kit-${KIT:-nao}
