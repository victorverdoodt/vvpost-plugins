#!/bin/sh
# vv-corte no Python da camada (/opt/vv-corte/venv), isolado do Python do worker.
export MPLCONFIGDIR="${MPLCONFIGDIR:-/tmp/vv-corte-matplotlib}"
exec /opt/vv-corte/venv/bin/python -I /opt/vv-corte/vv-corte "$@"
