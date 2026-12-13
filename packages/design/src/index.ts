export const light = {
  primary: "#13513c",
  primaryDeep: "#103d30",
  lavender: "#e1efdf",
  background: "#fbfaf4",
  surface: "#ffffff",
  elevated: "#f1efe3",
  text: "#182d25",
  muted: "#526258",
  border: "#dce2d6",
  coral: "#ffaa80",
  citrus: "#ffe295",
  accentInk: "#182d25",
  onPrimary: "#ffffff",
  success: "#13513c",
  warning: "#9a5b13",
  error: "#b83227",
  info: "#1d5b79",
} as const;

export const dark = {
  primary: "#9edeb9",
  primaryDeep: "#c3f4d4",
  lavender: "#223d31",
  background: "#101d18",
  surface: "#192922",
  elevated: "#23372c",
  text: "#f4f1ea",
  muted: "#a8a196",
  border: "#322e28",
  coral: "#ffaa80",
  citrus: "#ffe295",
  accentInk: "#182d25",
  onPrimary: "#141c27",
  success: "#9edeb9",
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
