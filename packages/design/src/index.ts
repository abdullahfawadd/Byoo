export const light = {
  primary: "#145940",
  primaryDeep: "#0e412e",
  lavender: "#e6f2ec",
  background: "#f8f6f0",
  surface: "#ffffff",
  elevated: "#efebe1",
  text: "#181715",
  muted: "#5c574f",
  border: "#e3ddd1",
  coral: "#f2a68a",
  citrus: "#f3e1b6",
  accentInk: "#181715",
  onPrimary: "#ffffff",
  success: "#145940",
  warning: "#9a5b13",
  error: "#b83227",
  info: "#1d5b79",
} as const;

export const dark = {
  primary: "#63d4a5",
  primaryDeep: "#8ce2be",
  lavender: "#1a2b24",
  background: "#12110f",
  surface: "#1b1916",
  elevated: "#26231e",
  text: "#f4f1ea",
  muted: "#a8a196",
  border: "#322e28",
  coral: "#f2a68a",
  citrus: "#f3e1b6",
  accentInk: "#181715",
  onPrimary: "#0e1a14",
  success: "#63d4a5",
  warning: "#f2c178",
  error: "#f2948a",
  info: "#7ec4de",
} as const;

export const radii = {
  xs: 8,
  sm: 12,
  md: 18,
  lg: 26,
  xl: 34,
  pill: 999,
} as const;

export type Palette = { [K in keyof typeof light]: string };

export const partnerMarkPaths = [
  "M4 3h14.8C26 3 30 6.9 30 12c0 2.6-1 4.6-2.8 6.1l-5.4-3.2c1.2-.8 1.8-1.7 1.8-2.9 0-2-1.7-3.3-4.7-3.3H10v4.1l-6-3.5z",
  "M4 12.3l6 3.5V24h8.5c3.2 0 5-1.1 5-3.4 0-1.3-.8-2.3-2.6-3.3l-8.3-4.8v-1.8h6l6.4 3.8c3.3 1.9 5.2 3.9 5.2 7.2 0 5.1-4.2 8.1-11.2 8.1H4z",
] as const;
