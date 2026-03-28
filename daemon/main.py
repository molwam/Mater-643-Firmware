"""
Hardware daemon: polls DB for desired state, runs routing compiler,
executes switching sequence via HardwareInterface (mock for now).
Also polls jacks and invalidates impedance on unplug.
"""

from __future__ import annotations

import logging
import os
import random
import time
from pathlib import Path

from guitar_router.db import DEFAULT_DB_PATH, connect, init_db, load_device_state
from guitar_router.hardware import MockHardware, apply_routing_plan
from guitar_router.models import MAX_AMPS, MAX_EXT_FX_LOOPS, MAX_GUITAR_INPUTS, MAX_SPEAKERS, RoutingPlan
from guitar_router.routing_compiler import compile_routing
from guitar_router.timing import DAEMON_POLL_MS
from guitar_router.validation import validate_all_channels

logging.basicConfig(
    level=os.environ.get("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)-8s %(name)s  %(message)s",
)
logger = logging.getLogger("daemon")

DB_PATH = Path(os.environ.get("GUITAR_ROUTER_DB", str(DEFAULT_DB_PATH)))
SIMULATE_JACKS = os.environ.get("DAEMON_SIMULATE_JACKS", "0") == "1"


def _plan_fingerprint(plan: RoutingPlan) -> str:
    chains_fp = "|".join(
        f"{c.channel_id}:{c.guitar_input_slot}:{c.preamp_amp_slot}:"
        f"{c.ext_fx_loop_slot}:{c.poweramp_amp_slot}:{c.speaker_slots}"
        for c in plan.chains
    )
    power_fp = str(sorted(plan.amp_power.items()))
    dummy_fp = str(sorted(plan.amp_dummy_load.items()))
    return f"{chains_fp}||{power_fp}||{dummy_fp}"


def simulate_jacks_randomly(conn) -> None:
    """Dev helper: randomly plug/unplug jacks so the UI can react."""
    if random.random() < 0.02:
        row = conn.execute(
            "SELECT id, plugged, device_kind, device_slot FROM jack ORDER BY RANDOM() LIMIT 1"
        ).fetchone()
        if row:
            new_val = 1 - row["plugged"]
            conn.execute(
                "UPDATE jack SET plugged = ?, updated_at = datetime('now') WHERE id = ?",
                (new_val, row["id"]),
            )
            if new_val == 0:
                kind, slot = row["device_kind"], row["device_slot"]
                if kind == "amp":
                    conn.execute("UPDATE amp SET ohm_confirmed = 0 WHERE slot = ?", (slot,))
                elif kind == "speaker":
                    conn.execute("UPDATE speaker SET ohm_confirmed = 0 WHERE slot = ?", (slot,))
            conn.commit()


def safe_on_boot(hw: MockHardware) -> None:
    """Ensure safe initial state: everything muted, all dummy loads on, all amps off."""
    hw.set_mute_all(True)
    for slot in range(MAX_AMPS):
        hw.set_amp_power(slot, False)
        hw.set_dummy_load(slot, True)
        hw.set_signal_route(slot, False)
        hw.set_fx_loop_route(slot, False)
    for slot in range(MAX_EXT_FX_LOOPS):
        hw.set_ext_fx_route(slot, False)
    logger.info("Safe-on-boot complete: all muted, all dummy loads on, all amps off")


def main() -> None:
    conn = connect(DB_PATH)
    init_db(conn)
    conn.close()

    hw = MockHardware()
    safe_on_boot(hw)

    previous_plan: RoutingPlan | None = None
    previous_fp: str | None = None

    logger.info("Daemon started, DB=%s, poll=%dms, simulate_jacks=%s",
                DB_PATH, DAEMON_POLL_MS, SIMULATE_JACKS)

    while True:
        conn = connect(DB_PATH)
        try:
            if SIMULATE_JACKS:
                simulate_jacks_randomly(conn)

            state = load_device_state(conn)
            errors = validate_all_channels(state)

            if errors:
                # Don't apply invalid routing — keep previous state
                pass
            else:
                plan = compile_routing(state)
                fp = _plan_fingerprint(plan)

                if fp != previous_fp:
                    logger.info("Routing changed, applying new plan (%d chains)", len(plan.chains))
                    apply_routing_plan(hw, plan, previous_plan)
                    previous_plan = plan
                    previous_fp = fp
        except Exception:
            logger.exception("Daemon loop error")
        finally:
            conn.close()

        time.sleep(DAEMON_POLL_MS / 1000.0)


if __name__ == "__main__":
    main()
