FROM python:3.12-slim
RUN pip install --no-cache-dir "mcp>=1.30,<2" && useradd -m -u 10001 hub
COPY --chown=hub hub.py /opt/hub/hub.py
USER hub
EXPOSE 8080 8081 8082
CMD ["python", "-I", "/opt/hub/hub.py"]
