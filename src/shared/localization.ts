import { type LoadedLanguage, loadLanguage, resolveLanguage } from "./i18n.ts";
import { languageCodes } from "./languages.ts";

// Languages
export function automaticLanguage(): string {
  return resolveLanguage("", chrome.i18n.getUILanguage(), languageCodes);
}

export async function loadTexts(preference: string): Promise<LoadedLanguage> {
  const code = resolveLanguage(preference, chrome.i18n.getUILanguage(), languageCodes);
  return loadLanguage(code, readLanguageFile);
}

async function readLanguageFile(code: string): Promise<string> {
  const response = await fetch(chrome.runtime.getURL(`lang/${code}.lang`));
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.text();
}

// Pages
export function applyLanguage(language: LoadedLanguage): void {
  document.documentElement.lang = language.code;
  document.documentElement.dir = language.direction;
}
