import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { type Manifest, manifestFor, targets, writePackage } from "../scripts/package.ts";

const source = JSON.parse(readFileSync(new URL("../extension/manifest.json", import.meta.url), "utf8")) as Manifest;

/** The manifest without the entries that differ between the browser engines. */
function sharedEntries(manifest: Manifest): Manifest {
  const { background: _background, permissions: _permissions, browser_specific_settings: _gecko, minimum_chrome_version: _chrome, ...shared } = manifest;
  return shared;
}

describe("packages", () => {
  test("give Chrome and Edge only the service worker", () => {
    const manifest = manifestFor(source, "chromium");
    assert.deepEqual(manifest["background"], { service_worker: "scripts/background/main.js", type: "module" });
    assert.equal(manifest["browser_specific_settings"], undefined);
    assert.deepEqual(manifest["permissions"], source["permissions"]);
    assert.equal(manifest["minimum_chrome_version"], source["minimum_chrome_version"]);
  });

  test("give Firefox only the background script", () => {
    const manifest = manifestFor(source, "firefox");
    assert.deepEqual(manifest["background"], { scripts: ["scripts/background/main.js"], type: "module" });
    assert.deepEqual(manifest["browser_specific_settings"], source["browser_specific_settings"]);
    assert.deepEqual(manifest["permissions"], ["alarms", "storage"]);
    assert.equal(manifest["minimum_chrome_version"], undefined);
  });

  test("keep all other entries", () => {
    for (const target of targets) {
      assert.deepEqual(sharedEntries(manifestFor(source, target)), sharedEntries(source), target);
    }
  });

  test("leave the manifest of the extension folder as it is", () => {
    const copy = structuredClone(source);
    for (const target of targets) {
      manifestFor(source, target);
    }
    assert.deepEqual(source, copy);
  });

  test("hold the extension, the licence and the manifest of their engine", () => {
    for (const target of targets) {
      const folder = join(mkdtempSync(join(tmpdir(), "problemon-package-")), target);
      writePackage(target, folder);
      assert.deepEqual(JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8")), manifestFor(source, target), target);
      for (const file of ["LICENSE", "pages/popup.html", "pages/options.html", "_locales/en/messages.json", "icons/icon-128.png"]) {
        assert.ok(existsSync(join(folder, file)), `${target}: ${file}`);
      }
    }
  });
});
