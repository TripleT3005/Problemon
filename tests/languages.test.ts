import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { parseLanguageFile } from "../src/shared/i18n.ts";
import { languages } from "../src/shared/languages.ts";

const languageFolder = new URL("../extension/lang/", import.meta.url);
const files = readdirSync(languageFolder)
  .filter((name) => name.endsWith(".lang"))
  .sort();
const english = parseLanguageFile(readFileSync(new URL("en.lang", languageFolder), "utf8"));

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{([^{}]*)\}/g)].map((match) => match[1] ?? "").sort();
}

/** Keys the code builds from a value, such as severity.${level}. */
const dynamicKeys = [
  ...[0, 1, 2, 3, 4, 5].map((level) => `severity.${level}`),
  ...["day", "hour", "minute", "second"].map((unit) => `duration.${unit}`),
  ...["network", "timeout", "redirect", "http", "response", "api", "notConfigured", "permission"].map((kind) => `error.${kind}`),
];

function usedKeys(): string[] {
  const keys = new Set(dynamicKeys);
  const sources = readdirSync(new URL("../src/", import.meta.url), { recursive: true })
    .filter((name) => name.endsWith(".ts"))
    .map((name) => readFileSync(new URL(`../src/${name.replaceAll("\\", "/")}`, import.meta.url), "utf8"));
  const pages = readdirSync(new URL("../extension/pages/", import.meta.url)).map((name) =>
    readFileSync(new URL(`../extension/pages/${name}`, import.meta.url), "utf8"),
  );
  for (const source of sources) {
    for (const match of source.matchAll(/\bt\(\s*"([a-z0-9_.]+)"/gi)) {
      keys.add(match[1] ?? "");
    }
    for (const match of source.matchAll(/"((?:options|popup|badge|column|error|severity)\.[a-zA-Z0-9_.]+)"/g)) {
      keys.add(match[1] ?? "");
    }
  }
  for (const page of pages) {
    for (const match of page.matchAll(/data-text(?:-[a-z]+)?="([^"]+)"/g)) {
      keys.add(match[1] ?? "");
    }
  }
  return [...keys].sort();
}

describe("language files", () => {
  test("the language list matches the files and their names", () => {
    assert.deepEqual(
      languages.map((language) => `${language.code}.lang`),
      files,
    );
    for (const language of languages) {
      const entries = parseLanguageFile(readFileSync(new URL(`${language.code}.lang`, languageFolder), "utf8"));
      assert.equal(entries.get("language.name"), language.name, language.code);
    }
  });

  test("every text used in the code exists in English", () => {
    const missing = usedKeys().filter((key) => !english.has(key));
    assert.deepEqual(missing, []);
  });

  test("every language has only English keys with the same placeholders", () => {
    for (const file of files) {
      const entries = parseLanguageFile(readFileSync(new URL(file, languageFolder), "utf8"));
      for (const [key, value] of entries) {
        if (key === "language.fallback" || key === "language.direction") {
          continue;
        }
        const englishText = english.get(key);
        assert.ok(englishText !== undefined, `${file}: ${key} is not in en.lang`);
        assert.deepEqual(placeholders(value), placeholders(englishText), `${file}: ${key}`);
      }
    }
  });

  test("German has every text", () => {
    const german = parseLanguageFile(readFileSync(new URL("de.lang", languageFolder), "utf8"));
    assert.deepEqual(
      [...english.keys()].filter((key) => !german.has(key)),
      [],
    );
  });
});
