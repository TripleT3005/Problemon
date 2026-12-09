import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { loadLanguage, parseLanguageFile, resolveLanguage, t } from "../src/shared/i18n.ts";

describe("parseLanguageFile", () => {
  test("reads key = text lines and skips comments and broken lines", () => {
    const entries = parseLanguageFile("﻿# comment\nfirst.key = Hello {name}\n\nbroken line\nsecond.key=Line\\nbreak\nnot a key = text\nempty.key =\n");
    assert.deepEqual(
      [...entries],
      [
        ["first.key", "Hello {name}"],
        ["second.key", "Line\nbreak"],
      ],
    );
  });
});

describe("resolveLanguage", () => {
  const available = ["de", "en", "pt-BR"];

  test("prefers the language chosen in the settings", () => {
    assert.equal(resolveLanguage("de", "en-US", available), "de");
  });

  test("follows the browser language or its base language", () => {
    assert.equal(resolveLanguage("", "de-DE", available), "de");
    assert.equal(resolveLanguage("", "pt_BR", available), "pt-BR");
    assert.equal(resolveLanguage("", "en-GB", available), "en");
  });

  test("falls back to English", () => {
    assert.equal(resolveLanguage("", "fr-FR", available), "en");
    assert.equal(resolveLanguage("xx", "fr", available), "en");
  });
});

describe("loadLanguage", () => {
  const files: Record<string, string> = {
    en: "a.one = One\na.two = Two\na.three = Three",
    de: "language.fallback = de-AT\na.one = Eins",
    "de-AT": "a.two = Zwoa",
    ar: "language.direction = rtl\na.one = واحد",
  };
  const read = async (code: string) => {
    const content = files[code];
    if (content === undefined) {
      throw new Error("missing");
    }
    return content;
  };

  test("fills every missing text from the fallback chain and finally English", async () => {
    const loaded = await loadLanguage("de", read);
    assert.deepEqual(loaded, { code: "de", direction: "ltr" });
    assert.equal(t("a.one"), "Eins");
    assert.equal(t("a.two"), "Zwoa");
    assert.equal(t("a.three"), "Three");
    assert.equal(t("a.missing"), "a.missing");
  });

  test("reads the writing direction of the language", async () => {
    assert.equal((await loadLanguage("ar", read)).direction, "rtl");
  });

  test("works without the file of the language", async () => {
    await loadLanguage("xx", read);
    assert.equal(t("a.one"), "One");
  });

  test("fills in placeholders", async () => {
    await loadLanguage("en", async () => "b.text = {count} of {total}");
    assert.equal(t("b.text", { count: 2, total: 5 }), "2 of 5");
  });

  test("does not read placeholders inside the values", async () => {
    await loadLanguage("en", async () => "b.text = {detail} ({count})");
    assert.equal(t("b.text", { detail: "Invalid {count}", count: 3 }), "Invalid {count} (3)");
    assert.equal(t("b.text", { count: 3 }), "{detail} (3)");
  });
});
