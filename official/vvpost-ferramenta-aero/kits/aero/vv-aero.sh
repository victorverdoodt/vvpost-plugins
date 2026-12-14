#!/bin/sh
# vv-aero no Python da camada (/opt/vv-aero/venv), isolado do Python do worker.
export MPLCONFIGDIR="${MPLCONFIGDIR:-/tmp/vv-aero-matplotlib}"
exec /opt/vv-aero/venv/bin/python -I /opt/vv-aero/vv-aero "$@"
