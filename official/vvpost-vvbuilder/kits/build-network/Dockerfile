ARG KIT=nao
FROM base AS kit-sim
USER root
RUN mkdir -p /etc/vvbuilder && touch /etc/vvbuilder/allow-build-network
USER worker

FROM base AS kit-nao
FROM kit-${KIT:-nao}
