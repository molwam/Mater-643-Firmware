"""
Routing compiler: turns channel configs + device state into an abstract RoutingPlan.
No physical relay IDs — that mapping comes later with the PCB.
"""

from __future__ import annotations

from guitar_router.models import (
    MAX_AMPS,
    DeviceState,
    RoutingPlan,
    SignalChain,
)


def compile_routing(state: DeviceState) -> RoutingPlan:
    """
    Build a RoutingPlan from the current DeviceState.
    Assumes validation has already passed (validate_all_channels).
    """
    plan = RoutingPlan()

    # Collect which amps are actively used (need power, no dummy load)
    used_as_poweramp: set[int] = set()
    used_amps: set[int] = set()

    for ch in state.channels:
        if not ch.enabled:
            continue
        if ch.poweramp_amp_slot is None or ch.guitar_input_slot is None:
            continue
        if not ch.speaker_slots:
            continue

        chain = SignalChain(
            channel_id=ch.id,
            guitar_input_slot=ch.guitar_input_slot,
            preamp_amp_slot=ch.preamp_amp_slot,
            ext_fx_loop_slot=ch.ext_fx_loop_slot,
            poweramp_amp_slot=ch.poweramp_amp_slot,
            speaker_slots=list(ch.speaker_slots),
        )
        plan.chains.append(chain)

        used_as_poweramp.add(ch.poweramp_amp_slot)
        used_amps.add(ch.poweramp_amp_slot)
        if ch.preamp_amp_slot is not None:
            used_amps.add(ch.preamp_amp_slot)

    # Determine power and dummy-load per amp
    for slot in range(MAX_AMPS):
        amp = next((a for a in state.amps if a.slot == slot), None)
        if amp is None:
            continue

        forced_on = amp.power_mode == "forced_on"
        needed = slot in used_amps

        # Power on if used OR forced_on
        plan.amp_power[slot] = needed or forced_on

        # Dummy load: amp is powered but NOT used as poweramp (no speaker load)
        powered = plan.amp_power[slot]
        plan.amp_dummy_load[slot] = powered and slot not in used_as_poweramp

    return plan
