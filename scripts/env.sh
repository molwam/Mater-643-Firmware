# shellcheck shell=bash
# Von der Projektroot aus: source scripts/env.sh
# Setzt PYTHONPATH und GUITAR_ROUTER_DB; aktiviert .venv falls vorhanden.

_guitar_router_root="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.." && pwd)"
export PYTHONPATH="$_guitar_router_root"
export GUITAR_ROUTER_DB="${GUITAR_ROUTER_DB:-$_guitar_router_root/data/state.db}"

if [[ -f "$_guitar_router_root/.venv/bin/activate" ]]; then
  # shellcheck source=/dev/null
  source "$_guitar_router_root/.venv/bin/activate"
fi

unset _guitar_router_root
