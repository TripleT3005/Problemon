// Loads the built extension into Chromium and checks it against the test Zabbix from tests/zabbix/compose.yaml.
// Runs in the e2e service of that file: docker compose -f tests/zabbix/compose.yaml run --rm e2e

import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { callZabbix, loginFile, parseLogin, pushValues, tokenFile, waitFor } from "../zabbix/api.mjs";

// Constants
const root = fileURLToPath(new URL("../../", import.meta.url));
const zabbixUrl = (process.env.ZABBIX_URL ?? "http://localhost:8090").replace(/\/+$/, "");
const outputFolder = join(root, "tests", "e2e", "output");
const token = readFileSync(tokenFile, "utf8").trim();
const login = parseLogin(readFileSync(loginFile, "utf8"));
const pageViewport = { width: 1100, height: 900 };
// The largest size of an extension popup.
const popupViewport = { width: 680, height: 600 };
const visibleProblems = 9;
const acknowledgedProblems = 2;
const stateTimeoutSeconds = 60;

// Browser
const browsers = [];
let context;
let extensionId;
let options;

/**
 * A copy of the extension that already holds the permissions for the test Zabbix and for notifications,
 * because the permission prompt of Chromium is browser UI that Playwright cannot answer.
 */
function prepareExtension() {
  const folder = mkdtempSync(join(tmpdir(), "problemon-extension-"));
  cpSync(join(root, "extension"), folder, { recursive: true });
  const manifestPath = join(folder, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const url = new URL(zabbixUrl);
  manifest.host_permissions = [`${url.protocol}//${url.hostname}/*`];
  manifest.permissions = [...manifest.permissions, "notifications"];
  writeFileSync(manifestPath, JSON.stringify(manifest));
  return folder;
}

async function launch(language) {
  const extensionFolder = prepareExtension();
  const browser = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "problemon-profile-")), {
    // Only the new headless mode of Chromium runs extensions; branded Chrome ignores --load-extension.
    channel: "chromium",
    headless: true,
    viewport: pageViewport,
    locale: language,
    timezoneId: "Europe/Berlin",
    args: [`--disable-extensions-except=${extensionFolder}`, `--load-extension=${extensionFolder}`, `--lang=${language}`],
    env: { ...process.env, LANGUAGE: language.replace("-", "_") },
  });
  browsers.push(browser);
  const isExtension = (worker) => worker.url().startsWith("chrome-extension://");
  const worker = browser.serviceWorkers().find(isExtension) ?? (await browser.waitForEvent("serviceworker", { predicate: isExtension }));
  return { browser, id: new URL(worker.url()).host };
}

async function openPage(path, viewport = pageViewport, browser = context, id = extensionId) {
  const page = await browser.newPage();
  await page.setViewportSize(viewport);
  await page.goto(`chrome-extension://${id}/pages/${path}`);
  return page;
}

function screenshot(locatorOrPage, name) {
  return locatorOrPage.screenshot({ path: join(outputFolder, `${name}.png`) });
}

// Extension state
function readState() {
  return options.evaluate(async () => (await chrome.storage.session.get("state")).state ?? null);
}

function waitForState(description, predicate) {
  return waitFor(
    description,
    async () => {
      const state = await readState();
      return state !== null && predicate(state) ? state : null;
    },
    stateTimeoutSeconds,
  );
}

function storedSettings() {
  return options.evaluate(async () => (await chrome.storage.local.get("settings")).settings);
}

function badge() {
  return options.evaluate(async () => ({ text: await chrome.action.getBadgeText({}), color: await chrome.action.getBadgeBackgroundColor({}) }));
}

function refresh() {
  return options.evaluate(() => chrome.runtime.sendMessage({ type: "refresh" }));
}

// Options page
async function connect(serverUrl, apiToken) {
  await options.fill("#server-url", serverUrl);
  await options.fill("#api-token", apiToken);
  await options.click("#connect");
  await options.waitForFunction(() => ["ok", "error"].includes(document.querySelector("#connection-status")?.dataset.kind ?? ""));
  return options.locator("#connection-status");
}

async function setGroup(name, choice) {
  await options.getByRole("combobox", { name, exact: true }).selectOption(choice);
}

// Popup
function rows(popup) {
  return popup.locator("#problems tr");
}

function backgroundBrightness(page) {
  return page.evaluate(() => {
    const [red, green, blue] = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number);
    return red + green + blue;
  });
}

// Setup
before(async () => {
  mkdirSync(outputFolder, { recursive: true });
  ({ browser: context, id: extensionId } = await launch("en-US"));
  options = await openPage("options.html");
});

after(async () => {
  await Promise.all(browsers.map((browser) => browser.close()));
});

// Tests
test("asks for the configuration first", async () => {
  const state = await waitForState("the first check", (next) => next.error !== null);
  assert.equal(state.error.kind, "notConfigured");
  assert.equal((await badge()).text, "?");
  const popup = await openPage("popup.html", popupViewport);
  await popup.locator("#message-action").waitFor();
  assert.match(await popup.locator("#message-text").textContent(), /API token/);
  assert.equal(await popup.locator("#severity-tiles").isVisible(), false, "no tiles without data");
  assert.equal(await popup.locator("#problem-list").isVisible(), false, "no list without data");
  await screenshot(popup.locator("body"), "popup-not-configured-en");
  await popup.close();
});

test("warns about an address with http while typing", async () => {
  const warning = options.locator("#plain-text-warning");
  assert.equal(await warning.isVisible(), false, "no warning without an address");
  await options.fill("#server-url", "https://zabbix.example.com");
  assert.equal(await warning.isVisible(), false, "no warning with https");
  await options.fill("#server-url", "http://zabbix.example.com");
  assert.match(await warning.textContent(), /unencrypted/);
  await screenshot(options.locator(".card", { has: options.locator("#server-url") }), "options-plain-text-en");
  await options.fill("#server-url", "http://localhost:8080");
  assert.equal(await warning.isVisible(), false, "no warning for the own computer");
  await options.fill("#server-url", "");
});

test("connects to Zabbix 8.0 and lists the host groups", async () => {
  const status = await connect(zabbixUrl, token);
  assert.equal(await status.getAttribute("data-kind"), "ok", await status.textContent());
  assert.match(await status.textContent(), /Connected to Zabbix 8\.0/);
  for (const group of ["Production", "Production/Web", "Network/Switches", "Office/Printers"]) {
    await options.getByRole("cell", { name: group, exact: true }).waitFor();
  }
  await screenshot(options, "options-light-en");
});

test("keeps clicks beside a setting on the card", async () => {
  const card = await options.locator(".card", { has: options.locator("#badge-count") }).boundingBox();
  const checkRow = options.locator("label.check", { has: options.locator("#notifications") });
  for (const control of [options.locator('label[for="badge-count"]'), checkRow]) {
    const box = await control.boundingBox();
    assert.ok(box.x + box.width < card.x + card.width / 2, "the label ends in the left half of the card");
  }
  const checked = await options.isChecked("#notifications");
  const row = await checkRow.boundingBox();
  await options.mouse.click(card.x + card.width - 40, row.y + row.height / 2);
  assert.equal(await options.isChecked("#notifications"), checked);
});

test("keeps quick changes in a row and the focus", async () => {
  // Two changes in the same task, faster than any storage event, so that neither may start from the old settings.
  await options.evaluate(() => {
    for (const input of [...document.querySelectorAll(".severity-choice input")].slice(0, 2)) {
      input.click();
    }
  });
  await waitFor("both severities off", async () => (await storedSettings()).severities.join() === "2,3,4,5", stateTimeoutSeconds);

  const warning = options.locator(".severity-choice input").nth(2);
  await warning.focus();
  await options.keyboard.press("Space");
  await waitFor("warning off", async () => (await storedSettings()).severities.join() === "3,4,5", stateTimeoutSeconds);
  assert.ok(await warning.evaluate((input) => input === document.activeElement), "the severity keeps the focus");

  const office = options.getByRole("combobox", { name: "Office", exact: true });
  await office.focus();
  await office.selectOption("exclude");
  await waitFor("the hidden group", async () => (await storedSettings()).excludeGroupIds.length === 1, stateTimeoutSeconds);
  assert.ok(await office.evaluate((select) => select === document.activeElement), "the group keeps the focus");
  assert.equal(await options.locator('tr[data-choice="exclude"]').count(), 1);

  // Taken before the changes: the check they start can finish before the last of them is stored.
  const restoredAt = Date.now();
  await options.click("#reset-groups");
  await options.evaluate(() => {
    for (const input of [...document.querySelectorAll(".severity-choice input")].slice(0, 3)) {
      input.click();
    }
  });
  await waitFor("all severities", async () => (await storedSettings()).severities.length === 6, stateTimeoutSeconds);
  await waitForState(
    "the problems of all severities",
    (next) => next.updatedAt > restoredAt && next.problems.length === visibleProblems - acknowledgedProblems,
  );
});

test("shows the unacknowledged problems by default", async () => {
  const choices = await options.locator("#acknowledgement option").evaluateAll((items) => items.map((item) => item.value));
  assert.deepEqual(choices, ["unacknowledged", "acknowledged", "all"]);
  assert.equal(await options.inputValue("#acknowledgement"), "unacknowledged");
  const state = await waitForState("the problems", (next) => next.error === null && next.problems.length > 0);
  assert.equal(state.problems.length, visibleProblems - acknowledgedProblems);
  assert.ok(state.problems.every((problem) => !problem.acknowledged));
  await options.selectOption("#acknowledgement", "all");
});

test("shows the problems like the problem view of Zabbix", async () => {
  const state = await waitForState("all problems", (next) => next.error === null && next.problems.length === visibleProblems);
  assert.ok(!state.problems.some((problem) => problem.name === "Uplink is unreachable"), "the dependent trigger is hidden");
  assert.ok(!state.problems.some((problem) => problem.suppressed), "problems in maintenance are hidden");
  assert.deepEqual(await badge(), { text: String(visibleProblems), color: [228, 89, 89, 255] });

  const popup = await openPage("popup.html", popupViewport);
  await rows(popup)
    .nth(visibleProblems - 1)
    .waitFor();
  assert.equal(await rows(popup).count(), visibleProblems);
  const first = rows(popup).first();
  assert.match(await first.locator(".problem-cell").textContent(), /HTTP service is down/);
  assert.equal(await first.locator(".ack-cell").textContent(), "No");
  assert.deepEqual(await popup.locator(".tile-count").allTextContents(), ["1", "3", "1", "2", "1", "1"]);
  assert.match(await popup.locator("#shown").textContent(), /Problems: 9/);
  const disk = rows(popup).filter({ hasText: "Disk space is critically low" });
  assert.match(await disk.locator(".problem-cell").textContent(), /\(Used: 97\.2 %\)/);
  assert.match(await disk.locator(".duration-cell").textContent(), /^\d+[dhm]( \d+[hms]){0,2}$/);
  await screenshot(popup.locator("body"), "popup-light-en");
  await popup.close();
});

test("counts only problems from the chosen severity on the icon", async () => {
  assert.deepEqual(await options.locator("#badge-severity option").allTextContents(), ["All", "Information", "Warning", "Average", "High", "Disaster"]);
  await options.selectOption("#badge-severity", "4");
  await waitFor("the number of high problems", async () => (await badge()).text === "4", stateTimeoutSeconds);
  await screenshot(options.locator(".card", { has: options.locator("#badge-severity") }), "options-updates-en");
  await options.selectOption("#badge-severity", "0");
  await waitFor("the number of all problems", async () => (await badge()).text === String(visibleProblems), stateTimeoutSeconds);
});

test("filters by severity and search in the popup", async () => {
  const popup = await openPage("popup.html", popupViewport);
  await rows(popup)
    .nth(visibleProblems - 1)
    .waitFor();
  await popup.locator(".severity-tile").nth(1).click();
  assert.equal(await rows(popup).count(), 3);
  assert.match(await popup.locator("#shown").textContent(), /Shown: 3 of 9/);
  await screenshot(popup.locator("body"), "popup-filter-high-en");
  await popup.locator(".severity-tile").nth(1).click();
  await popup.fill("#search", "printer");
  assert.equal(await rows(popup).count(), 2);
  await popup.fill("#search", "zzz");
  assert.equal(await rows(popup).count(), 0);
  assert.equal(await popup.locator("#empty").isVisible(), true);
  await popup.close();
});

test("applies the host group filter", async () => {
  await setGroup("Production", "include");
  let state = await waitForState("the included group", (next) => next.problems.length === 6);
  assert.ok(state.problems.every((problem) => ["web-01", "web-02", "db-01"].includes(problem.hosts[0].name)));
  await setGroup("Linux servers", "exclude");
  await setGroup("Production", "");
  state = await waitForState("the excluded group", (next) => next.problems.length === 3);
  assert.deepEqual([...new Set(state.problems.map((problem) => problem.hosts[0].name))].sort(), ["core-switch", "printer-2nd-floor"]);
  await screenshot(options, "options-groups-en");
  await options.click("#reset-groups");
  await waitForState("all groups", (next) => next.problems.length === visibleProblems);
});

test("follows the colour scheme of the browser and the theme setting", async () => {
  const popup = await openPage("popup.html", popupViewport);
  await rows(popup)
    .nth(visibleProblems - 1)
    .waitFor();
  const light = await backgroundBrightness(popup);
  await popup.emulateMedia({ colorScheme: "dark" });
  const dark = await backgroundBrightness(popup);
  assert.ok(dark < light, `dark ${dark} is darker than light ${light}`);
  await screenshot(popup.locator("body"), "popup-dark-en");

  await options.selectOption("#theme", "light");
  await popup.waitForFunction(() => document.documentElement.dataset.theme === "light");
  assert.equal(await backgroundBrightness(popup), light);
  await options.selectOption("#theme", "dark");
  await options.emulateMedia({ colorScheme: "light" });
  await options.waitForFunction(() => document.documentElement.dataset.theme === "dark");
  await screenshot(options, "options-dark-en");
  await screenshot(options.locator(".card", { has: options.locator("#server-url") }), "options-connection-dark-en");
  await options.selectOption("#theme", "auto");
  await popup.close();
});

test("switches to German in the settings", async () => {
  await options.selectOption("#language", "de");
  await options.waitForFunction(() => document.documentElement.lang === "de");
  assert.equal(await options.locator("#connection-status").textContent(), "", "no status in the previous language");
  const popup = await openPage("popup.html", popupViewport);
  await rows(popup)
    .nth(visibleProblems - 1)
    .waitFor();
  assert.match(await popup.locator("#shown").textContent(), /Probleme: 9/);
  assert.equal(await rows(popup).first().locator(".ack-cell").textContent(), "Nein");
  assert.deepEqual(await popup.locator(".tile-name").allTextContents(), [
    "Katastrophe",
    "Hoch",
    "Durchschnittlich",
    "Warnung",
    "Information",
    "Nicht klassifiziert",
  ]);
  await screenshot(popup.locator("body"), "popup-light-de");
  await popup.emulateMedia({ colorScheme: "dark" });
  await screenshot(popup.locator("body"), "popup-dark-de");
  await screenshot(options, "options-light-de");
  await options.selectOption("#language", "");
  await options.waitForFunction(() => document.documentElement.lang === "en");
  await popup.close();
});

test("links to the event and the host in Zabbix", async () => {
  const popup = await openPage("popup.html", popupViewport);
  await rows(popup)
    .nth(visibleProblems - 1)
    .waitFor();
  const row = rows(popup).filter({ hasText: "HTTP service is down" });
  const eventLink = await row.locator(".problem-cell a").getAttribute("href");
  const hostLink = await row.locator(".host-cell a").getAttribute("href");
  assert.match(eventLink, /\/tr_events\.php\?triggerid=\d+&eventid=\d+$/);
  assert.equal(await row.locator(".problem-cell a").getAttribute("target"), "_blank");

  const opened = context.waitForEvent("page");
  await popup.click("#open-zabbix");
  const zabbix = await opened;
  await zabbix.waitForLoadState();
  assert.equal(zabbix.url(), `${zabbixUrl}/zabbix.php?action=problem.view`);
  // Without a session Zabbix shows a notice instead of the sign-in form.
  await zabbix.goto(`${zabbixUrl}/index.php`);
  await zabbix.fill("#name", login.username);
  await zabbix.fill("#password", login.password);
  await zabbix.click("#enter");
  await zabbix.waitForURL((url) => url.pathname.endsWith("/zabbix.php"));

  await zabbix.goto(eventLink);
  await zabbix.getByText("HTTP service is down").first().waitFor();
  assert.match(await zabbix.title(), /Event details/);
  await screenshot(zabbix, "zabbix-event-details");

  await zabbix.goto(hostLink);
  // Zabbix loads the problem list after the page.
  await zabbix.getByText("HTTP service is down", { exact: true }).waitFor();
  assert.equal(await zabbix.getByText("TLS certificate expires in less than 7 days", { exact: true }).count(), 1);
  assert.equal(await zabbix.getByText("Disk space is critically low on /var", { exact: true }).count(), 0, "only the problems of the host");
  await screenshot(zabbix, "zabbix-host-problems");
  await zabbix.close();
  await popup.close();
});

test("explains a declined notification permission", async () => {
  // Stands in for a click on "Deny" or a policy that blocks the permission.
  await options.evaluate(() => {
    Object.defineProperty(chrome.permissions, "request", { value: async () => false });
  });
  try {
    await options.click("#notifications");
    await options.locator("#notification-status").getByText("did not allow notifications").waitFor();
    assert.equal(await options.isChecked("#notifications"), false);
    assert.equal(await options.isDisabled("#test-notification"), true);
  } finally {
    await options.reload();
    await options.locator("#notifications").waitFor();
  }
});

test("sends notifications only after they are switched on", async () => {
  assert.equal(await options.isChecked("#notifications"), false);
  assert.equal(await options.isDisabled("#test-notification"), true);
  await options.check("#notifications");
  await options.waitForFunction(() => !document.querySelector("#test-notification").disabled);
  assert.equal(await options.isDisabled("#notification-severity"), false);
  await options.click("#test-notification");
  await options.locator("#notification-status").getByText("Test notification sent").waitFor();
  assert.ok("test" in (await options.evaluate(() => chrome.notifications.getAll())));
  await screenshot(options.locator(".card", { has: options.locator("#notifications") }), "options-notifications-en");
});

test("notifies about a new problem", async () => {
  const [item] = await callZabbix(zabbixUrl, "item.get", { output: ["itemid"], filter: { key_: "vm.memory.utilization" } }, token);
  const clock = Math.floor(Date.now() / 1000);
  await pushValues(zabbixUrl, [{ itemid: item.itemid, value: "96.3", clock }], token);
  try {
    await waitFor(
      "the new problem",
      async () => {
        await refresh();
        return (await readState())?.problems.some((problem) => problem.name === "High memory utilization");
      },
      stateTimeoutSeconds,
    );
    const notifications = await options.evaluate(() => chrome.notifications.getAll());
    assert.ok(
      Object.keys(notifications).some((id) => id.startsWith("event:")),
      JSON.stringify(notifications),
    );
  } finally {
    await pushValues(zabbixUrl, [{ itemid: item.itemid, value: "61.5", clock: clock + 1 }], token);
  }
  await waitFor(
    "the resolved problem",
    async () => {
      await refresh();
      return (await readState())?.problems.length === visibleProblems;
    },
    stateTimeoutSeconds,
  );
});

test("reports a rejected token and recovers", async () => {
  const status = await connect(zabbixUrl, "0".repeat(64));
  assert.equal(await status.getAttribute("data-kind"), "error");
  const state = await waitForState("the error", (next) => next.error !== null);
  assert.equal(state.error.kind, "api");
  assert.equal(state.problems.length, visibleProblems, "the last problems stay visible");
  assert.equal((await badge()).text, "!");
  const popup = await openPage("popup.html", popupViewport);
  await popup.locator("#message").waitFor();
  await screenshot(popup.locator("body"), "popup-error-en");
  await popup.close();

  assert.equal(await (await connect(zabbixUrl, token)).getAttribute("data-kind"), "ok");
  await waitForState("the recovery", (next) => next.error === null);
  assert.equal((await badge()).text, String(visibleProblems));
});

test("uses German in a German browser", async () => {
  const { browser, id } = await launch("de-DE");
  const popup = await openPage("popup.html", popupViewport, browser, id);
  await popup.locator("#message-action").waitFor();
  assert.equal(await popup.evaluate(() => document.documentElement.lang), "de");
  assert.match(await popup.locator("#message-text").textContent(), /API-Token/);
  await screenshot(popup.locator("body"), "popup-not-configured-de");
});
