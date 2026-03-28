"""
Pure validation functions — no DB, no IO.
Operate on domain model dataclasses only.
"""

from __future__ import annotations

from dataclasses import dataclass

from guitar_router.models import (
    AmpSlot,
    ChannelConfig,
    DeviceKind,
    DeviceState,
    Jack,
    JackType,
    SpeakerSlot,
    amp_has_fx_loop,
)


@dataclass
class ValidationError:
    channel_id: int | None
    code: str
    message: str


def _u(n: int) -> int:
    """Interner 0-basierter Index → für Nutzer sichtbare Zahl ab 1."""
    return n + 1


def _uch_list(ch_ids: list[int]) -> str:
    """Kanal-IDs (0-basiert) als 1-basierte Liste für Fehlermeldungen."""
    return ", ".join(str(_u(c)) for c in ch_ids)


def compute_parallel_impedance(ohms: list[int | float]) -> float:
    """Equivalent impedance of speakers wired in parallel: 1/Req = sum(1/Ri)."""
    if not ohms:
        return float("inf")
    if any(z <= 0 for z in ohms):
        return 0.0
    return 1.0 / sum(1.0 / z for z in ohms)


def _jack_plugged(jacks: list[Jack], device_kind: DeviceKind, slot: int, jack_type: JackType) -> bool:
    for j in jacks:
        if j.device_kind == device_kind and j.device_slot == slot and j.jack_type == jack_type:
            return j.plugged
    return False


def _amp_is_plugged(jacks: list[Jack], slot: int) -> bool:
    return _jack_plugged(jacks, DeviceKind.AMP, slot, JackType.AMP_SIGNAL_OUT)


def _speaker_is_plugged(jacks: list[Jack], slot: int) -> bool:
    return _jack_plugged(jacks, DeviceKind.SPEAKER, slot, JackType.SPEAKER_OUT)


def _ext_fx_is_plugged(jacks: list[Jack], slot: int) -> bool:
    return (
        _jack_plugged(jacks, DeviceKind.EXT_FX_LOOP, slot, JackType.EXT_FX_SEND)
        and _jack_plugged(jacks, DeviceKind.EXT_FX_LOOP, slot, JackType.EXT_FX_RETURN)
    )


def _guitar_is_plugged(jacks: list[Jack], slot: int) -> bool:
    return _jack_plugged(jacks, DeviceKind.GUITAR_INPUT, slot, JackType.GUITAR_IN)


def _amp_by_slot(amps: list[AmpSlot], slot: int) -> AmpSlot | None:
    for a in amps:
        if a.slot == slot:
            return a
    return None


def _speaker_by_slot(speakers: list[SpeakerSlot], slot: int) -> SpeakerSlot | None:
    for s in speakers:
        if s.slot == slot:
            return s
    return None


def validate_channel(ch: ChannelConfig, state: DeviceState) -> list[ValidationError]:
    """Validate a single channel config against device state. Does NOT check cross-channel exclusivity."""
    errors: list[ValidationError] = []
    cid = ch.id

    if not ch.enabled:
        return errors

    # --- Guitar input ---
    if ch.guitar_input_slot is None:
        errors.append(ValidationError(cid, "no_guitar_input", "Kein Gitarren-Input gewählt"))
    elif not _guitar_is_plugged(state.jacks, ch.guitar_input_slot):
        errors.append(ValidationError(cid, "guitar_not_plugged", f"Gitarren-Eingang {_u(ch.guitar_input_slot)} nicht eingesteckt"))

    # --- Preamp (optional) ---
    if ch.preamp_amp_slot is not None:
        amp = _amp_by_slot(state.amps, ch.preamp_amp_slot)
        if amp is None:
            errors.append(ValidationError(cid, "preamp_invalid_slot", f"Amp {_u(ch.preamp_amp_slot)} existiert nicht"))
        else:
            if not _amp_is_plugged(state.jacks, amp.slot):
                errors.append(ValidationError(cid, "preamp_not_plugged", f"Amp {_u(amp.slot)} nicht eingesteckt"))
            if not amp_has_fx_loop(state.jacks, amp.slot):
                errors.append(ValidationError(cid, "preamp_no_fx_loop", f"Amp {_u(amp.slot)} hat keinen FX Loop — kann nicht als Preamp genutzt werden"))

    # --- Ext FX loop (optional) ---
    if ch.ext_fx_loop_slot is not None:
        if not _ext_fx_is_plugged(state.jacks, ch.ext_fx_loop_slot):
            errors.append(ValidationError(cid, "ext_fx_not_plugged", f"Ext-FX-Loop {_u(ch.ext_fx_loop_slot)} nicht eingesteckt"))

    # --- Poweramp ---
    if ch.poweramp_amp_slot is None:
        errors.append(ValidationError(cid, "no_poweramp", "Kein Poweramp gewählt"))
    else:
        amp = _amp_by_slot(state.amps, ch.poweramp_amp_slot)
        if amp is None:
            errors.append(ValidationError(cid, "poweramp_invalid_slot", f"Amp {_u(ch.poweramp_amp_slot)} existiert nicht"))
        else:
            if not _amp_is_plugged(state.jacks, amp.slot):
                errors.append(ValidationError(cid, "poweramp_not_plugged", f"Amp {_u(amp.slot)} nicht eingesteckt"))
            if not amp.ohm_confirmed or amp.ohm_class is None:
                errors.append(ValidationError(cid, "poweramp_ohm_unconfirmed", f"Impedanz für Amp {_u(amp.slot)} nicht bestätigt"))

    # --- Speakers ---
    if not ch.speaker_slots:
        errors.append(ValidationError(cid, "no_speakers", "Kein Lautsprecher gewählt"))
    else:
        speaker_ohms: list[int] = []
        for ss in ch.speaker_slots:
            spk = _speaker_by_slot(state.speakers, ss)
            if spk is None:
                errors.append(ValidationError(cid, "speaker_invalid_slot", f"Lautsprecher {_u(ss)} existiert nicht"))
                continue
            if not _speaker_is_plugged(state.jacks, ss):
                errors.append(ValidationError(cid, "speaker_not_plugged", f"Lautsprecher {_u(ss)} nicht eingesteckt"))
                continue
            if not spk.ohm_confirmed or spk.ohm_class is None:
                errors.append(ValidationError(cid, "speaker_ohm_unconfirmed", f"Impedanz für Lautsprecher {_u(ss)} nicht bestätigt"))
                continue
            speaker_ohms.append(spk.ohm_class)

        # Impedance check (only if poweramp ohm is known and all speakers have confirmed ohms)
        amp = _amp_by_slot(state.amps, ch.poweramp_amp_slot) if ch.poweramp_amp_slot is not None else None
        if amp and amp.ohm_confirmed and amp.ohm_class and speaker_ohms and len(speaker_ohms) == len(ch.speaker_slots):
            req = compute_parallel_impedance(speaker_ohms)
            amp_z = amp.ohm_class
            tol = state.tolerance_percent

            if req < amp_z:
                errors.append(ValidationError(
                    cid, "impedance_too_low",
                    f"Ersatzimpedanz {req:.1f}Ω unterschreitet Amp-Nennwert {amp_z}Ω",
                ))
            elif tol > 0 and req > amp_z * (1 + tol / 100):
                errors.append(ValidationError(
                    cid, "impedance_too_high",
                    f"Ersatzimpedanz {req:.1f}Ω liegt mehr als {tol:.0f}% über Amp-Nennwert {amp_z}Ω",
                ))

    return errors


def validate_all_channels(state: DeviceState) -> list[ValidationError]:
    """Validate all channels including cross-channel exclusivity."""
    errors: list[ValidationError] = []

    enabled = [ch for ch in state.channels if ch.enabled]

    # Per-channel validation (only enabled channels must be fully valid)
    for ch in enabled:
        errors.extend(validate_channel(ch, state))

    # Cross-channel exclusivity only among **enabled** channels: inactive channels do not
    # affect routing/hardware and may keep draft assignments without blocking others.
    excl = enabled

    # --- Exclusivity: preamp slots ---
    preamp_usage: dict[int, list[int]] = {}
    for ch in excl:
        if ch.preamp_amp_slot is not None:
            preamp_usage.setdefault(ch.preamp_amp_slot, []).append(ch.id)
    for slot, chs in preamp_usage.items():
        if len(chs) > 1:
            errors.append(ValidationError(
                None, "preamp_conflict",
                f"Amp {_u(slot)} als Preamp in mehreren Kanälen: {_uch_list(chs)}",
            ))

    # --- Exclusivity: poweramp slots ---
    poweramp_usage: dict[int, list[int]] = {}
    for ch in excl:
        if ch.poweramp_amp_slot is not None:
            poweramp_usage.setdefault(ch.poweramp_amp_slot, []).append(ch.id)
    for slot, chs in poweramp_usage.items():
        if len(chs) > 1:
            errors.append(ValidationError(
                None, "poweramp_conflict",
                f"Amp {_u(slot)} als Poweramp in mehreren Kanälen: {_uch_list(chs)}",
            ))

    # Note: Cross-role usage (Amp as Preamp in one channel and as Poweramp in another)
    # is allowed. Exclusivity is enforced independently per role above.

    # --- Exclusivity: ext FX loops ---
    ext_fx_usage: dict[int, list[int]] = {}
    for ch in excl:
        if ch.ext_fx_loop_slot is not None:
            ext_fx_usage.setdefault(ch.ext_fx_loop_slot, []).append(ch.id)
    for slot, chs in ext_fx_usage.items():
        if len(chs) > 1:
            errors.append(ValidationError(
                None, "ext_fx_conflict",
                f"Ext-FX-Loop {_u(slot)} in mehreren Kanälen: {_uch_list(chs)}",
            ))

    # --- Exclusivity: speakers ---
    speaker_usage: dict[int, list[int]] = {}
    for ch in excl:
        for ss in ch.speaker_slots:
            speaker_usage.setdefault(ss, []).append(ch.id)
    for slot, chs in speaker_usage.items():
        if len(chs) > 1:
            errors.append(ValidationError(
                None, "speaker_conflict",
                f"Lautsprecher {_u(slot)} in mehreren Kanälen: {_uch_list(chs)}",
            ))

    return errors
