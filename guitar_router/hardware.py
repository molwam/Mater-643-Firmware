"""
Hardware abstraction layer.
MockHardware simulates all IO; replace with real I2C/GPIO implementation later.
"""

from __future__ import annotations

import logging
import time
from abc import ABC, abstractmethod

from guitar_router.models import RoutingPlan
from guitar_router.timing import (
    MAKE_BEFORE_BREAK_OVERLAP_MS,
    MUTE_HOLD_MS,
    UNMUTE_DELAY_MS,
)

logger = logging.getLogger(__name__)


class HardwareInterface(ABC):
    """Thin abstraction over physical relay / power / mute / jack IO."""

    @abstractmethod
    def set_mute_all(self, muted: bool) -> None:
        """Mute or unmute all amp signal_out and fx_loop_out lines."""

    @abstractmethod
    def connect_speaker(self, amp_slot: int, speaker_slot: int) -> None:
        """Connect a speaker to a poweramp output."""

    @abstractmethod
    def disconnect_speaker(self, amp_slot: int, speaker_slot: int) -> None:
        """Disconnect a speaker from a poweramp output."""

    @abstractmethod
    def set_amp_power(self, amp_slot: int, on: bool) -> None:
        """Switch mains relay for an amp."""

    @abstractmethod
    def set_dummy_load(self, amp_slot: int, active: bool) -> None:
        """Connect / disconnect dummy load for an amp."""

    @abstractmethod
    def set_signal_route(self, amp_slot: int, active: bool) -> None:
        """Enable the signal path (guitar → amp signal out) for an amp."""

    @abstractmethod
    def set_fx_loop_route(self, amp_slot: int, active: bool) -> None:
        """Route fx loop in/out for an amp."""

    @abstractmethod
    def set_ext_fx_route(self, ext_fx_slot: int, active: bool) -> None:
        """Route ext FX loop send/return."""

    @abstractmethod
    def read_jack(self, jack_id: str) -> bool:
        """Read whether a jack has a plug inserted."""


class MockHardware(HardwareInterface):
    """No real IO — logs actions and tracks state in memory."""

    def __init__(self) -> None:
        self.muted: bool = True
        self.amp_power: dict[int, bool] = {}
        self.amp_dummy_load: dict[int, bool] = {}
        self.speaker_connections: set[tuple[int, int]] = set()  # (amp_slot, speaker_slot)
        self.signal_routes: dict[int, bool] = {}
        self.fx_loop_routes: dict[int, bool] = {}
        self.ext_fx_routes: dict[int, bool] = {}
        self._jack_overrides: dict[str, bool] = {}

    def set_mute_all(self, muted: bool) -> None:
        self.muted = muted
        logger.debug("MOCK mute_all=%s", muted)

    def connect_speaker(self, amp_slot: int, speaker_slot: int) -> None:
        self.speaker_connections.add((amp_slot, speaker_slot))
        logger.debug("MOCK connect_speaker amp=%d spk=%d", amp_slot, speaker_slot)

    def disconnect_speaker(self, amp_slot: int, speaker_slot: int) -> None:
        self.speaker_connections.discard((amp_slot, speaker_slot))
        logger.debug("MOCK disconnect_speaker amp=%d spk=%d", amp_slot, speaker_slot)

    def set_amp_power(self, amp_slot: int, on: bool) -> None:
        self.amp_power[amp_slot] = on
        logger.debug("MOCK amp_power slot=%d on=%s", amp_slot, on)

    def set_dummy_load(self, amp_slot: int, active: bool) -> None:
        self.amp_dummy_load[amp_slot] = active
        logger.debug("MOCK dummy_load slot=%d active=%s", amp_slot, active)

    def set_signal_route(self, amp_slot: int, active: bool) -> None:
        self.signal_routes[amp_slot] = active
        logger.debug("MOCK signal_route slot=%d active=%s", amp_slot, active)

    def set_fx_loop_route(self, amp_slot: int, active: bool) -> None:
        self.fx_loop_routes[amp_slot] = active
        logger.debug("MOCK fx_loop_route slot=%d active=%s", amp_slot, active)

    def set_ext_fx_route(self, ext_fx_slot: int, active: bool) -> None:
        self.ext_fx_routes[ext_fx_slot] = active
        logger.debug("MOCK ext_fx_route slot=%d active=%s", ext_fx_slot, active)

    def read_jack(self, jack_id: str) -> bool:
        return self._jack_overrides.get(jack_id, False)

    # -- Test helpers --

    def set_jack_override(self, jack_id: str, plugged: bool) -> None:
        self._jack_overrides[jack_id] = plugged


def _sleep_ms(ms: int) -> None:
    if ms > 0:
        time.sleep(ms / 1000.0)


def apply_routing_plan(
    hw: HardwareInterface,
    plan: RoutingPlan,
    previous_plan: RoutingPlan | None,
) -> None:
    """
    Execute the switching sequence:
      1. Mute all
      2. Wait MUTE_HOLD_MS
      3. Make-before-break: connect new speakers
      4. Set signal / fx routes
      5. Disconnect old speakers
      6. Set dummy loads
      7. Set amp power
      8. Wait UNMUTE_DELAY_MS
      9. Unmute
    """
    # 1. Mute
    hw.set_mute_all(True)

    # 2. Hold
    _sleep_ms(MUTE_HOLD_MS)

    # Compute old speaker connections
    old_connections: set[tuple[int, int]] = set()
    if previous_plan:
        for chain in previous_plan.chains:
            for spk in chain.speaker_slots:
                old_connections.add((chain.poweramp_amp_slot, spk))

    new_connections: set[tuple[int, int]] = set()
    for chain in plan.chains:
        for spk in chain.speaker_slots:
            new_connections.add((chain.poweramp_amp_slot, spk))

    # 3. Make-before-break: connect NEW speakers first
    for amp_slot, spk_slot in new_connections - old_connections:
        hw.connect_speaker(amp_slot, spk_slot)

    _sleep_ms(MAKE_BEFORE_BREAK_OVERLAP_MS)

    # 4. Set signal & FX routes for active chains
    active_signal: set[int] = set()
    active_fx: set[int] = set()
    active_ext_fx: set[int] = set()
    for chain in plan.chains:
        if chain.preamp_amp_slot is not None:
            active_signal.add(chain.preamp_amp_slot)
            active_fx.add(chain.preamp_amp_slot)
        active_signal.add(chain.poweramp_amp_slot)
        if chain.ext_fx_loop_slot is not None:
            active_ext_fx.add(chain.ext_fx_loop_slot)

    from guitar_router.models import MAX_AMPS, MAX_EXT_FX_LOOPS
    for slot in range(MAX_AMPS):
        hw.set_signal_route(slot, slot in active_signal)
        hw.set_fx_loop_route(slot, slot in active_fx)
    for slot in range(MAX_EXT_FX_LOOPS):
        hw.set_ext_fx_route(slot, slot in active_ext_fx)

    # 5. Disconnect OLD speakers that are no longer needed
    for amp_slot, spk_slot in old_connections - new_connections:
        hw.disconnect_speaker(amp_slot, spk_slot)

    # 6. Dummy loads
    for slot, active in plan.amp_dummy_load.items():
        hw.set_dummy_load(slot, active)

    # 7. Amp power
    for slot, on in plan.amp_power.items():
        hw.set_amp_power(slot, on)

    # 8. Wait
    _sleep_ms(UNMUTE_DELAY_MS)

    # 9. Unmute
    hw.set_mute_all(False)
