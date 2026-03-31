import {
  color,
  fontFamily,
  fontSize,
  fontWeight,
  lineHeight,
  radius,
  size,
  space,
  zIndex,
} from "@/theme/tokens";

export const appTheme = {
  color,
  fontFamily,
  fontSize,
  fontWeight,
  lineHeight,
  radius,
  size,
  space,
  zIndex,
} as const;

export type AppTheme = typeof appTheme;
