#!/bin/sh
# Os testes da ferramenta re contra o worker do vvbuilder-community (o motor que importa a extensão). Com
# VVBUILDER_COMMUNITY=<pasta do checkout>, usa esse; senão, baixa a main (ou VVBUILDER_COMMUNITY_REF) numa pasta temporária.
set -eu
aqui=$(cd "$(dirname "$0")/.." && pwd)
if [ -z "${VVBUILDER_COMMUNITY:-}" ]; then
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  git clone -q --depth 1 --branch "${VVBUILDER_COMMUNITY_REF:-main}" https://github.com/victorverdoodt/vvbuilder-community "$tmp/c"
  VVBUILDER_COMMUNITY="$tmp/c"
fi
cd "$aqui"
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$VVBUILDER_COMMUNITY/worker:$aqui/kits/re/python:$aqui/tests" python3 -m unittest discover -s tests -t tests
