#!/bin/bash
# Makes a fresh Linux machine ready to build, draw and playtest the classics.
# What is there already is left alone, so it can be run again.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d node_modules ] || npm ci --no-audit --no-fund
# Blender, as a Python package, for blender/run.
venv=${XDG_CACHE_HOME:-$HOME/.cache}/classics-blender
if ! "$venv/bin/python" -c 'import bpy, PIL, numpy' 2> /dev/null; then
  uv venv --quiet --python 3.11 --clear "$venv"
  uv pip install --quiet --python "$venv" bpy==4.5.18 pillow numpy --extra-index-url https://download.blender.org/pypi/
fi
# The local host, and the database it needs, for tools/online.mjs: only with a checkout of the platform.
fleet=$(realpath -m "${FLEET:-../../../fleet}")
if [ -d "$fleet" ]; then
  if ! psql postgresql://af:af@127.0.0.1:5432/postgres -qc 'select 1' > /dev/null 2>&1; then
    service postgresql start > /dev/null
    until su postgres -c 'pg_isready -q'; do sleep 1; done
    su postgres -c "psql -qc \"create role af login superuser password 'af'\""
  fi
  (cd "$fleet" && npm ci --no-audit --no-fund && npm run build > /dev/null && cargo build --quiet --bin afhost --bin af)
fi
echo ready
