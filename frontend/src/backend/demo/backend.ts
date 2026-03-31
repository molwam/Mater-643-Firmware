import type { AppState, ChannelConfig, PowerMode } from "@/types";

import type {
  AutoConfigResult,
  Backend,
  PutChannelResult,
  SwapAmpRoleBody,
  SwapExtFxLoopBody,
  SwapResult,
} from "@/backend/interface";
import { findFirstValidChannelConfig } from "@/backend/demo/autoConfig";
import { createInitialDemoState } from "@/backend/demo/data";
import { ampHasFxLoop, validateAllChannels } from "@/backend/demo/validation";

type PresetRow = {
  id: number;
  name: string;
  created_at: string;
  data: string;
};

function snapshot(state: AppState): AppState {
  const s = structuredClone(state);
  for (const a of s.amps) {
    a.has_fx_loop = ampHasFxLoop(s.jacks, a.slot);
  }
  return s;
}

export function createDemoBackend(): Backend {
  let state: AppState = snapshot(createInitialDemoState());
  const presets: PresetRow[] = [];
  let nextPresetId = 1;
  const listeners = new Set<(s: AppState) => void>();

  /** Same role as the real API’s WS broadcast after SQLite changed (poll loop → all clients). */
  const broadcastState = () => {
    const snap = snapshot(state);
    state = snap;
    for (const cb of listeners) cb(snap);
  };

  return {
    async getState() {
      return snapshot(state);
    },

    async getPresets() {
      return {
        presets: presets.map((p) => ({
          id: p.id,
          name: p.name,
          created_at: p.created_at,
        })),
      };
    },

    subscribe(onState: (s: AppState) => void, _onStreamError?: () => void) {
      onState(snapshot(state));
      listeners.add(onState);
      return () => {
        listeners.delete(onState);
      };
    },

    async patchDevice(kind: string, slot: number, body: Record<string, unknown>) {
      if (kind === "amp") {
        const a = state.amps.find((x) => x.slot === slot);
        if (!a) throw new Error("amp not found");
        if (body.name !== undefined) a.name = String(body.name);
        if (body.ohm_class !== undefined) {
          const v = Number(body.ohm_class);
          if (![4, 8, 16].includes(v)) throw new Error("ohm_class");
          a.ohm_class = v as AppState["amps"][0]["ohm_class"];
        }
        if (body.ohm_confirmed !== undefined) a.ohm_confirmed = Boolean(body.ohm_confirmed);
      } else if (kind === "speaker") {
        const sp = state.speakers.find((x) => x.slot === slot);
        if (!sp) throw new Error("speaker not found");
        if (body.name !== undefined) sp.name = String(body.name);
        if (body.ohm_class !== undefined) {
          const v = Number(body.ohm_class);
          if (![4, 8, 16].includes(v)) throw new Error("ohm_class");
          sp.ohm_class = v as typeof sp.ohm_class;
        }
        if (body.ohm_confirmed !== undefined) sp.ohm_confirmed = Boolean(body.ohm_confirmed);
      } else if (kind === "ext_fx_loop") {
        const e = state.ext_fx_loops.find((x) => x.slot === slot);
        if (!e) throw new Error("ext_fx_loop not found");
        if (body.name !== undefined) e.name = String(body.name);
      } else if (kind === "guitar_input") {
        const g = state.guitar_inputs.find((x) => x.slot === slot);
        if (!g) throw new Error("guitar_input not found");
        if (body.name !== undefined) g.name = String(body.name);
      } else {
        throw new Error("unknown kind");
      }
      broadcastState();
      return { ok: true, state: snapshot(state) };
    },

    async patchAmpPowerMode(slot: number, power_mode: PowerMode) {
      const a = state.amps.find((x) => x.slot === slot);
      if (!a) throw new Error("amp not found");
      a.power_mode = power_mode;
      broadcastState();
      return { ok: true, state: snapshot(state) };
    },

    async putChannel(channelId: number, body: Omit<ChannelConfig, "id">): Promise<PutChannelResult> {
      const ch: ChannelConfig = { id: channelId, ...body };
      const next: AppState = {
        ...state,
        channels: state.channels.map((c) => (c.id === channelId ? ch : c)),
      };
      const errors = validateAllChannels(next);
      if (errors.length > 0) {
        return {
          detail: errors.map((e) => ({
            channel_id: e.channel_id,
            code: e.code,
            message: e.message,
          })),
        };
      }
      state = next;
      broadcastState();
      return { ok: true, state: snapshot(state) };
    },

    async swapAmpRole(body: SwapAmpRoleBody): Promise<SwapResult> {
      const mine = state.channels.find((c) => c.id === body.mine_channel_id);
      const other = state.channels.find((c) => c.id === body.other_channel_id);
      if (!mine || !other) return { detail: "Channel not found" };
      if (body.mine_channel_id === body.other_channel_id) {
        return { detail: "mine_channel_id and other_channel_id must differ" };
      }

      let mineNew: ChannelConfig;
      let otherNew: ChannelConfig;

      if (body.role === "preamp") {
        if (other.preamp_amp_slot !== body.selected_amp_slot) {
          return { detail: "Other channel does not use this preamp slot" };
        }
        const oldMinePre = mine.preamp_amp_slot;
        const oldMinePow = mine.poweramp_amp_slot;
        mineNew = { ...mine, preamp_amp_slot: body.selected_amp_slot };
        if (
          other.preamp_amp_slot !== null &&
          other.poweramp_amp_slot !== null &&
          other.preamp_amp_slot === other.poweramp_amp_slot &&
          other.preamp_amp_slot === body.selected_amp_slot
        ) {
          otherNew = {
            ...other,
            preamp_amp_slot: oldMinePre,
            poweramp_amp_slot: oldMinePow,
          };
        } else {
          otherNew = { ...other, preamp_amp_slot: oldMinePre };
        }
      } else {
        if (other.poweramp_amp_slot !== body.selected_amp_slot) {
          return { detail: "Other channel does not use this poweramp slot" };
        }
        const oldMinePow = mine.poweramp_amp_slot;
        const oldMinePre = mine.preamp_amp_slot;
        if (body.mine_unified) {
          const minePre = ampHasFxLoop(state.jacks, body.selected_amp_slot)
            ? body.selected_amp_slot
            : null;
          mineNew = {
            ...mine,
            poweramp_amp_slot: body.selected_amp_slot,
            preamp_amp_slot: minePre,
          };
        } else {
          mineNew = { ...mine, poweramp_amp_slot: body.selected_amp_slot };
        }
        if (
          other.preamp_amp_slot !== null &&
          other.poweramp_amp_slot !== null &&
          other.preamp_amp_slot === other.poweramp_amp_slot &&
          other.poweramp_amp_slot === body.selected_amp_slot
        ) {
          otherNew = {
            ...other,
            poweramp_amp_slot: oldMinePow,
            preamp_amp_slot: oldMinePre,
          };
        } else {
          otherNew = { ...other, poweramp_amp_slot: oldMinePow };
        }
      }

      const next: AppState = {
        ...state,
        channels: state.channels.map((c) => {
          if (c.id === mine.id) return mineNew;
          if (c.id === other.id) return otherNew;
          return c;
        }),
      };
      const errors = validateAllChannels(next);
      if (errors.length > 0) {
        return {
          detail: errors.map((e) => ({ code: e.code, message: e.message })),
        };
      }
      state = next;
      broadcastState();
      return { ok: true, state: snapshot(state) };
    },

    async swapExtFxLoop(body: SwapExtFxLoopBody): Promise<SwapResult> {
      const mine = state.channels.find((c) => c.id === body.mine_channel_id);
      const other = state.channels.find((c) => c.id === body.other_channel_id);
      if (!mine || !other) return { detail: "Channel not found" };
      if (body.mine_channel_id === body.other_channel_id) {
        return { detail: "mine_channel_id and other_channel_id must differ" };
      }
      if (other.ext_fx_loop_slot !== body.selected_ext_fx_loop_slot) {
        return { detail: "Other channel does not use this Ext-FX-Loop slot" };
      }
      const oldMine = mine.ext_fx_loop_slot;
      const mineNew = { ...mine, ext_fx_loop_slot: body.selected_ext_fx_loop_slot };
      const otherNew = { ...other, ext_fx_loop_slot: oldMine };

      const next: AppState = {
        ...state,
        channels: state.channels.map((c) => {
          if (c.id === mine.id) return mineNew;
          if (c.id === other.id) return otherNew;
          return c;
        }),
      };
      const errors = validateAllChannels(next);
      if (errors.length > 0) {
        return {
          detail: errors.map((e) => ({ code: e.code, message: e.message })),
        };
      }
      state = next;
      broadcastState();
      return { ok: true, state: snapshot(state) };
    },

    async getAutoConfigPossible(channelId: number) {
      const ch = findFirstValidChannelConfig(state, channelId);
      return { possible: ch !== null };
    },

    async postAutoConfig(channelId: number): Promise<AutoConfigResult> {
      const ch = findFirstValidChannelConfig(state, channelId);
      if (ch === null) {
        return {
          detail:
            "Keine gültige automatische Konfiguration möglich. " +
            "Prüfe Gitarren-Input, Amps (FX-Loop, Poweramp-Impedanz), Ext-FX, Lautsprecher " +
            "und andere aktive Kanäle.",
        };
      }
      const next: AppState = {
        ...state,
        channels: state.channels.map((c) => (c.id === channelId ? ch : c)),
      };
      const errors = validateAllChannels(next);
      if (errors.length > 0) {
        return {
          detail: errors.map((e) => ({ code: e.code, message: e.message })),
        };
      }
      state = next;
      broadcastState();
      return { ok: true, state: snapshot(state) };
    },

    async patchTolerance(tolerance_percent: number) {
      state = { ...state, tolerance_percent };
      broadcastState();
      return { ok: true, state: snapshot(state) };
    },

    async createPreset(name: string) {
      const n = name.trim();
      if (!n) return { ok: false, id: 0 };
      if (presets.some((p) => p.name === n)) {
        throw new Error("Preset name already exists");
      }
      const data = JSON.stringify(
        state.channels.map((ch) => ({
          id: ch.id,
          enabled: ch.enabled,
          guitar_input_slot: ch.guitar_input_slot,
          preamp_amp_slot: ch.preamp_amp_slot,
          ext_fx_loop_slot: ch.ext_fx_loop_slot,
          poweramp_amp_slot: ch.poweramp_amp_slot,
          speaker_slots: ch.speaker_slots,
        })),
      );
      const id = nextPresetId++;
      const created_at = new Date().toISOString().replace("T", " ").slice(0, 19);
      presets.push({ id, name: n, created_at, data });
      return { ok: true, id };
    },

    async applyPreset(presetId: number) {
      const row = presets.find((p) => p.id === presetId);
      if (!row) throw new Error("Unknown preset");
      const items = JSON.parse(row.data) as Array<{
        id: number;
        enabled?: boolean;
        guitar_input_slot?: number | null;
        preamp_amp_slot?: number | null;
        ext_fx_loop_slot?: number | null;
        poweramp_amp_slot?: number | null;
        speaker_slots?: number[];
      }>;
      const channels = state.channels.map((c) => {
        const item = items.find((i) => i.id === c.id);
        if (!item) return c;
        return {
          id: item.id,
          enabled: item.enabled ?? false,
          guitar_input_slot: item.guitar_input_slot ?? null,
          preamp_amp_slot: item.preamp_amp_slot ?? null,
          ext_fx_loop_slot: item.ext_fx_loop_slot ?? null,
          poweramp_amp_slot: item.poweramp_amp_slot ?? null,
          speaker_slots: item.speaker_slots ?? [],
        };
      });
      state = { ...state, channels };
      broadcastState();
      return { ok: true, state: snapshot(state) };
    },

    async deletePreset(presetId: number) {
      const ix = presets.findIndex((p) => p.id === presetId);
      if (ix < 0) throw new Error("Unknown preset");
      presets.splice(ix, 1);
      return { ok: true };
    },

    async devPlugJack(jackId: string, plugged: boolean) {
      const j = state.jacks.find((x) => x.id === jackId);
      if (!j) throw new Error(`Jack ${jackId} not found`);
      j.plugged = plugged;
      if (!plugged) {
        if (j.device_kind === "amp") {
          const a = state.amps.find((x) => x.slot === j.device_slot);
          if (a) a.ohm_confirmed = false;
        } else if (j.device_kind === "speaker") {
          const sp = state.speakers.find((x) => x.slot === j.device_slot);
          if (sp) sp.ohm_confirmed = false;
        }
      }
      broadcastState();
      return { ok: true, state: snapshot(state) };
    },
  };
}
