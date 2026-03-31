/** Jack type strings (aligned with guitar_router.models.JackType). */
export const JackType = {
  AMP_SIGNAL_OUT: "amp_signal_out",
  AMP_FX_LOOP_OUT: "amp_fx_loop_out",
  AMP_FX_LOOP_IN: "amp_fx_loop_in",
  AMP_SPEAKER_IN: "amp_speaker_in",
  EXT_FX_SEND: "ext_fx_send",
  EXT_FX_RETURN: "ext_fx_return",
  SPEAKER_OUT: "speaker_out",
  GUITAR_IN: "guitar_in",
} as const;

export const DeviceKind = {
  AMP: "amp",
  SPEAKER: "speaker",
  EXT_FX_LOOP: "ext_fx_loop",
  GUITAR_INPUT: "guitar_input",
} as const;

export function jackId(kind: string, slot: number, jackType: string): string {
  return `${kind}:${slot}:${jackType}`;
}

export const MAX_AMPS = 6;
export const MAX_SPEAKERS = 4;
export const MAX_EXT_FX_LOOPS = 2;
export const MAX_GUITAR_INPUTS = 2;
export const MAX_CHANNELS = 3;
