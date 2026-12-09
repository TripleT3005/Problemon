import type { LanguageInfo } from "./i18n.ts";

// Languages
/** The files in extension/lang; a test checks that this list matches them. */
export const languages: readonly LanguageInfo[] = [
  { code: "de", name: "Deutsch" },
  { code: "en", name: "English" },
];

export const languageCodes: readonly string[] = languages.map((language) => language.code);
