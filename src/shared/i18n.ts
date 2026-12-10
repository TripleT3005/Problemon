// Types
export type TextValues = Readonly<Record<string, string | number>>;
export type ReadLanguageFile = (code: string) => Promise<string>;

export interface LanguageInfo {
  readonly code: string;
  readonly name: string;
}

export interface LoadedLanguage {
  readonly code: string;
  readonly direction: "ltr" | "rtl";
}

// Constants
export const englishCode = "en";
const fallbackKey = "language.fallback";
const directionKey = "language.direction";
const keyPattern = /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/;

// State
let texts: ReadonlyMap<string, string> = new Map();

// Texts
export function t(key: string, values: TextValues = {}): string {
  const text = texts.get(key) ?? key;
  // One pass, so that a value with braces, such as a message from Zabbix, is not read as another placeholder.
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    const value = values[name];
    return value === undefined ? placeholder : String(value);
  });
}

export function setTexts(entries: Iterable<readonly [string, string]>): void {
  texts = new Map(entries);
}

export function parseLanguageFile(content: string): Map<string, string> {
  const entries = new Map<string, string>();
  for (const line of content.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const trimmed = line.trim();
    const separator = trimmed.indexOf("=");
    if (trimmed === "" || trimmed.startsWith("#") || separator < 0) {
      continue;
    }
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();
    if (keyPattern.test(key) && value !== "") {
      entries.set(key, value.replaceAll("\\n", "\n"));
    }
  }
  return entries;
}

// Language choice
/** The language set in the settings, otherwise the browser language or its base language, otherwise English. */
export function resolveLanguage(preference: string, browserLanguage: string, available: readonly string[]): string {
  const find = (code: string): string | undefined => available.find((item) => item.toLowerCase() === code.toLowerCase());
  const chosen = preference === "" ? undefined : find(preference);
  if (chosen !== undefined) {
    return chosen;
  }
  const parts = browserLanguage.replaceAll("_", "-").split("-");
  for (let length = parts.length; length > 0; length -= 1) {
    const match = find(parts.slice(0, length).join("-"));
    if (match !== undefined) {
      return match;
    }
  }
  return englishCode;
}

// Loading
/** Loads a language with its fallback chain; every missing text falls back on its own, finally to English. */
export async function loadLanguage(code: string, readFile: ReadLanguageFile): Promise<LoadedLanguage> {
  const layers: Map<string, string>[] = [];
  const visited = new Set<string>();
  let next: string | undefined = code;
  while (next !== undefined && !visited.has(next)) {
    visited.add(next);
    const layer = parseLanguageFile(await readOptional(readFile, next));
    layers.push(layer);
    next = layer.get(fallbackKey) ?? (next === englishCode ? undefined : englishCode);
  }
  const merged = new Map<string, string>();
  // English first, so that each language further up the chain overrides the texts it has.
  for (const layer of [...layers].reverse()) {
    for (const [key, value] of layer) {
      merged.set(key, value);
    }
  }
  setTexts(merged);
  return { code, direction: layers[0]?.get(directionKey) === "rtl" ? "rtl" : "ltr" };
}

async function readOptional(readFile: ReadLanguageFile, code: string): Promise<string> {
  try {
    return await readFile(code);
  } catch {
    return "";
  }
}

// Pages
export function translatePage(root: ParentNode = document): void {
  for (const element of root.querySelectorAll<HTMLElement>("[data-text]")) {
    element.textContent = t(element.dataset["text"] ?? "");
  }
  for (const element of root.querySelectorAll<HTMLElement>("[data-text-title]")) {
    element.title = t(element.dataset["textTitle"] ?? "");
  }
  for (const element of root.querySelectorAll<HTMLElement>("[data-text-label]")) {
    element.setAttribute("aria-label", t(element.dataset["textLabel"] ?? ""));
  }
  for (const element of root.querySelectorAll<HTMLInputElement>("[data-text-placeholder]")) {
    element.placeholder = t(element.dataset["textPlaceholder"] ?? "");
  }
}
