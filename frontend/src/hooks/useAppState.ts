import { useCallback, useEffect, useRef, useState } from "react";

import type { AppState, Preset } from "../api";

import { getPresets, getState, wsUrl } from "../api";

export function useAppState() {
  const [state, setState] = useState<AppState | null>(null);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const refreshPresets = useCallback(async () => {
    try {
      const r = await getPresets();
      setPresets(r.presets ?? []);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    let alive = true;

    getState()
      .then((s) => {
        if (alive) setState(s);
      })
      .catch(() => setError("API nicht erreichbar"));

    refreshPresets();

    const ws = new WebSocket(wsUrl());
    wsRef.current = ws;
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "state") setState(msg.payload as AppState);
      } catch {
        /* ignore */
      }
    };
    ws.onerror = () => setError((e) => e ?? "WebSocket-Fehler");

    return () => {
      alive = false;
      ws.close();
    };
  }, [refreshPresets]);

  const updateState = useCallback((s: AppState) => setState(s), []);

  return { state, presets, error, setError, refreshPresets, updateState };
}
