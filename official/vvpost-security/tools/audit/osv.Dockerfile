FROM python:3.12-slim
ARG TARGETARCH
WORKDIR /opt
RUN case "$TARGETARCH" in amd64) file=osv-scanner_linux_amd64; sum=8ef2f8645e489d8801cfa658c6e7baca2a51e8972170a09e80bedd4ccb768494;; arm64) file=osv-scanner_linux_arm64; sum=ec0fa80a543d7d932b9dbc2e8dab5ccf683a10ca236dde51070509bb04a43f63;; *) exit 1;; esac && \
    python -c "import urllib.request; urllib.request.urlretrieve('https://github.com/google/osv-scanner/releases/download/v2.8.0/$file','download')" && \
    echo "$sum  download" | sha256sum -c - && \
    mv download osv && chmod 755 osv
ENV OSV_SCANNER_LOCAL_DB_CACHE_DIRECTORY=/opt/data
ARG VVPOST_DB_WEEK
COPY fetch.py /opt/fetch.py
RUN python3 -I /opt/fetch.py
COPY runner.py /opt/runner.py
