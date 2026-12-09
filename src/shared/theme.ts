import type { ThemePreference } from "./settings.ts";

// Theme
/** The style sheets follow the browser through color-scheme; a fixed choice overrides it. */
export function applyTheme(preference: ThemePreference): void {
  const root = document.documentElement;
  if (preference === "auto") {
    delete root.dataset["theme"];
  } else {
    root.dataset["theme"] = preference;
  }
}
