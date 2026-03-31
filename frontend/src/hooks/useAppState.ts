import { useCallback, useEffect, useState } from "react";

import { backend } from "@/backend/bootstrap";
import type { AppState, Preset } from "@/types";

export function useAppState() {
  const [state, setState] = useState<AppState | null>(null);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refreshPresets = useCallback(async () => {
    try {
      const r = await backend.getPresets();
      setPresets(r.presets ?? []);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    let alive = true;

    backend
      .getState()
      .then((s) => {
        if (alive) setState(s);
      })
      .catch(() => setError("API nicht erreichbar"));

    void refreshPresets();

    const unsub = backend.subscribe(
      (s) => {
        if (alive) setState(s);
      },
      () => {
        if (alive) setError((e) => e ?? "WebSocket-Fehler");
      },
    );

    return () => {
      alive = false;
      unsub();
    };
  }, [refreshPresets]);

  const updateState = useCallback((s: AppState) => setState(s), []);

  return { state, presets, error, setError, refreshPresets, updateState };
}
