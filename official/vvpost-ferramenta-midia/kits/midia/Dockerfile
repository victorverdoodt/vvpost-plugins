# Ferramenta Mídia: uma camada por cima da imagem do worker do community, como um plugin (manifesto em kit.json, que o
# worker lê de /opt/vvbuilder-kits/midia/kit.json; worker/vvbuilder_worker/kits.py no community).
#   build context: a pasta do plugin (a que contém kits/); contexto extra "base" (a imagem de baixo: o worker, ou o kit
#   anterior).
# KIT=sim monta a camada; vazio ou nao devolve a base como veio.
ARG KIT=nao

FROM base AS kit-sim
USER root
# Ferramenta Mídia (sem domínio: mede, lê e narra; o MCP midia do worker a usa quando ela está na imagem):
#   ffmpeg/ffprobe                      converter, cortar e medir vídeo e áudio
#   tesseract (por, eng)                o texto na tela (OCR), para o gate e o agente conferirem o que aparece
#   faster-whisper (small, CPU)         a transcrição da fala, offline (vv-transcrever)
#   Piper + voz pt-BR                   narração sintética, offline (vv-falar)
#   Pillow, NumPy, SciPy, OpenCV        análise de quadros e áudio em Python (/opt/video/bin/python)
# Os caminhos em /opt/video são os do antigo kit de vídeo, para os projetos que já os usam continuarem iguais.
# PyAV abaixo da 17: o faster-whisper 1.2.0 abre o áudio com av.open(..., metadata_errors=...), que a 17 tirou (a
# transcrição quebrava com TypeError; a conferência abaixo pega isso).
ARG FASTER_WHISPER_VERSION=1.2.0
ARG PIPER_VERSION=1.3.0
ARG PIPER_VOZ=pt_BR-faber-medium
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates python3 python3-venv \
      ffmpeg tesseract-ocr tesseract-ocr-por tesseract-ocr-eng \
 && rm -rf /var/lib/apt/lists/* \
 && python3 -m venv /opt/video \
 && /opt/video/bin/pip install --no-cache-dir "faster-whisper==${FASTER_WHISPER_VERSION}" "av<17" requests "piper-tts==${PIPER_VERSION}" \
      pillow numpy scipy opencv-python-headless \
 && /opt/video/bin/python -c "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu', compute_type='int8', download_root='/opt/video/whisper')" \
 && mkdir -p /opt/video/vozes && cd /opt/video/vozes \
 && base="https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/$(echo ${PIPER_VOZ} | cut -d- -f2)/$(echo ${PIPER_VOZ} | cut -d- -f3)" \
 && curl -fsSL -o ${PIPER_VOZ}.onnx "${base}/${PIPER_VOZ}.onnx" && curl -fsSL -o ${PIPER_VOZ}.onnx.json "${base}/${PIPER_VOZ}.onnx.json" \
 && rm -rf /root/.cache && chmod -R a+rX /opt/video
COPY kits/midia/vv-transcrever kits/midia/vv-falar /usr/local/bin/
# Conferência na montagem: uma fala curta e a transcrição dela, o ffprobe e o tesseract.
RUN chmod +x /usr/local/bin/vv-transcrever /usr/local/bin/vv-falar \
 && echo "teste de narração" | vv-falar --saida /tmp/t.wav && test -s /tmp/t.wav \
 && vv-transcrever --idioma pt /tmp/t.wav | tail -1 | grep -q "trecho" \
 && ffprobe -v error -show_entries format=duration -of csv=p=0 /tmp/t.wav | grep -q '[0-9]' \
 && tesseract --list-langs 2>&1 | grep -q '^por$' \
 && rm /tmp/t.wav
ENV VV_PIPER_VOZ=${PIPER_VOZ}
COPY kits/midia/kit.json /opt/vvbuilder-kits/midia/kit.json
USER worker

FROM base AS kit-nao

FROM kit-${KIT:-nao}
