import type { AppState, JackInfo } from "@/types";

import {
  DeviceKind,
  JackType,
  MAX_AMPS,
  MAX_CHANNELS,
  MAX_EXT_FX_LOOPS,
  MAX_GUITAR_INPUTS,
  MAX_SPEAKERS,
  jackId,
} from "@/backend/demo/jackTypes";

export function allJacksUnplugged(): JackInfo[] {
  const jacks: JackInfo[] = [];
  for (let s = 0; s < MAX_AMPS; s++) {
    for (const jt of [
      JackType.AMP_SIGNAL_OUT,
      JackType.AMP_FX_LOOP_OUT,
      JackType.AMP_FX_LOOP_IN,
      JackType.AMP_SPEAKER_IN,
    ]) {
      jacks.push({
        id: jackId(DeviceKind.AMP, s, jt),
        device_kind: DeviceKind.AMP,
        device_slot: s,
        jack_type: jt,
        plugged: false,
      });
    }
  }
  for (let s = 0; s < MAX_EXT_FX_LOOPS; s++) {
    for (const jt of [JackType.EXT_FX_SEND, JackType.EXT_FX_RETURN]) {
      jacks.push({
        id: jackId(DeviceKind.EXT_FX_LOOP, s, jt),
        device_kind: DeviceKind.EXT_FX_LOOP,
        device_slot: s,
        jack_type: jt,
        plugged: false,
      });
    }
  }
  for (let s = 0; s < MAX_SPEAKERS; s++) {
    jacks.push({
      id: jackId(DeviceKind.SPEAKER, s, JackType.SPEAKER_OUT),
      device_kind: DeviceKind.SPEAKER,
      device_slot: s,
      jack_type: JackType.SPEAKER_OUT,
      plugged: false,
    });
  }
  for (let s = 0; s < MAX_GUITAR_INPUTS; s++) {
    jacks.push({
      id: jackId(DeviceKind.GUITAR_INPUT, s, JackType.GUITAR_IN),
      device_kind: DeviceKind.GUITAR_INPUT,
      device_slot: s,
      jack_type: JackType.GUITAR_IN,
      plugged: false,
    });
  }
  return jacks;
}

function setPlugged(jacks: JackInfo[], id: string, plugged: boolean): void {
  const j = jacks.find((x) => x.id === id);
  if (j) j.plugged = plugged;
}

/** Initial snapshot for the static demo (GitHub Pages). */
export function createInitialDemoState(): AppState {
  const jacks = allJacksUnplugged();

  setPlugged(jacks, jackId(DeviceKind.GUITAR_INPUT, 0, JackType.GUITAR_IN), true);

  setPlugged(jacks, jackId(DeviceKind.AMP, 0, JackType.AMP_SIGNAL_OUT), true);
  setPlugged(jacks, jackId(DeviceKind.AMP, 0, JackType.AMP_FX_LOOP_IN), true);
  setPlugged(jacks, jackId(DeviceKind.AMP, 0, JackType.AMP_FX_LOOP_OUT), true);

  setPlugged(jacks, jackId(DeviceKind.AMP, 1, JackType.AMP_SIGNAL_OUT), true);

  setPlugged(jacks, jackId(DeviceKind.EXT_FX_LOOP, 0, JackType.EXT_FX_SEND), true);
  setPlugged(jacks, jackId(DeviceKind.EXT_FX_LOOP, 0, JackType.EXT_FX_RETURN), true);

  setPlugged(jacks, jackId(DeviceKind.SPEAKER, 0, JackType.SPEAKER_OUT), true);
  setPlugged(jacks, jackId(DeviceKind.SPEAKER, 1, JackType.SPEAKER_OUT), true);

  return {
    amps: [
      {
        slot: 0,
        name: "Demo Head",
        ohm_class: 8,
        ohm_confirmed: true,
        power_mode: "auto",
        has_fx_loop: true,
      },
      {
        slot: 1,
        name: "Power Section",
        ohm_class: 8,
        ohm_confirmed: true,
        power_mode: "auto",
        has_fx_loop: false,
      },
      ...Array.from({ length: 4 }, (_, i) => ({
        slot: i + 2,
        name: "",
        ohm_class: null,
        ohm_confirmed: false,
        power_mode: "auto" as const,
        has_fx_loop: false,
      })),
    ],
    speakers: [
      { slot: 0, name: "Cab A", ohm_class: 8, ohm_confirmed: true },
      { slot: 1, name: "Cab B", ohm_class: 8, ohm_confirmed: true },
      { slot: 2, name: "", ohm_class: null, ohm_confirmed: false },
      { slot: 3, name: "", ohm_class: null, ohm_confirmed: false },
    ],
    ext_fx_loops: [
      { slot: 0, name: "Pedalboard" },
      { slot: 1, name: "" },
    ],
    guitar_inputs: [
      { slot: 0, name: "Gitarre 1" },
      { slot: 1, name: "Gitarre 2" },
    ],
    jacks,
    channels: [
      {
        id: 0,
        enabled: true,
        guitar_input_slot: 0,
        preamp_amp_slot: 0,
        ext_fx_loop_slot: 0,
        poweramp_amp_slot: 0,
        speaker_slots: [0],
      },
      {
        id: 1,
        enabled: false,
        guitar_input_slot: null,
        preamp_amp_slot: null,
        ext_fx_loop_slot: null,
        poweramp_amp_slot: null,
        speaker_slots: [],
      },
      {
        id: 2,
        enabled: false,
        guitar_input_slot: null,
        preamp_amp_slot: null,
        ext_fx_loop_slot: null,
        poweramp_amp_slot: null,
        speaker_slots: [],
      },
    ].slice(0, MAX_CHANNELS),
    tolerance_percent: 10,
  };
}
