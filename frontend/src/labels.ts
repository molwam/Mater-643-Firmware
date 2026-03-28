/**
 * Display names for routing UI: use configured name, else a stable default (no "Slot 0").
 */

export type UnitKind = "guitar" | "amp" | "speaker" | "ext_fx";

/**
 * Interne 0-basierte Indizes (Slot, Kanal-ID, …) → Zahl ab 1 für die Anzeige.
 */
export function userIndex1(n: number): number {
  return n + 1;
}

export function unitLabel(kind: UnitKind, slot: number, name: string | null | undefined): string {
  const n = (name ?? "").trim();
  if (n) return n;
  const num = userIndex1(slot);
  switch (kind) {
    case "guitar":
      return `Gitarre ${num}`;
    case "amp":
      return `Amp ${num}`;
    case "speaker":
      return `Lautsprecher ${num}`;
    case "ext_fx":
      return `Ext FX ${num}`;
  }
}

/**
 * Jack-ID wie `amp:0:amp_signal_out` für die Anzeige: Slot 1-basiert, ohne Doppelpunkte.
 */
export function formatJackIdForDisplay(id: string): string {
  const parts = id.split(":");
  if (parts.length >= 2) {
    const slot = Number(parts[1]);
    if (!Number.isNaN(slot)) parts[1] = String(userIndex1(slot));
  }
  return parts.join(" ").replace(/_/g, " ");
}
