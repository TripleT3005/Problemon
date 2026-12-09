import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";

const extension = new URL("../extension/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("manifest.json", extension), "utf8")) as Record<string, unknown>;

function messages(locale: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(`_locales/${locale}/messages.json`, extension), "utf8")) as Record<string, unknown>;
}

describe("manifest", () => {
  test("has a release version", () => {
    assert.ok(/^\d+\.\d+\.\d+$/.test(String(manifest["version"])), String(manifest["version"]));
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
