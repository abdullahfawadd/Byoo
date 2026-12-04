export const light = {
  primary: "#4438a9", primaryDeep: "#342784", lavender: "#eeeaff",
  background: "#F6F5F1", surface: "#FFFFFF", elevated: "#e7e7eb",
  text: "#171719", muted: "#5c5b60", border: "#d7d6dd",
  coral: "#FF725E", citrus: "#ffd7a5", accentInk: "#171719", onPrimary: "#FFFFFF",
  success: "#3c4f9e", warning: "#A86216", error: "#BC3549", info: "#2769C9",
} as const;

export const dark = {
  primary: "#c9bdff", primaryDeep: "#BEB7FF", lavender: "#292639",
  background: "#131215", surface: "#1c1b1f", elevated: "#26252a",
  text: "#F4F3F0", muted: "#b1b0b7", border: "#3a393e",
  coral: "#FF9586", citrus: "#ffe1bc", accentInk: "#171719", onPrimary: "#171719",
  success: "#b9c8ff", warning: "#F8C27C", error: "#FF9DB1", info: "#8BBAFF",
} as const;

export type Palette = { [K in keyof typeof light]: string };
export const partnerMarkPaths = [
  "M4 3h14.8C26 3 30 6.9 30 12c0 2.6-1 4.6-2.8 6.1l-5.4-3.2c1.2-.8 1.8-1.7 1.8-2.9 0-2-1.7-3.3-4.7-3.3H10v4.1l-6-3.5z",
  "M4 12.3l6 3.5V24h8.5c3.2 0 5-1.1 5-3.4 0-1.3-.8-2.3-2.6-3.3l-8.3-4.8v-1.8h6l6.4 3.8c3.3 1.9 5.2 3.9 5.2 7.2 0 5.1-4.2 8.1-11.2 8.1H4z",
] as const;
