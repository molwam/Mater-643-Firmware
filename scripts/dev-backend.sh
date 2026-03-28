#!/usr/bin/env bash
# Startet Daemon + FastAPI-API (lokale Entwicklung).
# Nutzung: ./scripts/dev-backend.sh
# Optional: SIMULATE_JACKS=1 ./scripts/dev-backend.sh
# Optional: PORT=8080 ./scripts/dev-backend.sh

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ -f "$ROOT/.venv/bin/activate" ]]; then
  # shellcheck source=/dev/null
  source "$ROOT/.venv/bin/activate"
fi

export PYTHONPATH="$ROOT"
export GUITAR_ROUTER_DB="${GUITAR_ROUTER_DB:-$ROOT/data/state.db}"

# Bevorzugt Projekt-venv (auch wenn die Shell nicht aktiviert wurde)
if [[ -x "$ROOT/.venv/bin/python" ]]; then
  PY="$ROOT/.venv/bin/python"
elif [[ -n "${PYTHON:-}" ]]; then
  PY="$PYTHON"
else
  PY="python3"
fi

if ! "$PY" -c "import uvicorn" 2>/dev/null; then
  echo "Fehler: uvicorn fehlt für $PY" >&2
  if [[ "$PY" == "$ROOT/.venv/bin/python" ]] && [[ ! -x "$ROOT/.venv/bin/pip" ]]; then
    echo "Das venv wirkt unvollständig (z. B. ohne pip). Entfernen und neu anlegen, nachdem venv installiert ist:" >&2
    echo "  sudo apt install python3-venv   # oder python3.13-venv laut Python-Version" >&2
    echo "  rm -rf .venv && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt" >&2
  else
    echo "Einmalig im Projektroot:" >&2
    echo "  python3 -m venv .venv" >&2
    echo "  .venv/bin/pip install -r requirements.txt" >&2
  fi
  exit 1
fi

DAEMON_PID=""
cleanup() {
  if [[ -n "${DAEMON_PID:-}" ]] && kill -0 "$DAEMON_PID" 2>/dev/null; then
    kill "$DAEMON_PID" 2>/dev/null || true
    wait "$DAEMON_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

if [[ "${SIMULATE_JACKS:-0}" == "1" ]]; then
  echo "Daemon startet (simulierte Buchsen)…"
  DAEMON_SIMULATE_JACKS=1 "$PY" "$ROOT/daemon/main.py" &
else
  echo "Daemon startet…"
  "$PY" "$ROOT/daemon/main.py" &
fi
DAEMON_PID=$!

echo "API: http://127.0.0.1:${PORT:-8000}  (Docs: /docs)"
echo "Strg+C beendet Daemon und API."
echo ""

exec "$PY" -m uvicorn api.main:app --reload --host 0.0.0.0 --port "${PORT:-8000}"
