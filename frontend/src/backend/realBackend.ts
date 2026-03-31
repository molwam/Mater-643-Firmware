import type { AppState, ChannelConfig, PowerMode, Preset } from "@/types";

import type {
  AutoConfigResult,
  Backend,
  PutChannelResult,
  SwapAmpRoleBody,
  SwapExtFxLoopBody,
  SwapResult,
} from "@/backend/interface";

const BASE = import.meta.env.DEV ? "http://127.0.0.1:8000" : "";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  return r.json() as Promise<T>;
}

function wsUrl(): string {
  if (import.meta.env.DEV) return "ws://127.0.0.1:8000/ws";
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}/ws`;
}

export function createRealBackend(): Backend {
  return {
    getState: () => api<AppState>("/api/state"),

    getPresets: () => api<{ presets: Preset[] }>("/api/presets"),

    subscribe(onState: (state: AppState) => void, onStreamError?: () => void) {
      const ws = new WebSocket(wsUrl());
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as { type?: string; payload?: AppState };
          if (msg.type === "state" && msg.payload) onState(msg.payload);
        } catch {
          /* ignore */
        }
      };
      ws.onerror = () => {
        onStreamError?.();
      };
      return () => {
        ws.close();
      };
    },

    patchDevice: (kind: string, slot: number, body: Record<string, unknown>) =>
      api<{ ok: boolean; state: AppState }>(`/api/devices/${kind}/${slot}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),

    patchAmpPowerMode: (slot: number, power_mode: PowerMode) =>
      api<{ ok: boolean; state: AppState }>(`/api/devices/amp/${slot}/power-mode`, {
        method: "PATCH",
        body: JSON.stringify({ power_mode }),
      }),

    putChannel: (id: number, body: Omit<ChannelConfig, "id">) =>
      api<PutChannelResult>(`/api/channels/${id}`, {
        method: "PUT",
        body: JSON.stringify(body),
      }),

    swapAmpRole: (body: SwapAmpRoleBody) =>
      api<SwapResult>("/api/channels/swap-amp-role", {
        method: "POST",
        body: JSON.stringify(body),
      }),

    swapExtFxLoop: (body: SwapExtFxLoopBody) =>
      api<SwapResult>("/api/channels/swap-ext-fx-loop", {
        method: "POST",
        body: JSON.stringify(body),
      }),

    getAutoConfigPossible: (channelId: number) =>
      api<{ possible: boolean }>(`/api/channels/${channelId}/auto-config-possible`),

    postAutoConfig: (channelId: number) =>
      api<AutoConfigResult>(`/api/channels/${channelId}/auto-config`, { method: "POST" }),

    patchTolerance: (tolerance_percent: number) =>
      api<{ ok: boolean; state: AppState }>("/api/settings/tolerance", {
        method: "PATCH",
        body: JSON.stringify({ tolerance_percent }),
      }),

    createPreset: (name: string) =>
      api<{ ok: boolean; id: number }>("/api/presets", {
        method: "POST",
        body: JSON.stringify({ name }),
      }),

    applyPreset: (id: number) =>
      api<{ ok: boolean; state: AppState }>(`/api/presets/${id}/apply`, { method: "POST" }),

    deletePreset: (id: number) =>
      api<{ ok: boolean }>(`/api/presets/${id}`, { method: "DELETE" }),

    devPlugJack: (jackId: string, plugged: boolean) =>
      api<{ ok: boolean; state: AppState }>(`/api/dev/jacks/${jackId}/plug`, {
        method: "POST",
        body: JSON.stringify({ plugged }),
      }),
  };
}
