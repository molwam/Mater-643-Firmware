"""Domain model dataclasses. Pure data — no DB or IO."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Literal

# ---------------------------------------------------------------------------
# Slot counts (hardware limits)
# ---------------------------------------------------------------------------
MAX_AMPS = 6
MAX_SPEAKERS = 4
MAX_EXT_FX_LOOPS = 2
MAX_GUITAR_INPUTS = 2
MAX_CHANNELS = 3

OhmClass = Literal[4, 8, 16]
PowerMode = Literal["auto", "forced_on"]


# ---------------------------------------------------------------------------
# Device slots
# ---------------------------------------------------------------------------

@dataclass
class AmpSlot:
    slot: int
    name: str = ""
    ohm_class: OhmClass | None = None
    ohm_confirmed: bool = False
    power_mode: PowerMode = "auto"
    has_fx_loop: bool = False  # derived at runtime from jack state


@dataclass
class SpeakerSlot:
    slot: int
    name: str = ""
    ohm_class: OhmClass | None = None
    ohm_confirmed: bool = False


@dataclass
class ExtFxLoopSlot:
    slot: int
    name: str = ""


@dataclass
class GuitarInput:
    slot: int
    name: str = ""


# ---------------------------------------------------------------------------
# Jack (plug detection)
# ---------------------------------------------------------------------------

class JackType(str, Enum):
    """Physical jack types on the back panel."""
    # Amp jacks (4 per amp)
    AMP_SIGNAL_OUT = "amp_signal_out"
    AMP_FX_LOOP_OUT = "amp_fx_loop_out"
    AMP_FX_LOOP_IN = "amp_fx_loop_in"
    AMP_SPEAKER_IN = "amp_speaker_in"
    # Ext FX loop jacks (2 per loop)
    EXT_FX_SEND = "ext_fx_send"
    EXT_FX_RETURN = "ext_fx_return"
    # Speaker jacks (1 per speaker)
    SPEAKER_OUT = "speaker_out"
    # Guitar input jacks (1 per input)
    GUITAR_IN = "guitar_in"


class DeviceKind(str, Enum):
    AMP = "amp"
    SPEAKER = "speaker"
    EXT_FX_LOOP = "ext_fx_loop"
    GUITAR_INPUT = "guitar_input"


@dataclass
class Jack:
    id: str  # e.g. "amp:0:signal_out"
    device_kind: DeviceKind
    device_slot: int
    jack_type: JackType
    plugged: bool = False


def jack_id(device_kind: DeviceKind, slot: int, jack_type: JackType) -> str:
    return f"{device_kind.value}:{slot}:{jack_type.value}"


def amp_has_fx_loop(jacks: list[Jack], amp_slot: int) -> bool:
    """An amp has FX loop when both its fx_loop_in and fx_loop_out jacks are plugged."""
    fx_in = False
    fx_out = False
    for j in jacks:
        if j.device_kind != DeviceKind.AMP or j.device_slot != amp_slot:
            continue
        if j.jack_type == JackType.AMP_FX_LOOP_IN and j.plugged:
            fx_in = True
        elif j.jack_type == JackType.AMP_FX_LOOP_OUT and j.plugged:
            fx_out = True
    return fx_in and fx_out


# ---------------------------------------------------------------------------
# Channel configuration
# ---------------------------------------------------------------------------

@dataclass
class ChannelConfig:
    id: int  # 0–2
    enabled: bool = False
    guitar_input_slot: int | None = None
    preamp_amp_slot: int | None = None  # None = no separate preamp
    ext_fx_loop_slot: int | None = None
    poweramp_amp_slot: int | None = None
    speaker_slots: list[int] = field(default_factory=list)


# ---------------------------------------------------------------------------
# Routing plan (output of the routing compiler)
# ---------------------------------------------------------------------------

@dataclass
class SignalChain:
    """One active channel's resolved signal path."""
    channel_id: int
    guitar_input_slot: int
    preamp_amp_slot: int | None
    ext_fx_loop_slot: int | None
    poweramp_amp_slot: int
    speaker_slots: list[int]


@dataclass
class RoutingPlan:
    """Abstract switching target — no physical relay IDs yet."""
    amp_power: dict[int, bool] = field(default_factory=dict)
    amp_dummy_load: dict[int, bool] = field(default_factory=dict)
    chains: list[SignalChain] = field(default_factory=list)


# ---------------------------------------------------------------------------
# Full device state snapshot (used by API / validation)
# ---------------------------------------------------------------------------

@dataclass
class DeviceState:
    amps: list[AmpSlot]
    speakers: list[SpeakerSlot]
    ext_fx_loops: list[ExtFxLoopSlot]
    guitar_inputs: list[GuitarInput]
    jacks: list[Jack]
    channels: list[ChannelConfig]
    tolerance_percent: float = 0.0


def all_jacks() -> list[Jack]:
    """Generate the full set of 34 jacks with default (unplugged) state."""
    jacks: list[Jack] = []
    for s in range(MAX_AMPS):
        for jt in (JackType.AMP_SIGNAL_OUT, JackType.AMP_FX_LOOP_OUT,
                    JackType.AMP_FX_LOOP_IN, JackType.AMP_SPEAKER_IN):
            jacks.append(Jack(
                id=jack_id(DeviceKind.AMP, s, jt),
                device_kind=DeviceKind.AMP, device_slot=s, jack_type=jt,
            ))
    for s in range(MAX_EXT_FX_LOOPS):
        for jt in (JackType.EXT_FX_SEND, JackType.EXT_FX_RETURN):
            jacks.append(Jack(
                id=jack_id(DeviceKind.EXT_FX_LOOP, s, jt),
                device_kind=DeviceKind.EXT_FX_LOOP, device_slot=s, jack_type=jt,
            ))
    for s in range(MAX_SPEAKERS):
        jacks.append(Jack(
            id=jack_id(DeviceKind.SPEAKER, s, JackType.SPEAKER_OUT),
            device_kind=DeviceKind.SPEAKER, device_slot=s, jack_type=JackType.SPEAKER_OUT,
        ))
    for s in range(MAX_GUITAR_INPUTS):
        jacks.append(Jack(
            id=jack_id(DeviceKind.GUITAR_INPUT, s, JackType.GUITAR_IN),
            device_kind=DeviceKind.GUITAR_INPUT, device_slot=s, jack_type=JackType.GUITAR_IN,
        ))
    return jacks
