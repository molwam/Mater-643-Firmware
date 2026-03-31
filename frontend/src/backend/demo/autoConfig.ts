import type { AppState, ChannelConfig } from "@/types";

import { ampHasFxLoop, validateAllChannels } from "@/backend/demo/validation";

function ampIsPlugged(jacks: AppState["jacks"], slot: number): boolean {
  return jacks.some(
    (j) => j.device_kind === "amp" && j.device_slot === slot && j.jack_type === "amp_signal_out" && j.plugged,
  );
}

function extFxIsPlugged(jacks: AppState["jacks"], slot: number): boolean {
  return (
    jacks.some(
      (j) =>
        j.device_kind === "ext_fx_loop" &&
        j.device_slot === slot &&
        j.jack_type === "ext_fx_send" &&
        j.plugged,
    ) &&
    jacks.some(
      (j) =>
        j.device_kind === "ext_fx_loop" &&
        j.device_slot === slot &&
        j.jack_type === "ext_fx_return" &&
        j.plugged,
    )
  );
}

function guitarIsPlugged(jacks: AppState["jacks"], slot: number): boolean {
  return jacks.some(
    (j) =>
      j.device_kind === "guitar_input" &&
      j.device_slot === slot &&
      j.jack_type === "guitar_in" &&
      j.plugged,
  );
}

function speakerIsPlugged(jacks: AppState["jacks"], slot: number): boolean {
  return jacks.some(
    (j) =>
      j.device_kind === "speaker" &&
      j.device_slot === slot &&
      j.jack_type === "speaker_out" &&
      j.plugged,
  );
}

function replaceChannel(state: AppState, ch: ChannelConfig): AppState {
  return {
    ...state,
    channels: state.channels.map((c) => (c.id === ch.id ? ch : c)),
  };
}

function guitarSlots(state: AppState): number[] {
  return state.guitar_inputs
    .map((g) => g.slot)
    .filter((s) => guitarIsPlugged(state.jacks, s))
    .sort((a, b) => a - b);
}

function preampSlots(state: AppState): number[] {
  const out: number[] = [];
  for (const a of state.amps) {
    if (ampIsPlugged(state.jacks, a.slot) && ampHasFxLoop(state.jacks, a.slot)) {
      out.push(a.slot);
    }
  }
  return out.sort((a, b) => a - b);
}

function powerampSlots(state: AppState): number[] {
  const out: number[] = [];
  for (const a of state.amps) {
    if (ampIsPlugged(state.jacks, a.slot) && a.ohm_confirmed && a.ohm_class !== null) {
      out.push(a.slot);
    }
  }
  return out.sort((a, b) => a - b);
}

function extFxSlots(state: AppState): number[] {
  return state.ext_fx_loops
    .map((e) => e.slot)
    .filter((s) => extFxIsPlugged(state.jacks, s))
    .sort((a, b) => a - b);
}

function speakerSlotsAvailable(state: AppState): number[] {
  const out: number[] = [];
  for (const s of state.speakers) {
    if (
      speakerIsPlugged(state.jacks, s.slot) &&
      s.ohm_confirmed &&
      s.ohm_class !== null
    ) {
      out.push(s.slot);
    }
  }
  return out.sort((a, b) => a - b);
}

function orderedPoweramps(preampSlot: number | null, validPower: number[]): number[] {
  if (validPower.length === 0) return [];
  if (preampSlot === null) return [...validPower];
  const s = new Set(validPower);
  if (s.has(preampSlot)) {
    return [preampSlot, ...validPower.filter((x) => x !== preampSlot)];
  }
  return [...validPower];
}

function* combinationsOf<T>(arr: T[], size: number): Generator<T[]> {
  if (size === 0) {
    yield [];
    return;
  }
  if (arr.length < size) return;
  for (let i = 0; i <= arr.length - size; i++) {
    const head = arr[i];
    for (const rest of combinationsOf(arr.slice(i + 1), size - 1)) {
      yield [head, ...rest];
    }
  }
}

function iterSpeakerSubsets(availableSlots: number[]): number[][] {
  const slots = [...availableSlots].sort((a, b) => a - b);
  const out: number[][] = [];
  for (let size = 1; size <= slots.length; size++) {
    for (const combo of combinationsOf(slots, size)) {
      out.push(combo);
    }
  }
  return out;
}

function isValid(state: AppState, ch: ChannelConfig): boolean {
  const st = replaceChannel(state, ch);
  return validateAllChannels(st).length === 0;
}

export function findFirstValidChannelConfig(
  state: AppState,
  channelId: number,
): ChannelConfig | null {
  const guitars = guitarSlots(state);
  const preamps = preampSlots(state);
  const powers = powerampSlots(state);
  const extFxList = extFxSlots(state);
  const spkSlots = speakerSlotsAvailable(state);

  if (guitars.length === 0 || powers.length === 0 || spkSlots.length === 0) {
    return null;
  }

  const speakerCombos = iterSpeakerSubsets(spkSlots);

  function search(usePreamp: boolean, useExtFx: boolean): ChannelConfig | null {
    if (usePreamp && preamps.length === 0) return null;
    if (useExtFx && extFxList.length === 0) return null;

    const paList: (number | null)[] = usePreamp ? [...preamps] : [null];
    const efList: (number | null)[] = useExtFx ? [...extFxList] : [null];

    for (const g of guitars) {
      for (const pa of paList) {
        for (const ef of efList) {
          const pwOrder = orderedPoweramps(pa, powers);
          for (const pw of pwOrder) {
            for (const spk of speakerCombos) {
              const ch: ChannelConfig = {
                id: channelId,
                enabled: true,
                guitar_input_slot: g,
                preamp_amp_slot: pa,
                ext_fx_loop_slot: ef,
                poweramp_amp_slot: pw,
                speaker_slots: [...spk],
              };
              if (isValid(state, ch)) return ch;
            }
          }
        }
      }
    }
    return null;
  }

  let ch = search(true, true);
  if (ch !== null) return ch;
  ch = search(true, false);
  if (ch !== null) return ch;
  return search(false, false);
}
