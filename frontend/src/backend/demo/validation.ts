import type { AmpSlot, AppState, ChannelConfig, JackInfo, SpeakerSlot } from "@/types";

import { DeviceKind, JackType } from "@/backend/demo/jackTypes";

export interface ValidationError {
  channel_id: number | null;
  code: string;
  message: string;
}

function u(n: number): number {
  return n + 1;
}

function uchList(chIds: number[]): string {
  return chIds.map((c) => String(u(c))).join(", ");
}

export function computeParallelImpedance(ohms: number[]): number {
  if (ohms.length === 0) return Number.POSITIVE_INFINITY;
  if (ohms.some((z) => z <= 0)) return 0;
  return 1 / ohms.reduce((acc, z) => acc + 1 / z, 0);
}

function jackPlugged(
  jacks: JackInfo[],
  deviceKind: string,
  slot: number,
  jackType: string,
): boolean {
  return jacks.some(
    (j) =>
      j.device_kind === deviceKind && j.device_slot === slot && j.jack_type === jackType && j.plugged,
  );
}

export function ampHasFxLoop(jacks: JackInfo[], ampSlot: number): boolean {
  return (
    jackPlugged(jacks, DeviceKind.AMP, ampSlot, JackType.AMP_FX_LOOP_IN) &&
    jackPlugged(jacks, DeviceKind.AMP, ampSlot, JackType.AMP_FX_LOOP_OUT)
  );
}

function ampIsPlugged(jacks: JackInfo[], slot: number): boolean {
  return jackPlugged(jacks, DeviceKind.AMP, slot, JackType.AMP_SIGNAL_OUT);
}

function speakerIsPlugged(jacks: JackInfo[], slot: number): boolean {
  return jackPlugged(jacks, DeviceKind.SPEAKER, slot, JackType.SPEAKER_OUT);
}

function extFxIsPlugged(jacks: JackInfo[], slot: number): boolean {
  return (
    jackPlugged(jacks, DeviceKind.EXT_FX_LOOP, slot, JackType.EXT_FX_SEND) &&
    jackPlugged(jacks, DeviceKind.EXT_FX_LOOP, slot, JackType.EXT_FX_RETURN)
  );
}

function guitarIsPlugged(jacks: JackInfo[], slot: number): boolean {
  return jackPlugged(jacks, DeviceKind.GUITAR_INPUT, slot, JackType.GUITAR_IN);
}

function ampBySlot(amps: AmpSlot[], slot: number): AmpSlot | undefined {
  return amps.find((a) => a.slot === slot);
}

function speakerBySlot(speakers: SpeakerSlot[], slot: number): SpeakerSlot | undefined {
  return speakers.find((s) => s.slot === slot);
}

export function validateChannel(ch: ChannelConfig, state: AppState): ValidationError[] {
  const errors: ValidationError[] = [];
  const cid = ch.id;

  if (!ch.enabled) return errors;

  if (ch.guitar_input_slot === null) {
    errors.push({ channel_id: cid, code: "no_guitar_input", message: "Kein Gitarren-Input gewählt" });
  } else if (!guitarIsPlugged(state.jacks, ch.guitar_input_slot)) {
    errors.push({
      channel_id: cid,
      code: "guitar_not_plugged",
      message: `Gitarren-Eingang ${u(ch.guitar_input_slot)} nicht eingesteckt`,
    });
  }

  if (ch.preamp_amp_slot !== null) {
    const amp = ampBySlot(state.amps, ch.preamp_amp_slot);
    if (amp === undefined) {
      errors.push({
        channel_id: cid,
        code: "preamp_invalid_slot",
        message: `Amp ${u(ch.preamp_amp_slot)} existiert nicht`,
      });
    } else {
      if (!ampIsPlugged(state.jacks, amp.slot)) {
        errors.push({
          channel_id: cid,
          code: "preamp_not_plugged",
          message: `Amp ${u(amp.slot)} nicht eingesteckt`,
        });
      }
      if (!ampHasFxLoop(state.jacks, amp.slot)) {
        errors.push({
          channel_id: cid,
          code: "preamp_no_fx_loop",
          message: `Amp ${u(amp.slot)} hat keinen FX Loop — kann nicht als Preamp genutzt werden`,
        });
      }
    }
  }

  if (ch.ext_fx_loop_slot !== null) {
    if (!extFxIsPlugged(state.jacks, ch.ext_fx_loop_slot)) {
      errors.push({
        channel_id: cid,
        code: "ext_fx_not_plugged",
        message: `Ext-FX-Loop ${u(ch.ext_fx_loop_slot)} nicht eingesteckt`,
      });
    }
  }

  if (ch.poweramp_amp_slot === null) {
    errors.push({ channel_id: cid, code: "no_poweramp", message: "Kein Poweramp gewählt" });
  } else {
    const amp = ampBySlot(state.amps, ch.poweramp_amp_slot);
    if (amp === undefined) {
      errors.push({
        channel_id: cid,
        code: "poweramp_invalid_slot",
        message: `Amp ${u(ch.poweramp_amp_slot)} existiert nicht`,
      });
    } else {
      if (!ampIsPlugged(state.jacks, amp.slot)) {
        errors.push({
          channel_id: cid,
          code: "poweramp_not_plugged",
          message: `Amp ${u(amp.slot)} nicht eingesteckt`,
        });
      }
      if (!amp.ohm_confirmed || amp.ohm_class === null) {
        errors.push({
          channel_id: cid,
          code: "poweramp_ohm_unconfirmed",
          message: `Impedanz für Amp ${u(amp.slot)} nicht bestätigt`,
        });
      }
    }
  }

  if (ch.speaker_slots.length === 0) {
    errors.push({ channel_id: cid, code: "no_speakers", message: "Kein Lautsprecher gewählt" });
  } else {
    const speakerOhms: number[] = [];
    for (const ss of ch.speaker_slots) {
      const spk = speakerBySlot(state.speakers, ss);
      if (spk === undefined) {
        errors.push({
          channel_id: cid,
          code: "speaker_invalid_slot",
          message: `Lautsprecher ${u(ss)} existiert nicht`,
        });
        continue;
      }
      if (!speakerIsPlugged(state.jacks, ss)) {
        errors.push({
          channel_id: cid,
          code: "speaker_not_plugged",
          message: `Lautsprecher ${u(ss)} nicht eingesteckt`,
        });
        continue;
      }
      if (!spk.ohm_confirmed || spk.ohm_class === null) {
        errors.push({
          channel_id: cid,
          code: "speaker_ohm_unconfirmed",
          message: `Impedanz für Lautsprecher ${u(ss)} nicht bestätigt`,
        });
        continue;
      }
      speakerOhms.push(spk.ohm_class);
    }

    const amp =
      ch.poweramp_amp_slot !== null ? ampBySlot(state.amps, ch.poweramp_amp_slot) : undefined;
    if (
      amp &&
      amp.ohm_confirmed &&
      amp.ohm_class !== null &&
      speakerOhms.length > 0 &&
      speakerOhms.length === ch.speaker_slots.length
    ) {
      const req = computeParallelImpedance(speakerOhms);
      const ampZ = amp.ohm_class;
      const tol = state.tolerance_percent;

      if (req < ampZ) {
        errors.push({
          channel_id: cid,
          code: "impedance_too_low",
          message: `Ersatzimpedanz ${req.toFixed(1)}Ω unterschreitet Amp-Nennwert ${ampZ}Ω`,
        });
      } else if (tol > 0 && req > ampZ * (1 + tol / 100)) {
        errors.push({
          channel_id: cid,
          code: "impedance_too_high",
          message: `Ersatzimpedanz ${req.toFixed(1)}Ω liegt mehr als ${tol.toFixed(0)}% über Amp-Nennwert ${ampZ}Ω`,
        });
      }
    }
  }

  return errors;
}

export function validateAllChannels(state: AppState): ValidationError[] {
  const errors: ValidationError[] = [];
  const enabled = state.channels.filter((c) => c.enabled);

  for (const ch of enabled) {
    errors.push(...validateChannel(ch, state));
  }

  const excl = enabled;

  const preampUsage = new Map<number, number[]>();
  for (const ch of excl) {
    if (ch.preamp_amp_slot !== null) {
      const arr = preampUsage.get(ch.preamp_amp_slot) ?? [];
      arr.push(ch.id);
      preampUsage.set(ch.preamp_amp_slot, arr);
    }
  }
  for (const [slot, chs] of preampUsage) {
    if (chs.length > 1) {
      errors.push({
        channel_id: null,
        code: "preamp_conflict",
        message: `Amp ${u(slot)} als Preamp in mehreren Kanälen: ${uchList(chs)}`,
      });
    }
  }

  const powerampUsage = new Map<number, number[]>();
  for (const ch of excl) {
    if (ch.poweramp_amp_slot !== null) {
      const arr = powerampUsage.get(ch.poweramp_amp_slot) ?? [];
      arr.push(ch.id);
      powerampUsage.set(ch.poweramp_amp_slot, arr);
    }
  }
  for (const [slot, chs] of powerampUsage) {
    if (chs.length > 1) {
      errors.push({
        channel_id: null,
        code: "poweramp_conflict",
        message: `Amp ${u(slot)} als Poweramp in mehreren Kanälen: ${uchList(chs)}`,
      });
    }
  }

  const extFxUsage = new Map<number, number[]>();
  for (const ch of excl) {
    if (ch.ext_fx_loop_slot !== null) {
      const arr = extFxUsage.get(ch.ext_fx_loop_slot) ?? [];
      arr.push(ch.id);
      extFxUsage.set(ch.ext_fx_loop_slot, arr);
    }
  }
  for (const [slot, chs] of extFxUsage) {
    if (chs.length > 1) {
      errors.push({
        channel_id: null,
        code: "ext_fx_conflict",
        message: `Ext-FX-Loop ${u(slot)} in mehreren Kanälen: ${uchList(chs)}`,
      });
    }
  }

  const speakerUsage = new Map<number, number[]>();
  for (const ch of excl) {
    for (const ss of ch.speaker_slots) {
      const arr = speakerUsage.get(ss) ?? [];
      arr.push(ch.id);
      speakerUsage.set(ss, arr);
    }
  }
  for (const [slot, chs] of speakerUsage) {
    if (chs.length > 1) {
      errors.push({
        channel_id: null,
        code: "speaker_conflict",
        message: `Lautsprecher ${u(slot)} in mehreren Kanälen: ${uchList(chs)}`,
      });
    }
  }

  return errors;
}
