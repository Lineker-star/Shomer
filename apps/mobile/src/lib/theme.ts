import * as SecureStore from "expo-secure-store";

const light = {
  bg: "#FFFFFF",
  surface: "#FFFFFF",
  surface2: "#F1F4FC",
  border: "#D9E0F0",
  primary: "#6D28D9",
  navy: "#0B1F4D",
  text: "#0B1533",
  text2: "#3A4566",
  muted: "#566080",
  danger: "#B91C1C",
  kidsBg: "#E0F2FE",
};
const dark: typeof light = {
  bg: "#0A1128",
  surface: "#111A3A",
  surface2: "#1A2552",
  border: "#2C3A6B",
  primary: "#7C3AED",
  navy: "#0B1F4D",
  text: "#EEF2FF",
  text2: "#BAC4E6",
  muted: "#A0ACD2",
  danger: "#F87171",
  kidsBg: "#0C2A4A",
};

const KEY = "shomer-theme";
export type Mode = "light" | "dark";

function stored(): Mode {
  try {
    return SecureStore.getItem(KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

/** The visitor's choice, read once at start (dark by default, like the website). Changing it applies on the next app start because styles are created once. */
export const mode: Mode = stored();
export const c = mode === "dark" ? dark : light;
export function saveMode(next: Mode): void {
  try {
    SecureStore.setItem(KEY, next);
  } catch {
    /* keep the current mode */
  }
}
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
