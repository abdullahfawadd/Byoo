export const light = {
  primary: "#161618", primaryDeep: "#303036", lavender: "#f5f5f7",
  background: "#ffffff", surface: "#ffffff", elevated: "#f2f2f5",
  text: "#161618", muted: "#54545b", border: "#dedee3",
  coral: "#e5a699", citrus: "#e2e9f7", accentInk: "#161618", onPrimary: "#ffffff",
  success: "#2454b4", warning: "#85521f", error: "#a43738", info: "#2454b4",
} as const;

export const dark = {
  primary: "#f5f5f7", primaryDeep: "#e4e4e9", lavender: "#2a2a2e",
  background: "#151517", surface: "#202023", elevated: "#2a2a2e",
  text: "#f5f5f7", muted: "#b9b9c0", border: "#3c3c42",
  coral: "#e5a699", citrus: "#e2e9f7", accentInk: "#161618", onPrimary: "#161618",
  success: "#a9c3ff", warning: "#f1bf87", error: "#f0a6a5", info: "#a9c3ff",
} as const;

export type Palette = { [K in keyof typeof light]: string };
export const partnerMarkPaths = [
  "M4 3h14.8C26 3 30 6.9 30 12c0 2.6-1 4.6-2.8 6.1l-5.4-3.2c1.2-.8 1.8-1.7 1.8-2.9 0-2-1.7-3.3-4.7-3.3H10v4.1l-6-3.5z",
  "M4 12.3l6 3.5V24h8.5c3.2 0 5-1.1 5-3.4 0-1.3-.8-2.3-2.6-3.3l-8.3-4.8v-1.8h6l6.4 3.8c3.3 1.9 5.2 3.9 5.2 7.2 0 5.1-4.2 8.1-11.2 8.1H4z",
] as const;
