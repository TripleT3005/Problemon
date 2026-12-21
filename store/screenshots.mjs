// Takes the screenshots, the promo tile and the store logo for the Chrome Web Store and Edge Add-ons from the test Zabbix.
// Runs in the store service of tests/zabbix/compose.yaml after seeding: docker compose -f tests/zabbix/compose.yaml --profile store run --rm store

import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { launchExtension, openExtensionPage, popupViewport, root, zabbixUrl } from "../tests/e2e/browser.mjs";
import { tokenFile, waitFor } from "../tests/zabbix/api.mjs";

// Constants
const outputFolder = join(root, "store", "images");
const icon = readFileSync(join(root, "assets", "icons", "icon.svg"), "utf8");
const token = readFileSync(tokenFile, "utf8").trim();
const storeSize = { width: 1280, height: 800 };
// Pictures are taken at twice the size and shown larger than the pages themselves, so the text stays sharp.
const pixelRatio = 2;
// Shown instead of the address of the test Zabbix, which only exists inside Docker.
const shownAddress = "https://zabbix.example.com";
const languages = [
  {
    code: "en",
    locale: "en-US",
    captions: {
      problems: "The current problems of your Zabbix, one click away",
      filter: "Filter by severity or search, also in dark mode",
      settings: "Connect with an API token and filter like the problem view",
      groups: "Show or hide host groups, nested groups included",
      alerts: "Notification, popup and sound, each from its own severity",
    },
  },
  {
    code: "de",
    locale: "de-DE",
    captions: {
      problems: "Die aktuellen Probleme deines Zabbix mit einem Klick",
      filter: "Nach Schweregrad filtern oder suchen, auch im dunklen Design",
      settings: "Mit API-Token verbinden und filtern wie in der Problemansicht",
      groups: "Hostgruppen zeigen oder ausblenden, auch verschachtelte",
      alerts: "Benachrichtigung, Popup und Ton, jeweils ab eigenem Schweregrad",
    },
  },
];

// Layout
const style = `
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: Arial, "Liberation Sans", sans-serif;
    color: #ffffff;
    background: linear-gradient(160deg, #37474f, #1f2c33 70%);
  }
`;

function escapeHtml(text) {
  return text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);
}

function screenshotPage(caption, image) {
  return `<!DOCTYPE html>
    <style>
      ${style}
      body { width: ${storeSize.width}px; height: ${storeSize.height}px; display: grid; grid-template-rows: 100px 1fr; justify-items: center; }
      h1 { align-self: center; margin: 0; font-size: 34px; font-weight: 700; }
      img {
        align-self: center;
        margin-bottom: 36px;
        max-width: ${storeSize.width - 96}px;
        max-height: ${storeSize.height - 100 - 36}px;
        border-radius: 6px;
        box-shadow: 0 12px 40px rgb(0 0 0 / 45%), 0 0 0 1px rgb(255 255 255 / 12%);
      }
    </style>
    <h1>${escapeHtml(caption)}</h1>
    <img src="data:image/png;base64,${image.toString("base64")}" alt="" />`;
}

const promoTile = `<!DOCTYPE html>
  <style>
    ${style}
    /* The blue of the Zabbix buttons, so that the dark icon stands out. */
    body { width: 440px; height: 280px; display: flex; align-items: center; justify-content: center; gap: 24px; background: linear-gradient(160deg, #0a8ad6, #02659f); }
    svg { width: 112px; height: 112px; filter: drop-shadow(0 6px 14px rgb(0 0 0 / 30%)); }
    p { margin: 0; font-size: 22px; color: #d9eefb; }
    p strong { display: block; font-size: 42px; color: #ffffff; }
  </style>
  ${icon}
  <p><strong>Problemon</strong>for Zabbix</p>`;

const storeLogo = `<!DOCTYPE html>
  <style>
    body { margin: 0; background: transparent; }
    svg { display: block; width: 300px; height: 300px; }
  </style>
  ${icon}`;

// Capture
async function connect(options) {
  // The page fills in the stored settings after loading; the severities show that it is done.
  await options.locator(".severity-choice input").first().waitFor();
  await options.fill("#server-url", zabbixUrl);
  await options.fill("#api-token", token);
  await options.click("#connect");
  await options.waitForFunction(() => ["ok", "error"].includes(document.querySelector("#connection-status")?.dataset.kind ?? ""));
  const status = options.locator("#connection-status");
  if ((await status.getAttribute("data-kind")) !== "ok") {
    throw new Error(`Cannot connect to the test Zabbix: ${await status.textContent()}`);
  }
  await waitFor("the problems", () => options.evaluate(async () => ((await chrome.storage.session.get("state")).state?.problems.length ?? 0) > 0), 60);
  // Filling the field shows the address without saving it, so the test Zabbix stays connected.
  await options.click("#change-connection");
  await options.fill("#server-url", shownAddress);
}

/** The cards that hold the given controls, with a margin of the page around them. */
async function cards(options, ...controls) {
  // Bounding boxes are relative to the viewport, the clip of a full page screenshot to the page.
  await options.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });
  const boxes = await Promise.all(controls.map((control) => options.locator(".card", { has: options.locator(control) }).boundingBox()));
  // Less than the gap between two cards, so that no edge of a neighbour shows.
  const margin = 8;
  const top = Math.min(...boxes.map((box) => box.y)) - margin;
  const bottom = Math.max(...boxes.map((box) => box.y + box.height)) + margin;
  const left = boxes[0].x - margin;
  const width = boxes[0].width + 2 * margin;
  return options.screenshot({ clip: { x: left, y: top, width, height: bottom - top }, fullPage: true });
}

async function capture(language) {
  const { browser, id } = await launchExtension(language.locale, pixelRatio);
  const options = await openExtensionPage(browser, id, "options.html");
  await connect(options);

  const popup = await openExtensionPage(browser, id, "popup.html", popupViewport);
  await popup.locator("#problems tr").first().waitFor();
  const shots = { problems: await popup.locator("body").screenshot() };
  await popup.emulateMedia({ colorScheme: "dark" });
  await popup.locator(".severity-tile").nth(1).click();
  shots.filter = await popup.locator("body").screenshot();

  shots.settings = await cards(options, "#server-url", "#acknowledgement");
  // Two groups from the top of the list, so that both choices are in the picture.
  await options.getByRole("combobox", { name: "Network", exact: true }).selectOption("include");
  await options.getByRole("combobox", { name: "Office", exact: true }).selectOption("exclude");
  await options.locator('tr[data-choice="exclude"]').waitFor();
  shots.groups = await cards(options, "#group-search");
  await options.click("#tab-alerts");
  await options.click("#notifications");
  await options.locator("#test-notification:enabled").waitFor();
  await options.selectOption("#auto-popup", "new");
  await options.selectOption("#auto-popup-severity", "4");
  await options.selectOption("#sound", "bell");
  await options.selectOption("#sound-severity", "5");
  await options.locator("#test-sound:enabled").waitFor();
  shots.alerts = await cards(options, "#notifications", "#sound");

  await browser.close();
  return shots;
}

// Output
async function render(page, html, path, size, transparent = false) {
  await page.setViewportSize(size);
  await page.setContent(html);
  await page.screenshot({ path, omitBackground: transparent });
}

async function main() {
  const shots = new Map();
  for (const language of languages) {
    shots.set(language.code, await capture(language));
  }

  // Without the extension, which opens its settings in a new tab when it is installed.
  const browser = await chromium.launch({ channel: "chromium" });
  const page = await browser.newPage();
  for (const language of languages) {
    const folder = join(outputFolder, language.code);
    mkdirSync(folder, { recursive: true });
    for (const [index, [name, caption]] of Object.entries(language.captions).entries()) {
      await render(page, screenshotPage(caption, shots.get(language.code)[name]), join(folder, `${index + 1}-${name}.png`), storeSize);
    }
  }
  await render(page, promoTile, join(outputFolder, "promo-small-440x280.png"), { width: 440, height: 280 });
  await render(page, storeLogo, join(outputFolder, "store-logo-300.png"), { width: 300, height: 300 }, true);
  await browser.close();
}

await main();
