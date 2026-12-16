// Drives Firefox from the firefox service of tests/zabbix/compose.yaml over WebDriver, with the built extension
// installed as a temporary add-on, for the end-to-end tests in Firefox.

import { Builder, By, until } from "selenium-webdriver";
import firefox from "selenium-webdriver/firefox.js";
import { prepareExtension } from "./browser.mjs";

// Constants
export const seleniumUrl = process.env.SELENIUM_URL ?? `http://localhost:${process.env.PROBLEMON_FIREFOX_PORT ?? "4444"}`;
/** The test Zabbix as Firefox reaches it from its container. */
export const firefoxZabbixUrl = (process.env.FIREFOX_ZABBIX_URL ?? "http://zabbix-web:8080").replace(/\/+$/, "");
const waitMilliseconds = 30_000;

// Browser
/**
 * Starts Firefox with a new profile and the extension and switches to the settings, which the extension opens after
 * its installation; returns the driver.
 */
export async function launchFirefox() {
  const options = new firefox.Options()
    .addArguments("-headless")
    .setPreference("intl.locale.requested", "en-US")
    .setPreference("intl.accept_languages", "en-US, en");
  const driver = await new Builder().forBrowser("firefox").usingServer(seleniumUrl).setFirefoxOptions(options).build();
  await driver.installAddon(prepareExtension("firefox", firefoxZabbixUrl), true);
  await switchToPage(driver, "options.html");
  return driver;
}

/** Switches to the tab with the given page of the extension, once it is open. */
export function switchToPage(driver, path) {
  return driver.wait(
    async () => {
      for (const handle of await driver.getAllWindowHandles()) {
        await driver.switchTo().window(handle);
        const url = await driver.getCurrentUrl();
        if (url.startsWith("moz-extension://") && url.endsWith(`/pages/${path}`)) {
          return handle;
        }
      }
      return null;
    },
    waitMilliseconds,
    `${path} did not open`,
  );
}

/**
 * Opens a page of the extension in a new tab from the current extension page and switches to it, because WebDriver
 * may not navigate a tab to the pages of an extension in Firefox.
 */
export async function openPage(driver, path) {
  await run(driver, `await chrome.tabs.create({ url: chrome.runtime.getURL("pages/${path}") });`);
  return switchToPage(driver, path);
}

/** Runs the body of an async function in the current page and returns its result. */
export function run(driver, body) {
  return driver.executeScript(`return (async () => { ${body} })();`);
}

export function find(driver, selector) {
  return driver.wait(until.elementLocated(By.css(selector)), waitMilliseconds, `${selector} did not appear`);
}

export async function fill(driver, selector, text) {
  const input = await find(driver, selector);
  await input.clear();
  if (text !== "") {
    await input.sendKeys(text);
  }
}

export async function choose(driver, selector, value) {
  await (await find(driver, `${selector} option[value="${value}"]`)).click();
}

export async function textOf(driver, selector) {
  return (await find(driver, selector)).getText();
}

export function waitUntil(driver, description, check) {
  return driver.wait(async () => (await check()) || null, waitMilliseconds, `waited in vain for ${description}`);
}
