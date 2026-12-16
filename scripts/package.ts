// Writes the add-on once for Chrome and Edge and once for Firefox. extension/manifest.json names the background for
// both engines, so that the folder loads unpacked in every browser, but Edge Add-ons refuses a manifest with the
// background script of Firefox, and Firefox and Chrome warn about the entries of the other engine.

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Types
export type Target = "chromium" | "firefox";
export type Manifest = Record<string, unknown>;

// Constants
export const targets: readonly Target[] = ["chromium", "firefox"];
const root = fileURLToPath(new URL("../", import.meta.url));

// Manifest
/** The manifest for one browser engine, without the entries that only the other engine reads. */
export function manifestFor(manifest: Manifest, target: Target): Manifest {
  const result = structuredClone(manifest);
  const background = result["background"] as Record<string, unknown>;
  if (target === "chromium") {
    delete background["scripts"];
    delete result["browser_specific_settings"];
  } else {
    delete background["service_worker"];
    delete result["minimum_chrome_version"];
    // Firefox plays the alarm sound in its background page, so it needs no offscreen document.
    result["permissions"] = (result["permissions"] as string[]).filter((permission) => permission !== "offscreen");
  }
  return result;
}

// Package
/** Copies the built extension and the licence into the folder, with the manifest for the browser engine. */
export function writePackage(target: Target, folder: string, source = root): void {
  mkdirSync(folder, { recursive: true });
  cpSync(join(source, "extension"), folder, { recursive: true });
  cpSync(join(source, "LICENSE"), join(folder, "LICENSE"));
  const manifestPath = join(folder, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Manifest;
  writeFileSync(manifestPath, `${JSON.stringify(manifestFor(manifest, target), null, 2)}\n`);
}

// Command line
const scriptPath = process.argv[1];
if (scriptPath !== undefined && resolve(scriptPath) === fileURLToPath(import.meta.url)) {
  if (!existsSync(join(root, "extension", "scripts", "background", "main.js"))) {
    console.error("extension/scripts is missing; run npm run build first.");
    process.exitCode = 1;
  } else {
    const output = resolve(process.argv[2] ?? join(root, "dist"));
    for (const target of targets) {
      const folder = join(output, target);
      rmSync(folder, { recursive: true, force: true });
      writePackage(target, folder);
      console.log(`${target}: ${folder}`);
    }
  }
}
