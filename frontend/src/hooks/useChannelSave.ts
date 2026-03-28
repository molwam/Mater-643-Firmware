import { useCallback } from "react";

import type { AppState, ChannelConfig } from "../api";

import { extractApiError, putChannel } from "../api";

export type SaveChannel = (patch: Partial<ChannelConfig>) => Promise<void>;

export function useChannelSave(
  channel: ChannelConfig,
  onUpdate: (s: AppState) => void,
  onError: (msg: string) => void,
) {
  const save: SaveChannel = useCallback(
    async (patch: Partial<ChannelConfig>) => {
      const body = {
        enabled: channel.enabled,
        guitar_input_slot: channel.guitar_input_slot,
        preamp_amp_slot: channel.preamp_amp_slot,
        ext_fx_loop_slot: channel.ext_fx_loop_slot,
        poweramp_amp_slot: channel.poweramp_amp_slot,
        speaker_slots: channel.speaker_slots,
        ...patch,
      };
      const r = await putChannel(channel.id, body);
      if ("state" in r && r.state) {
        onUpdate(r.state);
        onError("");
      } else if ("detail" in r) {
        onError(extractApiError(r, "Speichern fehlgeschlagen"));
      }
    },
    [channel, onUpdate, onError],
  );

  return save;
}
