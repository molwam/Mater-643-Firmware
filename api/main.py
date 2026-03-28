"""
HTTP + WebSocket API.
Writes device config and channel desired state; does not touch hardware.
The daemon reads from the same DB and applies changes.
"""

from __future__ import annotations

import asyncio
import json
import os
import sqlite3
from contextlib import asynccontextmanager
from dataclasses import replace
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from guitar_router.db import (
    DEFAULT_DB_PATH,
    connect,
    init_db,
    load_device_state,
    save_channel,
    save_channels,
    snapshot_for_api,
)
from guitar_router.auto_config import find_first_valid_channel_config
from guitar_router.models import ChannelConfig, amp_has_fx_loop
from guitar_router.validation import validate_all_channels

DB_PATH = Path(os.environ.get("GUITAR_ROUTER_DB", str(DEFAULT_DB_PATH)))


# ---------------------------------------------------------------------------
# Pydantic request bodies
# ---------------------------------------------------------------------------

class DevicePatchBody(BaseModel):
    name: str | None = None
    ohm_class: int | None = Field(None, ge=4, le=16)
    ohm_confirmed: bool | None = None


class PowerModePatchBody(BaseModel):
    power_mode: str = Field(..., pattern="^(auto|forced_on)$")


class ChannelPutBody(BaseModel):
    enabled: bool = False
    guitar_input_slot: int | None = None
    preamp_amp_slot: int | None = None
    ext_fx_loop_slot: int | None = None
    poweramp_amp_slot: int | None = None
    speaker_slots: list[int] = Field(default_factory=list)


class SwapAmpRoleBody(BaseModel):
    mine_channel_id: int = Field(..., ge=0, le=2)
    other_channel_id: int = Field(..., ge=0, le=2)
    role: str = Field(..., pattern="^(preamp|poweramp)$")
    selected_amp_slot: int = Field(..., ge=0, le=5)
    # True when the requesting UI uses a single "Amp" control (same amp for pre+power when FX loop exists).
    mine_unified: bool = False


class SwapExtFxLoopBody(BaseModel):
    mine_channel_id: int = Field(..., ge=0, le=2)
    other_channel_id: int = Field(..., ge=0, le=2)
    selected_ext_fx_loop_slot: int = Field(..., ge=0, le=1)


class PresetCreateBody(BaseModel):
    name: str = Field(..., min_length=1)


class TolerancePatchBody(BaseModel):
    tolerance_percent: float = Field(..., ge=0, le=100)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _get_state(conn: sqlite3.Connection) -> dict:
    return snapshot_for_api(load_device_state(conn))


def _fingerprint(state_dict: dict) -> str:
    return json.dumps(state_dict, sort_keys=True)


# ---------------------------------------------------------------------------
# Lifespan: init DB + background WS broadcaster
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    conn = connect(DB_PATH)
    init_db(conn)
    conn.close()

    app.state.ws_clients: set[WebSocket] = set()
    app.state.last_fp: str | None = None

    async def poll_and_broadcast():
        while True:
            try:
                c = connect(DB_PATH)
                try:
                    snap = _get_state(c)
                    fp = _fingerprint(snap)
                    if fp != app.state.last_fp:
                        app.state.last_fp = fp
                        msg = json.dumps({"type": "state", "payload": snap})
                        dead: list[WebSocket] = []
                        for ws in list(app.state.ws_clients):
                            try:
                                await ws.send_text(msg)
                            except Exception:
                                dead.append(ws)
                        for ws in dead:
                            app.state.ws_clients.discard(ws)
                finally:
                    c.close()
            except Exception:
                pass
            await asyncio.sleep(0.25)

    task = asyncio.create_task(poll_and_broadcast())
    yield
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


app = FastAPI(title="Guitar Router API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("CORS_ORIGINS", "http://localhost:5173").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/state")
def get_state():
    conn = connect(DB_PATH)
    try:
        return _get_state(conn)
    finally:
        conn.close()


# --- Devices ---

_DEVICE_TABLES = {"amp", "speaker", "ext_fx_loop", "guitar_input"}


@app.patch("/api/devices/{kind}/{slot}")
def patch_device(kind: str, slot: int, body: DevicePatchBody):
    if kind not in _DEVICE_TABLES:
        raise HTTPException(400, f"Unknown device kind: {kind}")

    conn = connect(DB_PATH)
    try:
        row = conn.execute(f"SELECT * FROM [{kind}] WHERE slot = ?", (slot,)).fetchone()
        if not row:
            raise HTTPException(404, f"{kind} slot {slot} not found")

        updates: list[str] = []
        params: list[Any] = []

        if body.name is not None:
            updates.append("name = ?")
            params.append(body.name)

        if kind in ("amp", "speaker"):
            if body.ohm_class is not None:
                if body.ohm_class not in (4, 8, 16):
                    raise HTTPException(422, "ohm_class must be 4, 8, or 16")
                updates.append("ohm_class = ?")
                params.append(body.ohm_class)
            if body.ohm_confirmed is not None:
                updates.append("ohm_confirmed = ?")
                params.append(int(body.ohm_confirmed))

        if not updates:
            raise HTTPException(422, "Nothing to update")

        params.append(slot)
        conn.execute(f"UPDATE [{kind}] SET {', '.join(updates)} WHERE slot = ?", params)
        conn.commit()
        return {"ok": True, "state": _get_state(conn)}
    finally:
        conn.close()


@app.patch("/api/devices/amp/{slot}/power-mode")
def patch_amp_power_mode(slot: int, body: PowerModePatchBody):
    conn = connect(DB_PATH)
    try:
        cur = conn.execute(
            "UPDATE amp SET power_mode = ? WHERE slot = ?",
            (body.power_mode, slot),
        )
        if cur.rowcount == 0:
            raise HTTPException(404, f"Amp slot {slot} not found")
        conn.commit()
        return {"ok": True, "state": _get_state(conn)}
    finally:
        conn.close()


# --- Channels ---

@app.put("/api/channels/{channel_id}")
def put_channel(channel_id: int, body: ChannelPutBody):
    if channel_id not in (0, 1, 2):
        raise HTTPException(400, "Channel id must be 0, 1, or 2")

    conn = connect(DB_PATH)
    try:
        ch = ChannelConfig(
            id=channel_id,
            enabled=body.enabled,
            guitar_input_slot=body.guitar_input_slot,
            preamp_amp_slot=body.preamp_amp_slot,
            ext_fx_loop_slot=body.ext_fx_loop_slot,
            poweramp_amp_slot=body.poweramp_amp_slot,
            speaker_slots=body.speaker_slots,
        )

        # Validate against full state (with this channel replaced)
        state = load_device_state(conn)
        state.channels = [c if c.id != channel_id else ch for c in state.channels]
        errors = validate_all_channels(state)

        if errors:
            raise HTTPException(422, detail=[
                {"channel_id": e.channel_id, "code": e.code, "message": e.message}
                for e in errors
            ])

        save_channel(conn, ch)
        return {"ok": True, "state": snapshot_for_api(state)}
    finally:
        conn.close()


@app.post("/api/channels/swap-amp-role")
def post_swap_amp_role(body: SwapAmpRoleBody):
    """
    Atomically swap preamp or poweramp amp slots between two channels.
    Validates the full device state once, then persists both channels in one transaction.
    """
    if body.mine_channel_id == body.other_channel_id:
        raise HTTPException(
            status_code=400,
            detail="mine_channel_id and other_channel_id must differ",
        )

    conn = connect(DB_PATH)
    try:
        state = load_device_state(conn)
        mine = next(
            (c for c in state.channels if c.id == body.mine_channel_id),
            None,
        )
        other = next(
            (c for c in state.channels if c.id == body.other_channel_id),
            None,
        )
        if mine is None or other is None:
            raise HTTPException(status_code=404, detail="Channel not found")

        if body.role == "preamp":
            if other.preamp_amp_slot != body.selected_amp_slot:
                raise HTTPException(
                    status_code=409,
                    detail="Other channel does not use this preamp slot",
                )
            old_mine_pre = mine.preamp_amp_slot
            old_mine_pow = mine.poweramp_amp_slot
            mine_new = replace(mine, preamp_amp_slot=body.selected_amp_slot)
            # If the other channel used the same amp as both preamp and poweramp, it must release both roles.
            if (
                other.preamp_amp_slot is not None
                and other.poweramp_amp_slot is not None
                and other.preamp_amp_slot == other.poweramp_amp_slot == body.selected_amp_slot
            ):
                other_new = replace(
                    other,
                    preamp_amp_slot=old_mine_pre,
                    poweramp_amp_slot=old_mine_pow,
                )
            else:
                other_new = replace(other, preamp_amp_slot=old_mine_pre)
        else:
            if other.poweramp_amp_slot != body.selected_amp_slot:
                raise HTTPException(
                    status_code=409,
                    detail="Other channel does not use this poweramp slot",
                )
            old_mine_pow = mine.poweramp_amp_slot
            old_mine_pre = mine.preamp_amp_slot
            if body.mine_unified:
                mine_pre = (
                    body.selected_amp_slot
                    if amp_has_fx_loop(state.jacks, body.selected_amp_slot)
                    else None
                )
                mine_new = replace(
                    mine,
                    poweramp_amp_slot=body.selected_amp_slot,
                    preamp_amp_slot=mine_pre,
                )
            else:
                mine_new = replace(mine, poweramp_amp_slot=body.selected_amp_slot)
            if (
                other.preamp_amp_slot is not None
                and other.poweramp_amp_slot is not None
                and other.preamp_amp_slot == other.poweramp_amp_slot == body.selected_amp_slot
            ):
                other_new = replace(
                    other,
                    poweramp_amp_slot=old_mine_pow,
                    preamp_amp_slot=old_mine_pre,
                )
            else:
                other_new = replace(other, poweramp_amp_slot=old_mine_pow)

        state.channels = [
            mine_new if c.id == mine.id else other_new if c.id == other.id else c
            for c in state.channels
        ]
        errors = validate_all_channels(state)
        if errors:
            raise HTTPException(
                status_code=422,
                detail=[
                    {"channel_id": e.channel_id, "code": e.code, "message": e.message}
                    for e in errors
                ],
            )

        save_channels(conn, mine_new, other_new)
        return {"ok": True, "state": _get_state(conn)}
    finally:
        conn.close()


@app.post("/api/channels/swap-ext-fx-loop")
def post_swap_ext_fx_loop(body: SwapExtFxLoopBody):
    """
    Atomically swap ext-fx-loop slots between two channels.
    Validates the full device state once, then persists both channels in one transaction.
    """
    if body.mine_channel_id == body.other_channel_id:
        raise HTTPException(
            status_code=400,
            detail="mine_channel_id and other_channel_id must differ",
        )

    conn = connect(DB_PATH)
    try:
        state = load_device_state(conn)
        mine = next((c for c in state.channels if c.id == body.mine_channel_id), None)
        other = next((c for c in state.channels if c.id == body.other_channel_id), None)
        if mine is None or other is None:
            raise HTTPException(status_code=404, detail="Channel not found")

        if other.ext_fx_loop_slot != body.selected_ext_fx_loop_slot:
            raise HTTPException(
                status_code=409,
                detail="Other channel does not use this Ext-FX-Loop slot",
            )

        old_mine = mine.ext_fx_loop_slot
        mine_new = replace(mine, ext_fx_loop_slot=body.selected_ext_fx_loop_slot)
        other_new = replace(other, ext_fx_loop_slot=old_mine)

        state.channels = [
            mine_new if c.id == mine.id else other_new if c.id == other.id else c
            for c in state.channels
        ]
        errors = validate_all_channels(state)
        if errors:
            raise HTTPException(
                status_code=422,
                detail=[
                    {"channel_id": e.channel_id, "code": e.code, "message": e.message}
                    for e in errors
                ],
            )

        save_channels(conn, mine_new, other_new)
        return {"ok": True, "state": _get_state(conn)}
    finally:
        conn.close()


@app.get("/api/channels/{channel_id}/auto-config-possible")
def get_auto_config_possible(channel_id: int):
    """
    True iff find_first_valid_channel_config would succeed — i.e. some valid enabled
    configuration exists for this channel given current hardware and other channels.
    """
    if channel_id not in (0, 1, 2):
        raise HTTPException(400, "Channel id must be 0, 1, or 2")

    conn = connect(DB_PATH)
    try:
        state = load_device_state(conn)
        ch = find_first_valid_channel_config(state, channel_id)
        return {"possible": ch is not None}
    finally:
        conn.close()


@app.post("/api/channels/{channel_id}/auto-config")
def post_channel_auto_config(channel_id: int):
    """
    Set first valid enabled configuration for this channel (prefer Preamp + Ext FX;
    poweramp prefers same slot as preamp). Used when the user activates a channel
    without a complete manual configuration.
    """
    if channel_id not in (0, 1, 2):
        raise HTTPException(400, "Channel id must be 0, 1, or 2")

    conn = connect(DB_PATH)
    try:
        state = load_device_state(conn)
        ch = find_first_valid_channel_config(state, channel_id)
        if ch is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "Keine gültige automatische Konfiguration möglich. "
                    "Prüfe Gitarren-Input, Amps (FX-Loop, Poweramp-Impedanz), Ext-FX, Lautsprecher "
                    "und andere aktive Kanäle."
                ),
            )

        state.channels = [ch if c.id == channel_id else c for c in state.channels]
        errors = validate_all_channels(state)
        if errors:
            raise HTTPException(422, detail=[
                {"channel_id": e.channel_id, "code": e.code, "message": e.message}
                for e in errors
            ])

        save_channel(conn, ch)
        return {"ok": True, "state": _get_state(conn)}
    finally:
        conn.close()


# --- Settings ---

@app.patch("/api/settings/tolerance")
def patch_tolerance(body: TolerancePatchBody):
    conn = connect(DB_PATH)
    try:
        conn.execute(
            "UPDATE setting SET value = ?, updated_at = datetime('now') WHERE key = 'tolerance_percent'",
            (str(body.tolerance_percent),),
        )
        conn.commit()
        return {"ok": True, "state": _get_state(conn)}
    finally:
        conn.close()


# --- Presets ---

@app.get("/api/presets")
def list_presets():
    conn = connect(DB_PATH)
    try:
        rows = [dict(r) for r in conn.execute("SELECT id, name, created_at FROM preset ORDER BY name")]
        return {"presets": rows}
    finally:
        conn.close()


@app.post("/api/presets")
def create_preset(body: PresetCreateBody):
    name = body.name.strip()
    conn = connect(DB_PATH)
    try:
        state = load_device_state(conn)
        data = json.dumps([
            {
                "id": ch.id, "enabled": ch.enabled,
                "guitar_input_slot": ch.guitar_input_slot,
                "preamp_amp_slot": ch.preamp_amp_slot,
                "ext_fx_loop_slot": ch.ext_fx_loop_slot,
                "poweramp_amp_slot": ch.poweramp_amp_slot,
                "speaker_slots": ch.speaker_slots,
            }
            for ch in state.channels
        ])
        conn.execute("INSERT INTO preset (name, data) VALUES (?, ?)", (name, data))
        conn.commit()
        pid = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
        return {"ok": True, "id": pid}
    except sqlite3.IntegrityError:
        raise HTTPException(409, "Preset name already exists")
    finally:
        conn.close()


@app.post("/api/presets/{preset_id}/apply")
def apply_preset(preset_id: int):
    conn = connect(DB_PATH)
    try:
        row = conn.execute("SELECT data FROM preset WHERE id = ?", (preset_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Unknown preset")

        items = json.loads(row["data"])
        for item in items:
            ch = ChannelConfig(
                id=item["id"],
                enabled=item.get("enabled", False),
                guitar_input_slot=item.get("guitar_input_slot"),
                preamp_amp_slot=item.get("preamp_amp_slot"),
                ext_fx_loop_slot=item.get("ext_fx_loop_slot"),
                poweramp_amp_slot=item.get("poweramp_amp_slot"),
                speaker_slots=item.get("speaker_slots", []),
            )
            save_channel(conn, ch)

        return {"ok": True, "state": _get_state(conn)}
    finally:
        conn.close()


@app.delete("/api/presets/{preset_id}")
def delete_preset(preset_id: int):
    conn = connect(DB_PATH)
    try:
        cur = conn.execute("DELETE FROM preset WHERE id = ?", (preset_id,))
        if cur.rowcount == 0:
            raise HTTPException(404, "Unknown preset")
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()


# --- Dev endpoint: simulate jack plug/unplug (mock only) ---

@app.post("/api/dev/jacks/{jack_id}/plug")
def dev_plug_jack(jack_id: str, body: dict):
    plugged = bool(body.get("plugged", False))
    conn = connect(DB_PATH)
    try:
        cur = conn.execute(
            "UPDATE jack SET plugged = ?, updated_at = datetime('now') WHERE id = ?",
            (int(plugged), jack_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(404, f"Jack {jack_id} not found")

        # If unplugging an amp or speaker jack, invalidate impedance confirmation
        row = conn.execute(
            "SELECT device_kind, device_slot FROM jack WHERE id = ?", (jack_id,)
        ).fetchone()
        if row and not plugged:
            kind, slot = row["device_kind"], row["device_slot"]
            if kind == "amp":
                conn.execute("UPDATE amp SET ohm_confirmed = 0 WHERE slot = ?", (slot,))
            elif kind == "speaker":
                conn.execute("UPDATE speaker SET ohm_confirmed = 0 WHERE slot = ?", (slot,))

        conn.commit()
        return {"ok": True, "state": _get_state(conn)}
    finally:
        conn.close()


# --- WebSocket ---

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    app.state.ws_clients.add(websocket)
    try:
        conn = connect(DB_PATH)
        try:
            snap = _get_state(conn)
            await websocket.send_json({"type": "state", "payload": snap})
        finally:
            conn.close()
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        app.state.ws_clients.discard(websocket)
