import type { AppState, ChannelConfig, PowerMode, Preset } from "@/types";

export type PutChannelResult =
  | { ok: true; state: AppState }
  | { detail: Array<{ channel_id?: number | null; code: string; message: string }> };

export type SwapResult =
  | { ok: true; state: AppState }
  | { detail: string | Array<{ code: string; message: string }> };

export type AutoConfigResult =
  | { ok: true; state: AppState }
  | { detail: string | Array<{ message?: string; code?: string }> };

export interface SwapAmpRoleBody {
  mine_channel_id: number;
  other_channel_id: number;
  role: "preamp" | "poweramp";
  selected_amp_slot: number;
  mine_unified?: boolean;
}

export interface SwapExtFxLoopBody {
  mine_channel_id: number;
  other_channel_id: number;
  selected_ext_fx_loop_slot: number;
}

export interface Backend {
  getState(): Promise<AppState>;
  getPresets(): Promise<{ presets: Preset[] }>;
  /**
   * Live updates when application state changes — analogous to the real stack where the API
   * writes SQLite and the HTTP server’s poll loop pushes `{ type: "state", payload }` over `/ws`.
   * In demo mode, mutations update in-memory state and this channel fires immediately (no WS).
   */
  subscribe(
    onState: (state: AppState) => void,
    onStreamError?: () => void,
  ): () => void;

  patchDevice(
    kind: string,
    slot: number,
    body: Record<string, unknown>,
  ): Promise<{ ok: boolean; state: AppState }>;

  patchAmpPowerMode(
    slot: number,
    power_mode: PowerMode,
  ): Promise<{ ok: boolean; state: AppState }>;

  putChannel(id: number, body: Omit<ChannelConfig, "id">): Promise<PutChannelResult>;

  swapAmpRole(body: SwapAmpRoleBody): Promise<SwapResult>;

  swapExtFxLoop(body: SwapExtFxLoopBody): Promise<SwapResult>;

  getAutoConfigPossible(channelId: number): Promise<{ possible: boolean }>;

  postAutoConfig(channelId: number): Promise<AutoConfigResult>;

  patchTolerance(tolerance_percent: number): Promise<{ ok: boolean; state: AppState }>;

  createPreset(name: string): Promise<{ ok: boolean; id: number }>;

  applyPreset(id: number): Promise<{ ok: boolean; state: AppState }>;

  deletePreset(id: number): Promise<{ ok: boolean }>;

  devPlugJack(jackId: string, plugged: boolean): Promise<{ ok: boolean; state: AppState }>;
}
