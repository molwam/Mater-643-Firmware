import { useMemo } from "react";

import type { AppState, ChannelConfig } from "../api";

import { jackPlugged } from "../utils";

export function useChannelAvailability(state: AppState, channel: ChannelConfig) {
  return useMemo(() => {
    const jacks = state.jacks;
    const plugged = (kind: string, slot: number, type: string) =>
      jackPlugged(jacks, kind, slot, type);

    const availableAmpsPreamp = state.amps.filter(
      (a) => a.has_fx_loop && plugged("amp", a.slot, "amp_signal_out"),
    );
    const availableAmpsPoweramp = state.amps.filter((a) =>
      plugged("amp", a.slot, "amp_signal_out"),
    );
    const availableSpeakers = state.speakers.filter(
      (s) => plugged("speaker", s.slot, "speaker_out") && s.ohm_confirmed && s.ohm_class != null,
    );
    const availableExtFx = state.ext_fx_loops.filter(
      (fx) =>
        plugged("ext_fx_loop", fx.slot, "ext_fx_send") &&
        plugged("ext_fx_loop", fx.slot, "ext_fx_return"),
    );
    const availableGuitars = state.guitar_inputs.filter((g) =>
      plugged("guitar_input", g.slot, "guitar_in"),
    );

    const otherEnabled = state.channels.filter((c) => c.id !== channel.id && c.enabled);
    const usedPreamps = new Set(
      otherEnabled.map((c) => c.preamp_amp_slot).filter((x) => x !== null),
    );
    const usedPoweramps = new Set(
      otherEnabled.map((c) => c.poweramp_amp_slot).filter((x) => x !== null),
    );
    const usedExtFx = new Set(
      otherEnabled.map((c) => c.ext_fx_loop_slot).filter((x) => x !== null),
    );
    const usedSpeakers = new Set(otherEnabled.flatMap((c) => c.speaker_slots));

    const orphanSpeakerSlots = channel.speaker_slots.filter(
      (slot) => !availableSpeakers.some((s) => s.slot === slot),
    );

    return {
      availableAmpsPreamp,
      availableAmpsPoweramp,
      availableSpeakers,
      availableExtFx,
      availableGuitars,
      usedPreamps,
      usedPoweramps,
      usedExtFx,
      usedSpeakers,
      orphanSpeakerSlots,
    };
  }, [state, channel]);
}
