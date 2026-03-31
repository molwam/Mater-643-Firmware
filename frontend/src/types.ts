export type OhmClass = 4 | 8 | 16;
export type PowerMode = "auto" | "forced_on";

export interface AmpSlot {
  slot: number;
  name: string;
  ohm_class: OhmClass | null;
  ohm_confirmed: boolean;
  power_mode: PowerMode;
  has_fx_loop: boolean;
}

export interface SpeakerSlot {
  slot: number;
  name: string;
  ohm_class: OhmClass | null;
  ohm_confirmed: boolean;
}

export interface ExtFxLoopSlot {
  slot: number;
  name: string;
}

export interface GuitarInput {
  slot: number;
  name: string;
}

export interface JackInfo {
  id: string;
  device_kind: string;
  device_slot: number;
  jack_type: string;
  plugged: boolean;
}

export interface ChannelConfig {
  id: number;
  enabled: boolean;
  guitar_input_slot: number | null;
  preamp_amp_slot: number | null;
  ext_fx_loop_slot: number | null;
  poweramp_amp_slot: number | null;
  speaker_slots: number[];
}

export function channelPutBody(ch: ChannelConfig): Omit<ChannelConfig, "id"> {
  return {
    enabled: ch.enabled,
    guitar_input_slot: ch.guitar_input_slot,
    preamp_amp_slot: ch.preamp_amp_slot,
    ext_fx_loop_slot: ch.ext_fx_loop_slot,
    poweramp_amp_slot: ch.poweramp_amp_slot,
    speaker_slots: ch.speaker_slots,
  };
}

export interface AppState {
  amps: AmpSlot[];
  speakers: SpeakerSlot[];
  ext_fx_loops: ExtFxLoopSlot[];
  guitar_inputs: GuitarInput[];
  jacks: JackInfo[];
  channels: ChannelConfig[];
  tolerance_percent: number;
}

export interface Preset {
  id: number;
  name: string;
  created_at: string;
}

export function extractApiError(
  result: { detail?: string | Array<{ message?: string; code?: string }> },
  fallback: string,
): string {
  const d = result.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) {
    const msg = d
      .map((e) => e.message)
      .filter(Boolean)
      .join("; ");
    return msg || fallback;
  }
  return fallback;
}
