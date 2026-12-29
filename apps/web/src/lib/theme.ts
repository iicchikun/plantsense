import { color } from "@repo/ui/tokens";

export type Theme = "light" | "dark";

const KEY = "theme";
const CHANGED = "themechange";
const DARK_QUERY = "(prefers-color-scheme: dark)";

// Runs before the first paint, so a saved theme never flashes the other one
export const THEME_SCRIPT = `try{const t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch{}`;

export function currentTheme(): Theme {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "light" || chosen === "dark") return chosen;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

export function subscribeToTheme(onChange: () => void) {
  const device = window.matchMedia(DARK_QUERY);
  device.addEventListener("change", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    device.removeEventListener("change", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

// Keeps the phone's browser bar in step with the page
export const paintBrowserBar = (theme: Theme) =>
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((meta) => meta.setAttribute("content", color[theme].page));

export function chooseTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage can be blocked; the choice then lasts until the page closes
  }
  window.dispatchEvent(new Event(CHANGED));
}
