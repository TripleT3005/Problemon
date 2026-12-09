import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";

const extension = new URL("../extension/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("manifest.json", extension), "utf8")) as Record<string, unknown>;

function messages(locale: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(`_locales/${locale}/messages.json`, extension), "utf8")) as Record<string, unknown>;
}

const changelog = readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8");

describe("manifest", () => {
  test("has a release version", () => {
    assert.ok(/^\d+\.\d+\.\d+$/.test(String(manifest["version"])), String(manifest["version"]));
  });

  test("the newest changelog section belongs to the version and has both languages", () => {
    const sections = [...changelog.matchAll(/^## \[(?<version>[^\]]+)\](?: - (?<date>\S+))?$/gm)];
    const newest = sections.find((section) => section.groups?.["version"] !== "Unreleased");
    assert.equal(newest?.groups?.["version"], manifest["version"]);
    assert.match(newest?.groups?.["date"] ?? "", /^\d{4}-\d{2}-\d{2}$/);
    const next = sections[sections.indexOf(newest as RegExpExecArray) + 1];
    const body = changelog.slice(newest?.index, next?.index);
    assert.match(body, /^### English$/m);
    assert.match(body, /^### Deutsch$/m);
  });

  test("asks for notifications only when they are switched on", () => {
    assert.ok(!(manifest["permissions"] as string[]).includes("notifications"));
    assert.deepEqual(manifest["optional_permissions"], ["notifications"]);
  });

  test("names files that exist", () => {
    const action = manifest["action"] as Record<string, unknown>;
    const options = manifest["options_ui"] as Record<string, unknown>;
    const background = manifest["background"] as Record<string, unknown>;
    const icons = [...Object.values(manifest["icons"] as Record<string, string>), ...Object.values(action["default_icon"] as Record<string, string>)];
    for (const path of [...icons, String(action["default_popup"]), String(options["page"])]) {
      assert.ok(existsSync(new URL(path, extension)), path);
    }
    const worker = String(background["service_worker"])
      .replace(/^scripts\//, "../src/")
      .replace(/\.js$/, ".ts");
    assert.ok(existsSync(new URL(worker, extension)), worker);
  });

  test("the store texts exist in every locale", () => {
    const english = messages("en");
    const german = messages("de");
    assert.deepEqual(Object.keys(german).sort(), Object.keys(english).sort());
    for (const value of [manifest["name"], manifest["description"]]) {
      const key = /^__MSG_(\w+)__$/.exec(String(value))?.[1] ?? "";
      assert.ok(key in english, String(value));
    }
  });
});
