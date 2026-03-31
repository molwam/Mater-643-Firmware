import { useMemo } from "react";

import type { AppState } from "@/types";

export function useInactiveChannelsMeta(state: AppState | null) {
  const disabledSorted = useMemo(() => {
    if (!state) return [];
    return [...state.channels].filter((c) => !c.enabled).sort((a, b) => a.id - b.id);
  }, [state]);

  const firstInactive = disabledSorted[0];
  const firstInactiveId = firstInactive?.id;

  const autoconfigStateKey = useMemo(() => {
    if (!state) return "";
    return JSON.stringify({
      channels: state.channels,
      jacks: state.jacks,
      amps: state.amps,
      speakers: state.speakers,
      ext_fx_loops: state.ext_fx_loops,
      guitar_inputs: state.guitar_inputs,
      tolerance_percent: state.tolerance_percent,
    });
  }, [state]);

  return { disabledSorted, firstInactive, firstInactiveId, autoconfigStateKey };
}
