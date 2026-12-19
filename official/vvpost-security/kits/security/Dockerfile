ARG KIT=nao
FROM python:3.12-slim AS security-gitleaks
ARG TARGETARCH
WORKDIR /opt
RUN case "$TARGETARCH" in amd64) file=gitleaks_8.30.1_linux_x64.tar.gz; sum=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb;; arm64) file=gitleaks_8.30.1_linux_arm64.tar.gz; sum=e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080;; *) exit 1;; esac && \
    python -c "import urllib.request; urllib.request.urlretrieve('https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/$file','download')" && \
    echo "$sum  download" | sha256sum -c - && \
    tar -xzf download gitleaks && rm download && chmod 755 gitleaks


FROM python:3.12-slim AS security-trivy
ARG TARGETARCH
WORKDIR /opt
RUN case "$TARGETARCH" in amd64) file=trivy_0.77.0_Linux-64bit.tar.gz; sum=c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6;; arm64) file=trivy_0.77.0_Linux-ARM64.tar.gz; sum=fd74c0251b136a68532f1cdbe38c3a52c2da1b4f11b0b81f643babfbc36ca595;; *) exit 1;; esac && \
    python -c "import urllib.request; urllib.request.urlretrieve('https://github.com/aquasecurity/trivy/releases/download/v0.77.0/$file','download')" && \
    echo "$sum  download" | sha256sum -c - && \
    tar -xzf download trivy && rm download && chmod 755 trivy


FROM python:3.12-slim AS security-osv
ARG TARGETARCH
WORKDIR /opt
RUN case "$TARGETARCH" in amd64) file=osv-scanner_linux_amd64; sum=8ef2f8645e489d8801cfa658c6e7baca2a51e8972170a09e80bedd4ccb768494;; arm64) file=osv-scanner_linux_arm64; sum=ec0fa80a543d7d932b9dbc2e8dab5ccf683a10ca236dde51070509bb04a43f63;; *) exit 1;; esac && \
    python -c "import urllib.request; urllib.request.urlretrieve('https://github.com/google/osv-scanner/releases/download/v2.8.0/$file','download')" && \
    echo "$sum  download" | sha256sum -c - && \
    mv download osv && chmod 755 osv
ENV OSV_SCANNER_LOCAL_DB_CACHE_DIRECTORY=/opt/data
ARG VVPOST_DB_WEEK
COPY tools/audit/fetch.py /opt/fetch.py
RUN python3 -I /opt/fetch.py


FROM base AS kit-sim
COPY --from=security-gitleaks /opt/gitleaks /opt/gitleaks
COPY --from=security-trivy /opt/trivy /opt/trivy
COPY --from=security-osv /opt/osv /opt/osv
COPY --from=security-osv /opt/data /opt/data
COPY --from=security-osv /opt/db-date /opt/db-date
COPY tools/audit/runner.py /opt/vv-security/runner.py
USER root
COPY tools/check.py /opt/vv-security/check.py
COPY kits/security/kit.json /opt/vvbuilder-kits/security/kit.json
COPY --chmod=755 kits/security/vv-security /usr/local/bin/vv-security
USER worker
FROM base AS kit-nao
FROM kit-${KIT:-nao}
