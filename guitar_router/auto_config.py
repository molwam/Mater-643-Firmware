"""
Find first valid enabled channel configuration for auto-activation.
Preference: Preamp + Ext FX when possible; poweramp prefers same slot as preamp.
"""

from __future__ import annotations

from dataclasses import replace
from itertools import combinations

from guitar_router.models import ChannelConfig, DeviceState, amp_has_fx_loop
from guitar_router.validation import (
    _amp_is_plugged,
    _ext_fx_is_plugged,
    _guitar_is_plugged,
    _speaker_is_plugged,
    validate_all_channels,
)


def _replace_channel(state: DeviceState, ch: ChannelConfig) -> DeviceState:
    return replace(
        state,
        channels=[ch if c.id == ch.id else c for c in state.channels],
    )


def _guitar_slots(state: DeviceState) -> list[int]:
    return sorted(
        g.slot for g in state.guitar_inputs if _guitar_is_plugged(state.jacks, g.slot)
    )


def _preamp_slots(state: DeviceState) -> list[int]:
    out: list[int] = []
    for a in state.amps:
        if _amp_is_plugged(state.jacks, a.slot) and amp_has_fx_loop(state.jacks, a.slot):
            out.append(a.slot)
    return sorted(out)


def _poweramp_slots(state: DeviceState) -> list[int]:
    out: list[int] = []
    for a in state.amps:
        if (
            _amp_is_plugged(state.jacks, a.slot)
            and a.ohm_confirmed
            and a.ohm_class is not None
        ):
            out.append(a.slot)
    return sorted(out)


def _ext_fx_slots(state: DeviceState) -> list[int]:
    return sorted(
        e.slot for e in state.ext_fx_loops if _ext_fx_is_plugged(state.jacks, e.slot)
    )


def _speaker_slots(state: DeviceState) -> list[int]:
    out: list[int] = []
    for s in state.speakers:
        if (
            _speaker_is_plugged(state.jacks, s.slot)
            and s.ohm_confirmed
            and s.ohm_class is not None
        ):
            out.append(s.slot)
    return sorted(out)


def _ordered_poweramps(preamp_slot: int | None, valid_power: list[int]) -> list[int]:
    """Prefer same slot as preamp, then remaining slots in ascending order."""
    if not valid_power:
        return []
    if preamp_slot is None:
        return list(valid_power)
    s = set(valid_power)
    if preamp_slot in s:
        return [preamp_slot] + [x for x in valid_power if x != preamp_slot]
    return list(valid_power)


def _iter_speaker_subsets(available_slots: list[int]) -> list[list[int]]:
    slots = sorted(available_slots)
    out: list[list[int]] = []
    for size in range(1, len(slots) + 1):
        for combo in combinations(slots, size):
            out.append(list(combo))
    return out


def _is_valid(state: DeviceState, ch: ChannelConfig) -> bool:
    st = _replace_channel(state, ch)
    return len(validate_all_channels(st)) == 0


def find_first_valid_channel_config(state: DeviceState, channel_id: int) -> ChannelConfig | None:
    """
    Search order:
      1) Preamp + Ext FX (both set)
      2) Preamp only (no Ext FX)
      3) Poweramp-only chain (no preamp)
    Within each: guitar → preamp (if any) → ext fx → poweramp (same slot first) → speaker subsets.
    """
    guitars = _guitar_slots(state)
    preamps = _preamp_slots(state)
    powers = _poweramp_slots(state)
    ext_fx_list = _ext_fx_slots(state)
    spk_slots = _speaker_slots(state)

    if not guitars or not powers or not spk_slots:
        return None

    speaker_combos = _iter_speaker_subsets(spk_slots)

    def search(
        use_preamp: bool,
        use_ext_fx: bool,
    ) -> ChannelConfig | None:
        pa_iter = preamps if use_preamp else [None]
        ef_iter = ext_fx_list if use_ext_fx else [None]
        if use_preamp and not preamps:
            return None
        if use_ext_fx and not ext_fx_list:
            return None

        for g in guitars:
            for pa in pa_iter:
                for ef in ef_iter:
                    pw_order = _ordered_poweramps(pa, powers)
                    for pw in pw_order:
                        for spk in speaker_combos:
                            ch = ChannelConfig(
                                id=channel_id,
                                enabled=True,
                                guitar_input_slot=g,
                                preamp_amp_slot=pa,
                                ext_fx_loop_slot=ef,
                                poweramp_amp_slot=pw,
                                speaker_slots=list(spk),
                            )
                            if _is_valid(state, ch):
                                return ch
        return None

    # 1) Preamp + Ext FX
    ch = search(use_preamp=True, use_ext_fx=True)
    if ch is not None:
        return ch

    # 2) Preamp, no Ext FX
    ch = search(use_preamp=True, use_ext_fx=False)
    if ch is not None:
        return ch

    # 3) No preamp
    return search(use_preamp=False, use_ext_fx=False)
