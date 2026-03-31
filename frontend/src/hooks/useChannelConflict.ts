import { useEffect, useState } from "react";

import { backend } from "@/backend/bootstrap";
import type { AppState, ChannelConfig } from "@/types";
import { channelPutBody, extractApiError } from "@/types";
import type { SaveChannel } from "@/hooks/useChannelSave";

export function findOtherEnabledWithSamePreamp(
  state: AppState,
  currentId: number,
  ampSlot: number,
): ChannelConfig | undefined {
  return state.channels.find(
    (c) => c.enabled && c.id !== currentId && c.preamp_amp_slot === ampSlot,
  );
}

type AmpConflict =
  | { role: "preamp"; selectedAmpSlot: number; other: ChannelConfig }
  | { role: "poweramp"; selectedAmpSlot: number; other: ChannelConfig };

type ExtFxConflict = { selectedExtFxSlot: number; other: ChannelConfig };

function findOtherEnabledWithSamePoweramp(
  state: AppState,
  currentId: number,
  ampSlot: number,
): ChannelConfig | undefined {
  return state.channels.find(
    (c) => c.enabled && c.id !== currentId && c.poweramp_amp_slot === ampSlot,
  );
}

function findOtherEnabledWithSameExtFx(
  state: AppState,
  currentId: number,
  extFxSlot: number,
): ChannelConfig | undefined {
  return state.channels.find(
    (c) => c.enabled && c.id !== currentId && c.ext_fx_loop_slot === extFxSlot,
  );
}

export function useChannelConflict(
  channel: ChannelConfig,
  state: AppState,
  onUpdate: (s: AppState) => void,
  onError: (msg: string) => void,
  save: SaveChannel,
) {
  const [ampConflict, setAmpConflict] = useState<AmpConflict | null>(null);
  const [extFxConflict, setExtFxConflict] = useState<ExtFxConflict | null>(null);
  const [splitAmps, setSplitAmps] = useState(false);
  const [pendingUnifiedFromSplit, setPendingUnifiedFromSplit] = useState(false);

  useEffect(() => {
    if (
      channel.preamp_amp_slot != null &&
      channel.poweramp_amp_slot != null &&
      channel.preamp_amp_slot !== channel.poweramp_amp_slot
    ) {
      setSplitAmps(true);
    }
  }, [channel.preamp_amp_slot, channel.poweramp_amp_slot]);

  const handlePreampChange = (raw: string) => {
    const v = raw === "" ? null : Number(raw);
    if (v === null) {
      void save({ preamp_amp_slot: null });
      return;
    }
    const other = findOtherEnabledWithSamePreamp(state, channel.id, v);
    if (other) {
      setAmpConflict({ role: "preamp", selectedAmpSlot: v, other });
      return;
    }
    void save({ preamp_amp_slot: v });
  };

  const handleUnifiedAmpChange = (raw: string) => {
    const v = raw === "" ? null : Number(raw);
    if (v === null) {
      void save({ poweramp_amp_slot: null, preamp_amp_slot: null });
      return;
    }

    const a = state.amps.find((x) => x.slot === v);
    const derivedPreamp = a?.has_fx_loop ? v : null;

    const otherPow = findOtherEnabledWithSamePoweramp(state, channel.id, v);
    if (otherPow) {
      setAmpConflict({ role: "poweramp", selectedAmpSlot: v, other: otherPow });
      return;
    }
    if (derivedPreamp != null) {
      const otherPre = findOtherEnabledWithSamePreamp(state, channel.id, v);
      if (otherPre) {
        setAmpConflict({ role: "preamp", selectedAmpSlot: v, other: otherPre });
        return;
      }
    }

    void save({ poweramp_amp_slot: v, preamp_amp_slot: derivedPreamp });
  };

  const handlePowerampChange = (raw: string) => {
    const v = raw === "" ? null : Number(raw);
    if (v === null) {
      void save({ poweramp_amp_slot: null });
      return;
    }
    const other = findOtherEnabledWithSamePoweramp(state, channel.id, v);
    if (other) {
      setAmpConflict({ role: "poweramp", selectedAmpSlot: v, other });
      return;
    }
    void save({ poweramp_amp_slot: v });
  };

  const applySwap = async () => {
    if (!ampConflict) return;
    const { role, selectedAmpSlot, other } = ampConflict;
    const finishUnified = pendingUnifiedFromSplit;
    setAmpConflict(null);

    const r = await backend.swapAmpRole({
      mine_channel_id: channel.id,
      other_channel_id: other.id,
      role,
      selected_amp_slot: selectedAmpSlot,
      mine_unified: !splitAmps || finishUnified,
    });
    if ("state" in r && r.state) {
      onUpdate(r.state);
      onError("");
      if (finishUnified) {
        setSplitAmps(false);
        setPendingUnifiedFromSplit(false);
      }
    } else if ("detail" in r) {
      setAmpConflict({ role, selectedAmpSlot, other });
      if (finishUnified) setPendingUnifiedFromSplit(true);
      onError(extractApiError(r, "Tausch fehlgeschlagen"));
    }
  };

  const applyDeactivateOther = async () => {
    if (!ampConflict) return;
    const { other, selectedAmpSlot, role } = ampConflict;
    const finishUnified = pendingUnifiedFromSplit;
    setAmpConflict(null);
    const r1 = await backend.putChannel(other.id, { ...channelPutBody(other), enabled: false });
    if (!("state" in r1) || !r1.state) {
      setAmpConflict({ role, selectedAmpSlot, other });
      if (finishUnified) setPendingUnifiedFromSplit(true);
      return;
    }
    onUpdate(r1.state);
    const meNow = r1.state.channels.find((c) => c.id === channel.id)!;
    const patch =
      role === "preamp"
        ? { preamp_amp_slot: selectedAmpSlot }
        : { poweramp_amp_slot: selectedAmpSlot };
    const r2 = await backend.putChannel(meNow.id, { ...channelPutBody(meNow), ...patch });
    if ("state" in r2 && r2.state) {
      onUpdate(r2.state);
      onError("");
      if (finishUnified) {
        setSplitAmps(false);
        setPendingUnifiedFromSplit(false);
      }
    } else {
      setAmpConflict({ role, selectedAmpSlot, other });
      if (finishUnified) setPendingUnifiedFromSplit(true);
    }
  };

  const handleExtFxChange = (raw: string) => {
    const v = raw === "" ? null : Number(raw);
    if (v === null) {
      void save({ ext_fx_loop_slot: null });
      return;
    }
    const other = findOtherEnabledWithSameExtFx(state, channel.id, v);
    if (other) {
      setAmpConflict(null);
      setExtFxConflict({ selectedExtFxSlot: v, other });
      return;
    }
    void save({ ext_fx_loop_slot: v });
  };

  const applyExtFxSwap = async () => {
    if (!extFxConflict) return;
    const { selectedExtFxSlot, other } = extFxConflict;
    setExtFxConflict(null);

    const r = await backend.swapExtFxLoop({
      mine_channel_id: channel.id,
      other_channel_id: other.id,
      selected_ext_fx_loop_slot: selectedExtFxSlot,
    });
    if ("state" in r && r.state) {
      onUpdate(r.state);
      onError("");
    } else if ("detail" in r) {
      onError(extractApiError(r, "Tausch fehlgeschlagen"));
    }
  };

  const applyExtFxDeactivateOther = async () => {
    if (!extFxConflict) return;
    const { selectedExtFxSlot, other } = extFxConflict;
    setExtFxConflict(null);

    const r1 = await backend.putChannel(other.id, { ...channelPutBody(other), enabled: false });
    if (!("state" in r1) || !r1.state) return;
    onUpdate(r1.state);

    const meNow = r1.state.channels.find((c) => c.id === channel.id)!;
    const r2 = await backend.putChannel(meNow.id, {
      ...channelPutBody(meNow),
      ext_fx_loop_slot: selectedExtFxSlot,
    });
    if ("state" in r2 && r2.state) {
      onUpdate(r2.state);
      onError("");
    }
  };

  const cancelAmpConflict = () => {
    setAmpConflict(null);
    setPendingUnifiedFromSplit(false);
  };

  return {
    ampConflict,
    extFxConflict,
    splitAmps,
    setSplitAmps,
    pendingUnifiedFromSplit,
    setPendingUnifiedFromSplit,
    handlePreampChange,
    handleUnifiedAmpChange,
    handlePowerampChange,
    handleExtFxChange,
    applySwap,
    applyDeactivateOther,
    applyExtFxSwap,
    applyExtFxDeactivateOther,
    cancelAmpConflict,
    setAmpConflict,
    setExtFxConflict,
  };
}
