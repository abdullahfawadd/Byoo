export const light = {
  primary: "#254edb",
  primaryDeep: "#1a3bb3",
  lavender: "#eef3ff",
  background: "#fafbfe",
  surface: "#ffffff",
  elevated: "#f2f4fa",
  text: "#0e121b",
  muted: "#525a6b",
  border: "#e2e6f0",
  coral: "#f0a994",
  citrus: "#dce7ff",
  accentInk: "#0e121b",
  onPrimary: "#ffffff",
  success: "#0f766e",
  warning: "#9a5b13",
  error: "#c23030",
  info: "#254edb",
} as const;

export const dark = {
  primary: "#93b4ff",
  primaryDeep: "#b8ceff",
  lavender: "#1a2338",
  background: "#0b0e14",
  surface: "#121620",
  elevated: "#1b2130",
  text: "#f3f5fa",
  muted: "#9aa3b8",
  border: "#262f42",
  coral: "#f0a994",
  citrus: "#dce7ff",
  accentInk: "#0e121b",
  onPrimary: "#0b0e14",
  success: "#4fd1c5",
  warning: "#f6c177",
  error: "#f59b9b",
  info: "#93b4ff",
} as const;

export type Palette = { [K in keyof typeof light]: string };

export const partnerMarkPaths = [
  "M4 3h14.8C26 3 30 6.9 30 12c0 2.6-1 4.6-2.8 6.1l-5.4-3.2c1.2-.8 1.8-1.7 1.8-2.9 0-2-1.7-3.3-4.7-3.3H10v4.1l-6-3.5z",
  "M4 12.3l6 3.5V24h8.5c3.2 0 5-1.1 5-3.4 0-1.3-.8-2.3-2.6-3.3l-8.3-4.8v-1.8h6l6.4 3.8c3.3 1.9 5.2 3.9 5.2 7.2 0 5.1-4.2 8.1-11.2 8.1H4z",
] as const;
