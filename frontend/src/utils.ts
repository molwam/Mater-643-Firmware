import type { JackInfo } from "@/types";

export function jackPlugged(jacks: JackInfo[], kind: string, slot: number, type: string): boolean {
  return jacks.some(
    (j) => j.device_kind === kind && j.device_slot === slot && j.jack_type === type && j.plugged,
  );
}
