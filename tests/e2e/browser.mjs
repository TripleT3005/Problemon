// Starts Chromium with the built extension, for the end-to-end tests and the store screenshots, and prepares the
// extension for the tests in Firefox.

import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { writePackage } from "../../scripts/package.ts";
import { testZabbixUrl } from "../zabbix/api.mjs";

// Constants
export const root = fileURLToPath(new URL("../../", import.meta.url));
export const zabbixUrl = testZabbixUrl;
export const pageViewport = { width: 1100, height: 900 };
// The largest size of an extension popup.
export const popupViewport = { width: 680, height: 600 };

// Browser
/**
 * The package of the extension for the browser engine ("chromium" or "firefox"), which already holds the permissions
 * for the test Zabbix at the given address and for notifications, because the permission prompt of the browser is
 * browser UI that the tests cannot answer.
 */
export function prepareExtension(target, serverUrl = zabbixUrl) {
  const folder = join(mkdtempSync(join(tmpdir(), "problemon-extension-")), target);
  writePackage(target, folder);
  const manifestPath = join(folder, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const url = new URL(serverUrl);
  manifest.host_permissions = [`${url.protocol}//${url.hostname}/*`];
  manifest.permissions = [...manifest.permissions, "notifications"];
  writeFileSync(manifestPath, JSON.stringify(manifest));
  return folder;
}

/** Starts a browser with a new profile in the given language; returns it with the id of the extension. */
export async function launchExtension(language, deviceScaleFactor = 1) {
  const extensionFolder = prepareExtension("chromium");
  const browser = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "problemon-profile-")), {
    // Only the new headless mode of Chromium runs extensions; branded Chrome ignores --load-extension.
    channel: "chromium",
    headless: true,
    viewport: pageViewport,
    deviceScaleFactor,
    locale: language,
    timezoneId: "Europe/Berlin",
    args: [`--disable-extensions-except=${extensionFolder}`, `--load-extension=${extensionFolder}`, `--lang=${language}`],
    env: { ...process.env, LANGUAGE: language.replace("-", "_") },
  });
  const isExtension = (worker) => worker.url().startsWith("chrome-extension://");
  const worker = browser.serviceWorkers().find(isExtension) ?? (await browser.waitForEvent("serviceworker", { predicate: isExtension }));
  return { browser, id: new URL(worker.url()).host };
}

export async function openExtensionPage(browser, id, path, viewport = pageViewport) {
  const page = await browser.newPage();
  await page.setViewportSize(viewport);
  await page.goto(`chrome-extension://${id}/pages/${path}`);
  return page;
}
