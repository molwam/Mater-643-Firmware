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

const BASE = import.meta.env.DEV ? "http://127.0.0.1:8000" : "";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  return r.json() as Promise<T>;
}

export const getState = () => api<AppState>("/api/state");

export const patchDevice = (kind: string, slot: number, body: Record<string, unknown>) =>
  api<{ ok: boolean; state: AppState }>(`/api/devices/${kind}/${slot}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });

export const patchAmpPowerMode = (slot: number, power_mode: PowerMode) =>
  api<{ ok: boolean; state: AppState }>(`/api/devices/amp/${slot}/power-mode`, {
    method: "PATCH",
    body: JSON.stringify({ power_mode }),
  });

export const putChannel = (id: number, body: Omit<ChannelConfig, "id">) =>
  api<{ ok: boolean; state: AppState } | { detail: Array<{ code: string; message: string }> }>(
    `/api/channels/${id}`,
    { method: "PUT", body: JSON.stringify(body) },
  );

/** Atomarer Amp-Rollen-Tausch zwischen zwei Kanälen (eine Validierung, eine Transaktion). */
export const swapAmpRole = (body: {
  mine_channel_id: number;
  other_channel_id: number;
  role: "preamp" | "poweramp";
  selected_amp_slot: number;
  mine_unified?: boolean;
}) =>
  api<
    { ok: boolean; state: AppState } | { detail: string | Array<{ code: string; message: string }> }
  >("/api/channels/swap-amp-role", { method: "POST", body: JSON.stringify(body) });

/** Atomarer Ext-FX-Loop-Tausch zwischen zwei Kanälen (eine Validierung, eine Transaktion). */
export const swapExtFxLoop = (body: {
  mine_channel_id: number;
  other_channel_id: number;
  selected_ext_fx_loop_slot: number;
}) =>
  api<
    { ok: boolean; state: AppState } | { detail: string | Array<{ code: string; message: string }> }
  >("/api/channels/swap-ext-fx-loop", { method: "POST", body: JSON.stringify(body) });

/** Ob für diesen Kanal überhaupt eine gültige Konfiguration existiert (gleiche Suche wie Auto-Config). */
export const getAutoConfigPossible = (channelId: number) =>
  api<{ possible: boolean }>(`/api/channels/${channelId}/auto-config-possible`);

/** Erste gültige Konfiguration setzen und Kanal aktivieren (Backend-Suche). */
export const postAutoConfig = (channelId: number) =>
  api<
    | { ok: boolean; state: AppState }
    | { detail: string | Array<{ message?: string; code?: string }> }
  >(`/api/channels/${channelId}/auto-config`, { method: "POST" });

export const patchTolerance = (tolerance_percent: number) =>
  api<{ ok: boolean; state: AppState }>("/api/settings/tolerance", {
    method: "PATCH",
    body: JSON.stringify({ tolerance_percent }),
  });

export const getPresets = () => api<{ presets: Preset[] }>("/api/presets");

export const createPreset = (name: string) =>
  api<{ ok: boolean; id: number }>("/api/presets", {
    method: "POST",
    body: JSON.stringify({ name }),
  });

export const applyPreset = (id: number) =>
  api<{ ok: boolean; state: AppState }>(`/api/presets/${id}/apply`, { method: "POST" });

export const deletePreset = (id: number) =>
  api<{ ok: boolean }>(`/api/presets/${id}`, { method: "DELETE" });

export const devPlugJack = (jackId: string, plugged: boolean) =>
  api<{ ok: boolean; state: AppState }>(`/api/dev/jacks/${jackId}/plug`, {
    method: "POST",
    body: JSON.stringify({ plugged }),
  });

export function wsUrl(): string {
  if (import.meta.env.DEV) return "ws://127.0.0.1:8000/ws";
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}/ws`;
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
