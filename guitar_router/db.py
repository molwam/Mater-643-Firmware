"""Shared database helpers for API and daemon."""

from __future__ import annotations

import json
import os
import sqlite3
from pathlib import Path

from guitar_router.models import (
    MAX_AMPS,
    MAX_CHANNELS,
    MAX_EXT_FX_LOOPS,
    MAX_GUITAR_INPUTS,
    MAX_SPEAKERS,
    AmpSlot,
    ChannelConfig,
    DeviceKind,
    DeviceState,
    ExtFxLoopSlot,
    GuitarInput,
    Jack,
    JackType,
    SpeakerSlot,
    all_jacks,
    amp_has_fx_loop,
    jack_id,
)

DEFAULT_DB_PATH = Path(
    os.environ.get("GUITAR_ROUTER_DB", "/var/lib/guitar-router/state.db")
)

DEFAULT_TOLERANCE_PERCENT = 0.0


def schema_path() -> Path:
    return Path(__file__).resolve().parent.parent / "schema.sql"


def connect(db_path: Path | None = None) -> sqlite3.Connection:
    path = db_path or DEFAULT_DB_PATH
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db(conn: sqlite3.Connection) -> None:
    """Create tables and seed all device slots + jacks."""
    with open(schema_path(), encoding="utf-8") as f:
        conn.executescript(f.read())

    # Seed device slots
    for i in range(MAX_AMPS):
        conn.execute("INSERT OR IGNORE INTO amp (slot) VALUES (?)", (i,))
    for i in range(MAX_SPEAKERS):
        conn.execute("INSERT OR IGNORE INTO speaker (slot) VALUES (?)", (i,))
    for i in range(MAX_EXT_FX_LOOPS):
        conn.execute("INSERT OR IGNORE INTO ext_fx_loop (slot) VALUES (?)", (i,))
    for i in range(MAX_GUITAR_INPUTS):
        conn.execute("INSERT OR IGNORE INTO guitar_input (slot) VALUES (?)", (i,))

    # Seed jacks (34 total)
    for j in all_jacks():
        conn.execute(
            "INSERT OR IGNORE INTO jack (id, device_kind, device_slot, jack_type, plugged) "
            "VALUES (?, ?, ?, ?, 0)",
            (j.id, j.device_kind.value, j.device_slot, j.jack_type.value),
        )

    # Seed channels
    for i in range(MAX_CHANNELS):
        conn.execute("INSERT OR IGNORE INTO channel (id) VALUES (?)", (i,))

    # Default settings
    conn.execute(
        "INSERT OR IGNORE INTO setting (key, value) VALUES ('tolerance_percent', ?)",
        (str(DEFAULT_TOLERANCE_PERCENT),),
    )

    conn.commit()


# ---------------------------------------------------------------------------
# Read helpers: DB rows -> domain models
# ---------------------------------------------------------------------------

def load_device_state(conn: sqlite3.Connection) -> DeviceState:
    jacks = _load_jacks(conn)

    amps: list[AmpSlot] = []
    for row in conn.execute("SELECT slot, name, ohm_class, ohm_confirmed, power_mode FROM amp ORDER BY slot"):
        a = AmpSlot(
            slot=row["slot"],
            name=row["name"],
            ohm_class=row["ohm_class"],
            ohm_confirmed=bool(row["ohm_confirmed"]),
            power_mode=row["power_mode"],
            has_fx_loop=amp_has_fx_loop(jacks, row["slot"]),
        )
        amps.append(a)

    speakers: list[SpeakerSlot] = []
    for row in conn.execute("SELECT slot, name, ohm_class, ohm_confirmed FROM speaker ORDER BY slot"):
        speakers.append(SpeakerSlot(
            slot=row["slot"], name=row["name"],
            ohm_class=row["ohm_class"], ohm_confirmed=bool(row["ohm_confirmed"]),
        ))

    ext_fx: list[ExtFxLoopSlot] = []
    for row in conn.execute("SELECT slot, name FROM ext_fx_loop ORDER BY slot"):
        ext_fx.append(ExtFxLoopSlot(slot=row["slot"], name=row["name"]))

    guitars: list[GuitarInput] = []
    for row in conn.execute("SELECT slot, name FROM guitar_input ORDER BY slot"):
        guitars.append(GuitarInput(slot=row["slot"], name=row["name"]))

    channels = _load_channels(conn)

    tol_row = conn.execute("SELECT value FROM setting WHERE key = 'tolerance_percent'").fetchone()
    tolerance = float(tol_row["value"]) if tol_row else DEFAULT_TOLERANCE_PERCENT

    return DeviceState(
        amps=amps,
        speakers=speakers,
        ext_fx_loops=ext_fx,
        guitar_inputs=guitars,
        jacks=jacks,
        channels=channels,
        tolerance_percent=tolerance,
    )


def _load_jacks(conn: sqlite3.Connection) -> list[Jack]:
    jacks: list[Jack] = []
    for row in conn.execute("SELECT id, device_kind, device_slot, jack_type, plugged FROM jack ORDER BY id"):
        jacks.append(Jack(
            id=row["id"],
            device_kind=DeviceKind(row["device_kind"]),
            device_slot=row["device_slot"],
            jack_type=JackType(row["jack_type"]),
            plugged=bool(row["plugged"]),
        ))
    return jacks


def _load_channels(conn: sqlite3.Connection) -> list[ChannelConfig]:
    channels: list[ChannelConfig] = []
    for row in conn.execute(
        "SELECT id, enabled, guitar_input_slot, preamp_amp_slot, "
        "ext_fx_loop_slot, poweramp_amp_slot FROM channel ORDER BY id"
    ):
        spk_rows = conn.execute(
            "SELECT speaker_slot FROM channel_speaker WHERE channel_id = ? ORDER BY speaker_slot",
            (row["id"],),
        ).fetchall()
        channels.append(ChannelConfig(
            id=row["id"],
            enabled=bool(row["enabled"]),
            guitar_input_slot=row["guitar_input_slot"],
            preamp_amp_slot=row["preamp_amp_slot"],
            ext_fx_loop_slot=row["ext_fx_loop_slot"],
            poweramp_amp_slot=row["poweramp_amp_slot"],
            speaker_slots=[r["speaker_slot"] for r in spk_rows],
        ))
    return channels


# ---------------------------------------------------------------------------
# Write helpers
# ---------------------------------------------------------------------------

def _write_channel_row(conn: sqlite3.Connection, ch: ChannelConfig) -> None:
    conn.execute(
        "UPDATE channel SET enabled=?, guitar_input_slot=?, preamp_amp_slot=?, "
        "ext_fx_loop_slot=?, poweramp_amp_slot=? WHERE id=?",
        (int(ch.enabled), ch.guitar_input_slot, ch.preamp_amp_slot,
         ch.ext_fx_loop_slot, ch.poweramp_amp_slot, ch.id),
    )
    conn.execute("DELETE FROM channel_speaker WHERE channel_id=?", (ch.id,))
    for ss in ch.speaker_slots:
        conn.execute(
            "INSERT INTO channel_speaker (channel_id, speaker_slot) VALUES (?, ?)",
            (ch.id, ss),
        )


def save_channel(conn: sqlite3.Connection, ch: ChannelConfig) -> None:
    _write_channel_row(conn, ch)
    conn.commit()


def save_channels(conn: sqlite3.Connection, *channels: ChannelConfig) -> None:
    """Persist multiple channels in one transaction (atomic swap)."""
    for ch in channels:
        _write_channel_row(conn, ch)
    conn.commit()


def snapshot_for_api(state: DeviceState) -> dict:
    """Serialize the full device state for JSON API / WebSocket."""
    return {
        "amps": [
            {
                "slot": a.slot, "name": a.name, "ohm_class": a.ohm_class,
                "ohm_confirmed": a.ohm_confirmed, "power_mode": a.power_mode,
                "has_fx_loop": a.has_fx_loop,
            }
            for a in state.amps
        ],
        "speakers": [
            {
                "slot": s.slot, "name": s.name, "ohm_class": s.ohm_class,
                "ohm_confirmed": s.ohm_confirmed,
            }
            for s in state.speakers
        ],
        "ext_fx_loops": [
            {"slot": e.slot, "name": e.name}
            for e in state.ext_fx_loops
        ],
        "guitar_inputs": [
            {"slot": g.slot, "name": g.name}
            for g in state.guitar_inputs
        ],
        "jacks": [
            {
                "id": j.id, "device_kind": j.device_kind.value,
                "device_slot": j.device_slot, "jack_type": j.jack_type.value,
                "plugged": j.plugged,
            }
            for j in state.jacks
        ],
        "channels": [
            {
                "id": ch.id, "enabled": ch.enabled,
                "guitar_input_slot": ch.guitar_input_slot,
                "preamp_amp_slot": ch.preamp_amp_slot,
                "ext_fx_loop_slot": ch.ext_fx_loop_slot,
                "poweramp_amp_slot": ch.poweramp_amp_slot,
                "speaker_slots": ch.speaker_slots,
            }
            for ch in state.channels
        ],
        "tolerance_percent": state.tolerance_percent,
    }
