import { useCallback, useState } from "react";

import type { AppState } from "../api";

import { patchDevice } from "../api";

export function useEditableName(
  kind: string,
  slot: number,
  currentName: string,
  onUpdate: (s: AppState) => void,
) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(currentName);

  const saveName = useCallback(async () => {
    const r = await patchDevice(kind, slot, { name });
    if ("state" in r) onUpdate(r.state);
    setEditing(false);
  }, [kind, slot, name, onUpdate]);

  const startEdit = useCallback(() => {
    setEditing(true);
    setName(currentName);
  }, [currentName]);

  return { editing, name, setName, setEditing, saveName, startEdit };
}
