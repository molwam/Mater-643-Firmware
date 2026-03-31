# Mater-643-Firmware

## Guitar Router (API + Daemon + SQLite)

Zwei Python-Prozesse teilen sich eine **SQLite-Datenbank** (WAL-Modus):

| Komponente                    | Rolle                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------ |
| **API** (`api/main.py`)       | FastAPI: REST, WebSocket, schreibt `relay_channel.desired`, Presets            |
| **Daemon** (`daemon/main.py`) | Liest `desired`, setzt Hardware, schreibt `applied`; aktualisiert `jack_input` |

Das **Frontend** ([Vite+](https://viteplus.dev) + React, **pnpm**) spricht nur mit der API. Lokal steuert das CLI **`vp`** (global: Install über [vite.plus](https://vite.plus)); im Projekt liegt **`vite-plus`** als Dev-Dependency, die Scripts rufen `vp` auf.

## Verzeichnis

- `schema.sql` – Tabellen (Relays, Jacks, Presets)
- `guitar_router/` – gemeinsame DB-Hilfen
- `api/` – Webserver
- `daemon/` – Hardware-Schleife (derzeit Stub)
- `frontend/` – React-UI

## Lokales Setup

```bash
cd /home/ben/Workplace/guitar-router
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export PYTHONPATH="$(pwd)"
export GUITAR_ROUTER_DB="$(pwd)/data/state.db"
```

### Debian / Ubuntu: `ensurepip is not available`

Dann fehlt das passende venv-Paket zur installierten Python-Version. Beispiel für Python 3.13:

```bash
sudo apt update
sudo apt install python3.13-venv
```

Danach ein evtl. kaputtes halbfertiges venv entfernen und neu anlegen:

```bash
rm -rf .venv
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

Welches Paket nötig ist, sagt `python3 -m venv .venv` in der Fehlermeldung (z. B. `python3.12-venv`).

### Backend per Skript (Daemon + API)

Nutzt automatisch **`./.venv/bin/python`**, sobald ein venv existiert (nicht nur System-`python3`). Dependencies einmalig: `pip install -r requirements.txt` im venv.

```bash
./scripts/dev-backend.sh
```

Simulierte Buchsen: `SIMULATE_JACKS=1 ./scripts/dev-backend.sh`. Anderer Port: `PORT=8080 ./scripts/dev-backend.sh`.

Nur Umgebungsvariablen und ggf. venv (für manuelle Befehle): `source scripts/env.sh`

---

Terminal 1 – Daemon:

```bash
source .venv/bin/activate
export PYTHONPATH="$(pwd)"
export GUITAR_ROUTER_DB="$(pwd)/data/state.db"
python daemon/main.py
```

Optional zum Testen ohne Sensoren: zufällige Jack-Zustände simulieren:

```bash
DAEMON_SIMULATE_JACKS=1 python daemon/main.py
```

Terminal 2 – API:

```bash
source .venv/bin/activate
export PYTHONPATH="$(pwd)"
export GUITAR_ROUTER_DB="$(pwd)/data/state.db"
uvicorn api.main:app --reload --host 0.0.0.0 --port 8000
```

Terminal 3 – Frontend:

```bash
cd frontend
corepack enable   # optional: pinnt pnpm über packageManager in package.json
pnpm install
pnpm dev            # = vp dev (Vite+)
pnpm check          # Typecheck (tsc), zuverlässig unter allen Node-Versionen
pnpm check:vp       # optional: voller Vite+-Check (Fmt/Lint/Types) — braucht oft Node 22+ oder globales `vp`
```

Optional: [Vite+ CLI `vp`](https://viteplus.dev/guide) global installieren (`curl -fsSL https://vite.plus | bash`), dann im Projekt auch `vp dev` / `vp build` / `vp check` direkt nutzen. Details und Migration: [viteplus.dev](https://viteplus.dev).

Falls `corepack enable` an Rechten scheitert: `npm install -g pnpm` oder einmalig `npx pnpm@9 install` / `npx pnpm dev`.

Vite-Proxy ist auf `http://localhost:8000` eingestellt (`/api`, `/ws`).

## Umgebungsvariablen

| Variable                                 | Bedeutung                                                          |
| ---------------------------------------- | ------------------------------------------------------------------ |
| `GUITAR_ROUTER_DB`                       | Pfad zur SQLite-Datei (Default: `/var/lib/guitar-router/state.db`) |
| `GUITAR_ROUTER_NUM_RELAYS` / `NUM_JACKS` | Anzahl Zeilen beim Init (Default 8)                                |
| `CORS_ORIGINS`                           | Komma-getrennt, Default `http://localhost:5173`                    |
| `DAEMON_POLL_INTERVAL`                   | Sekunden zwischen Daemon-Zyklen (Default `0.05`)                   |
| `DAEMON_SIMULATE_JACKS`                  | `1` = Demo-Zufallswerte für Buchsen                                |

## REST (Auszug)

- `GET /api/state` – Relays (`desired`/`applied`) + Jacks (`plugged`)
- `PATCH /api/relays/{id}` – Body `{"desired": 0|1}`
- `GET/POST /api/presets`, `POST /api/presets/{id}/apply`
- `WS /ws` – initiale State-Message + Push bei DB-Änderungen (Polling 250 ms in der API)

## Produktion (Raspberry Pi)

- User `guitar-router` anlegen, Datenverzeichnis `/var/lib/guitar-router/` mit passenden Rechten.
- Zwei **systemd**-Units: `guitar-router-daemon.service`, `guitar-router-api.service` (nach `network-online.target`).
- Frontend bauen (`pnpm build` = `vp build` im Ordner `frontend/`) und entweder von der API aus `StaticFiles` mounten oder nginx.
- Chromium Kiosk auf `http://127.0.0.1:8000` (oder nginx).

## Nächste Schritte (Hardware)

Ersetze `HardwareStub` in `daemon/main.py` durch echte I2C-/GPIO-Zugriffe (`smbus2`, `lgpio`), Mapping `relay_channel.id` → MCP23017-Pin.
