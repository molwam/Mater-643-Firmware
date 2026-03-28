/**
 * Zentrale Design-Tokens: nur diese Werte für Farbe & Typografie im UI verwenden.
 * Styled Components beziehen sich auf `theme` (siehe theme.ts); keine Hex-/rgb-Werte in Komponenten.
 */
export const color = {
  bgPage: "#121218",
  bgElevated: "#16161c",
  surface: "#1c1c24",
  surfaceMuted: "#1a1a22",
  border: "#2a2a36",
  borderStrong: "#3d3d4d",
  controlBg: "#25252f",
  controlBorder: "#3d3d4d",
  controlHover: "#2f2f3a",
  text: "#e8e8ec",
  textOnPrimaryArea: "#e8e8f0",
  textMuted: "#888898",
  textLabel: "#9898a8",
  textHeadingSecondary: "#b0b0c0",
  textHint: "#8a8a9a",
  textPlaceholder: "#666666",
  accentLink: "#a0c0ff",
  error: "#e07070",
  danger: "#c06060",
  dangerHoverBg: "#3a2020",
  successBorder: "#4a8a5c",
  successBg: "#1e3d28",
  successText: "#7dcea0",
  warnBg: "#3d3118",
  warnText: "#e8c26e",
  warnBorder: "#8a6a2a",
  warnChipBg: "#2d2618",
  warnChipHover: "#3a3220",
  overlay: "rgba(0, 0, 0, 0.55)",
  overlayLight: "rgba(0, 0, 0, 0.5)",
  shadowModal: "rgba(0, 0, 0, 0.45)",
  modalClose: "#a0a0b0",
  inactiveHoverBg: "#22222c",
  inactiveHoverBorder: "#34344a",
  focusRing: "#5a7a9a",
  primaryHoverBg: "#254d32",
  transparent: "transparent",
} as const;

export const fontFamily = {
  sans: "system-ui, -apple-system, sans-serif",
} as const;

export const fontSize = {
  xs: "0.75rem",
  sm: "0.8rem",
  sm2: "0.85rem",
  md: "0.9rem",
  md2: "0.95rem",
  lg: "1rem",
  xl: "1.05rem",
  xxl: "1.35rem",
  title: "1.4rem",
} as const;

export const fontWeight = {
  normal: 400,
  medium: 500,
  semibold: 600,
} as const;

export const lineHeight = {
  tight: 1.35,
  snug: 1.4,
  normal: 1.5,
} as const;

export const space = {
  none: "0",
  px: "1px",
  0.5: "0.15rem",
  1: "0.2rem",
  2: "0.25rem",
  3: "0.3rem",
  4: "0.35rem",
  5: "0.4rem",
  6: "0.45rem",
  7: "0.5rem",
  8: "0.55rem",
  9: "0.65rem",
  10: "0.75rem",
  12: "1rem",
  13: "1.1rem",
  14: "1.25rem",
  15: "1.5rem",
  16: "2rem",
} as const;

export const size = {
  inputNarrow: "5rem",
  presetInputMin: "10rem",
  inactiveAdd: "2.5rem",
  inactiveIcon: "1.25rem",
  modalMax: "40rem",
  dialogMax: "24rem",
} as const;

export const radius = {
  xs: "4px",
  sm: "6px",
  md: "8px",
  lg: "10px",
  pill: "12px",
} as const;

export const zIndex = {
  modal: 50,
  dialog: 60,
} as const;
