FROM python:3.12-slim
ARG TARGETARCH
WORKDIR /opt
RUN case "$TARGETARCH" in amd64) file=trivy_0.77.0_Linux-64bit.tar.gz; sum=c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6;; arm64) file=trivy_0.77.0_Linux-ARM64.tar.gz; sum=fd74c0251b136a68532f1cdbe38c3a52c2da1b4f11b0b81f643babfbc36ca595;; *) exit 1;; esac && \
    python -c "import urllib.request; urllib.request.urlretrieve('https://github.com/aquasecurity/trivy/releases/download/v0.77.0/$file','download')" && \
    echo "$sum  download" | sha256sum -c - && \
    tar -xzf download trivy && rm download && chmod 755 trivy
COPY runner.py /opt/runner.py
