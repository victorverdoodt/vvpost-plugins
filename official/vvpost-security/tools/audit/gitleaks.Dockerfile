FROM python:3.12-slim
ARG TARGETARCH
WORKDIR /opt
RUN case "$TARGETARCH" in amd64) file=gitleaks_8.30.1_linux_x64.tar.gz; sum=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb;; arm64) file=gitleaks_8.30.1_linux_arm64.tar.gz; sum=e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080;; *) exit 1;; esac && \
    python -c "import urllib.request; urllib.request.urlretrieve('https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/$file','download')" && \
    echo "$sum  download" | sha256sum -c - && \
    tar -xzf download gitleaks && rm download && chmod 755 gitleaks
COPY runner.py /opt/runner.py
