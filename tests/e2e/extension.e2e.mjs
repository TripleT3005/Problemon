// Loads the built extension into Chromium and checks it against the test Zabbix from tests/zabbix/compose.yaml.
// Runs in the e2e service of that file: docker compose -f tests/zabbix/compose.yaml run --rm e2e

import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { callZabbix, loginFile, parseLogin, pushValues, tokenFile, waitFor } from "../zabbix/api.mjs";
import { launchExtension, openExtensionPage, pageViewport, popupViewport, root, zabbixUrl } from "./browser.mjs";

// Constants
const outputFolder = join(root, "tests", "e2e", "output");
const token = readFileSync(tokenFile, "utf8").trim();
const login = parseLogin(readFileSync(loginFile, "utf8"));
const visibleProblems = 9;
const acknowledgedProblems = 2;
const stateTimeoutSeconds = 60;

// Browser
const browsers = [];
let context;
let extensionId;
let options;

async function launch(language) {
  const launched = await launchExtension(language);
  browsers.push(launched.browser);
  return launched;
}

function openPage(path, viewport = pageViewport, browser = context, id = extensionId) {
  return openExtensionPage(browser, id, path, viewport);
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
function openTab(name) {
  return options.click(`#tab-${name}`);
}

async function connect(serverUrl, apiToken) {
  if (await options.locator("#change-connection").isVisible()) {
    await options.click("#change-connection");
  }
  await options.fill("#server-url", serverUrl);
  await options.fill("#api-token", apiToken);
  await options.click("#connect");
  await options.waitForFunction(() => ["ok", "error"].includes(document.querySelector("#connection-status")?.dataset.kind ?? ""));
  return options.locator("#connection-status");
}

/** Holds back the next request of the settings page to Zabbix, like a slow server, until the test answers it. */
async function holdFirstRequest() {
  const pattern = "**/api_jsonrpc.php";
  const { promise: request, resolve } = Promise.withResolvers();
  await options.route(pattern, (route) => resolve(route), { times: 1 });
  return {
    request,
    answer: async (respond) => {
      await respond(await request);
      // The page has handled the answer once it has had a turn of its own.
      await options.evaluate(() => new Promise((done) => setTimeout(done, 100)));
    },
  };
}

async function setGroup(name, choice) {
  await options.getByRole("combobox", { name, exact: true }).selectOption(choice);
}

// Sound
/** MPEG-1 Layer III frames at 128 kbit/s and 44.1 kHz without audio data, which decode to silence. */
function silentMp3(frames = 20) {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0x64]);
  return Buffer.concat(Array.from({ length: frames }, () => frame));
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

// New problems
/** Raises the memory problem of the test Zabbix, runs the checks and waits until it is resolved again. */
async function withNewProblem(check) {
  const [item] = await callZabbix(zabbixUrl, "item.get", { output: ["itemid"], filter: { key_: "vm.memory.utilization" } }, token);
  const clock = Math.floor(Date.now() / 1000);
  await pushValues(zabbixUrl, [{ itemid: item.itemid, value: "96.3", clock }], token);
  try {
    const problem = await waitFor(
      "the new problem",
      async () => {
        await refresh();
        return (await readState())?.problems.find((candidate) => candidate.name === "High memory utilization");
      },
      stateTimeoutSeconds,
    );
    await check(problem);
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
}

/**
 * Waits for the popup that the extension opened by itself, and closes it. Playwright does not hand out popups of the
 * toolbar as pages, so this finds the popup through the DevTools protocol and checks that it took the request.
 */
async function closeOpenedPopup() {
  const session = await context.newCDPSession(options);
  const popupTarget = await waitFor(
    "the opened popup",
    async () => {
      const { targetInfos } = await session.send("Target.getTargets");
      return targetInfos.find((target) => target.type === "page" && target.url.endsWith("/pages/popup.html")) ?? null;
    },
    stateTimeoutSeconds,
  );
  await waitFor(
    "the request taken by the popup",
    async () => !("popupRequest" in (await options.evaluate(() => chrome.storage.session.get("popupRequest")))),
    10,
  );
  await session.send("Target.closeTarget", { targetId: popupTarget.targetId });
  await session.detach();
}

async function eventNotifications() {
  const notifications = await options.evaluate(() => chrome.notifications.getAll());
  return Object.keys(notifications).filter((id) => id.startsWith("event:"));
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

test("shrinks the working connection to one line that can be opened again", async () => {
  const card = options.locator("#connection");
  const change = options.getByRole("button", { name: "Change", exact: true });
  const cancel = options.getByRole("button", { name: "Cancel", exact: true });
  assert.equal(await options.locator("#connection-form").isVisible(), false);
  assert.equal(await options.locator("#connection-address").textContent(), zabbixUrl);
  // The test Zabbix uses http, which only matters when it does not run on the same computer as the browser.
  const isLocal = new URL(zabbixUrl).hostname === "localhost";
  assert.equal(await options.getByText("unencrypted", { exact: true }).isVisible(), !isLocal);
  assert.ok((await card.boundingBox()).height < 60, "one line");
  assert.ok(await change.evaluate((button) => button === document.activeElement), "the focus moves on from the hidden form");

  await change.click();
  assert.equal(await options.inputValue("#server-url"), zabbixUrl);
  assert.equal(await options.locator("#connection-status").textContent(), "");
  assert.ok(await options.locator("#server-url").evaluate((input) => input === document.activeElement));
  await screenshot(card, "options-connection-edit-en");
  await options.fill("#server-url", "https://other.example.com");
  await options.getByRole("button", { name: "Show", exact: true }).click();
  assert.equal(await options.getAttribute("#api-token", "type"), "text");
  await cancel.click();
  assert.equal(await options.locator("#connection-form").isVisible(), false);
  assert.match(await options.locator("#connection-status").textContent(), /Connected to Zabbix 8\.0/);
  assert.equal((await storedSettings()).serverUrl, zabbixUrl, "cancelling keeps the connection");
  await change.click();
  assert.equal(await options.inputValue("#server-url"), zabbixUrl, "the form starts from the stored address again");
  assert.equal(await options.getAttribute("#api-token", "type"), "password", "and hides the token again");
  await cancel.click();

  // The page connects by itself when it is opened again.
  await options.reload();
  await options.locator('#connection-status[data-kind="ok"]').waitFor();
  assert.equal(await options.locator("#connection-form").isVisible(), false);
});

test("keeps an opened connection form and a new connection while an earlier check still runs", async () => {
  const form = options.locator("#connection-form");
  const connected = options.locator('#connection-status[data-kind="ok"]');
  const change = options.getByRole("button", { name: "Change", exact: true });

  let held = await holdFirstRequest();
  await options.reload();
  await held.request;
  await change.click();
  await options.fill("#server-url", "https://other.example.com");
  await held.answer((route) => route.continue());
  await options.getByRole("cell", { name: "Production", exact: true }).waitFor();
  assert.ok(await form.isVisible(), "the finished check leaves the form open");
  assert.equal(await options.inputValue("#server-url"), "https://other.example.com");
  assert.ok(await options.locator("#server-url").evaluate((input) => input === document.activeElement));

  held = await holdFirstRequest();
  await options.reload();
  await held.request;
  assert.equal(await (await connect(zabbixUrl, token)).getAttribute("data-kind"), "ok");
  await held.answer((route) => route.abort());
  assert.equal(await form.isVisible(), false, "the failure of the earlier check does not count any more");
  await connected.waitFor();
  assert.ok((await options.locator("#groups tr").count()) > 0);
});

test("follows a connection that another settings page changes", async () => {
  const other = await openPage("options.html");
  const result = (kind) => other.locator(`#connection-status[data-kind="${kind}"]`);
  await result("ok").waitFor();
  assert.equal(await (await connect(zabbixUrl, "0".repeat(64))).getAttribute("data-kind"), "error");
  await result("error").waitFor();
  assert.equal(await other.inputValue("#api-token"), "0".repeat(64));
  assert.equal(await other.locator("#groups tr").count(), 0);
  assert.equal(await (await connect(zabbixUrl, token)).getAttribute("data-kind"), "ok");
  await other.locator("#groups tr").first().waitFor();
  assert.ok(await other.locator("#connection-form").isVisible(), "an open form is left alone");
  await other.close();
});

test("divides the settings into tabs", async () => {
  const tabs = options.getByRole("tab");
  assert.deepEqual(await tabs.allTextContents(), ["Shown problems", "New problems", "Popup and icon", "General"]);
  const visiblePanels = () => options.locator('[role="tabpanel"]:visible').evaluateAll((panels) => panels.map((panel) => panel.id));
  assert.deepEqual(await visiblePanels(), ["panel-filters"]);
  await tabs.nth(1).click();
  assert.deepEqual(await visiblePanels(), ["panel-alerts"]);
  await options.keyboard.press("ArrowRight");
  assert.deepEqual(await visiblePanels(), ["panel-display"]);
  assert.equal(await options.getByRole("tab", { selected: true }).textContent(), "Popup and icon");
  await options.keyboard.press("End");
  assert.deepEqual(await visiblePanels(), ["panel-general"]);
  assert.equal(new URL(options.url()).hash, "", "Firefox finds the open page again only by its plain address");
  await options.reload();
  await options.locator("#panel-general").waitFor();
  assert.deepEqual(await visiblePanels(), ["panel-general"], "a reload keeps the tab");
  await options.locator('#connection-status[data-kind="ok"]').waitFor();
  await options.setViewportSize({ width: 420, height: 800 });
  assert.ok(await options.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "nothing sticks out of a narrow window");
  await screenshot(options, "options-narrow-en");
  await options.setViewportSize(pageViewport);
});

test("keeps clicks beside a setting on the card", async () => {
  await openTab("display");
  const card = await options.locator(".card", { has: options.locator("#severity-tiles") }).boundingBox();
  const checkRow = options.locator("label.check", { has: options.locator("#blink-new-problems") });
  for (const control of [options.locator('label[for="severity-tiles"]'), checkRow]) {
    const box = await control.boundingBox();
    assert.ok(box.x + box.width < card.x + card.width * 0.75, "the label ends well before the edge of the card");
  }
  const checked = await options.isChecked("#blink-new-problems");
  const row = await checkRow.boundingBox();
  await options.mouse.click(card.x + card.width - 40, row.y + row.height / 2);
  assert.equal(await options.isChecked("#blink-new-problems"), checked);
});

test("keeps quick changes in a row and the focus", async () => {
  await openTab("filters");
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
  await openTab("display");
  assert.deepEqual(await options.locator("#badge-severity option").allTextContents(), ["All", "Information", "Warning", "Average", "High", "Disaster"]);
  await options.selectOption("#badge-severity", "4");
  await waitFor("the number of high problems", async () => (await badge()).text === "4", stateTimeoutSeconds);
  await screenshot(options.locator(".card", { has: options.locator("#badge-severity") }), "options-icon-en");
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
  await popup.keyboard.press("Enter");
  assert.equal(await rows(popup).count(), visibleProblems, "the clicked tile keeps the focus while the list is shown anew");
  await popup.fill("#search", "printer");
  assert.equal(await rows(popup).count(), 2);
  await popup.fill("#search", "zzz");
  assert.equal(await rows(popup).count(), 0);
  assert.equal(await popup.locator("#empty").isVisible(), true);
  await popup.close();
});

test("shows the severity tiles large, slim or not at all", async () => {
  await openTab("display");
  assert.deepEqual(await options.locator("#severity-tiles option").allTextContents(), ["Large", "Slim, only the numbers", "Off"]);
  assert.equal(await options.inputValue("#severity-tiles"), "large");
  const offHint = options.locator("#severity-tiles-hint");
  assert.equal(await offHint.isVisible(), false);
  const popup = await openPage("popup.html", popupViewport);
  await rows(popup)
    .nth(visibleProblems - 1)
    .waitFor();
  const tiles = popup.locator("#severity-tiles");
  const largeHeight = (await tiles.boundingBox()).height;

  await options.selectOption("#severity-tiles", "slim");
  await popup.locator("#severity-tiles.is-slim").waitFor();
  const slimHeight = (await tiles.boundingBox()).height;
  assert.ok(slimHeight < largeHeight / 2, `slim ${slimHeight} px, large ${largeHeight} px`);
  assert.deepEqual(await popup.locator(".tile-count").allTextContents(), ["1", "3", "1", "2", "1", "1"]);
  assert.equal(await popup.locator(".tile-name").first().isVisible(), true, "the name stays for screen readers");
  await screenshot(popup.locator("body"), "popup-tiles-slim-en");
  const high = popup.getByRole("button", { name: "3 High", exact: true });
  assert.equal(await high.getAttribute("title"), "High\nShow only this severity; click again to show all");
  await high.click();
  assert.equal(await rows(popup).count(), 3);

  await options.selectOption("#severity-tiles", "off");
  await tiles.waitFor({ state: "hidden" });
  await offHint.getByText("can no longer be filtered by severity").waitFor();
  await screenshot(options, "options-tiles-off-en");
  assert.equal(await rows(popup).count(), visibleProblems, "the filter of the tiles ends with them");
  await screenshot(popup.locator("body"), "popup-tiles-off-en");
  await options.selectOption("#severity-tiles", "large");
  await popup.close();
});

test("sorts the list as chosen", async () => {
  await openTab("display");
  assert.deepEqual(await options.locator("#problem-order option").allTextContents(), ["Newest first", "Oldest first", "By severity", "By host"]);
  assert.equal(await options.inputValue("#problem-order"), "newest");
  const popup = await openPage("popup.html", popupViewport);
  const ends = async () => {
    const names = await rows(popup).locator(".problem-cell a").allTextContents();
    return [names.at(0), names.at(-1)].map((name) => name.replace(/ \(.*\)$/, ""));
  };
  const expectEnds = (first, last) =>
    waitFor(`${first} … ${last}`, async () => (await rows(popup).count()) === visibleProblems && (await ends()).join() === [first, last].join(), 10);
  await expectEnds("HTTP service is down", "Toner is low");
  await options.selectOption("#problem-order", "oldest");
  await expectEnds("Toner is low", "HTTP service is down");
  await options.selectOption("#problem-order", "severity");
  const severities = async () => {
    const titles = await rows(popup)
      .locator(".problem-cell")
      .evaluateAll((cells) => cells.map((cell) => cell.title));
    return titles.join();
  };
  await waitFor(
    "the most severe problems first",
    async () => (await severities()) === "Disaster,High,High,High,Average,Warning,Warning,Information,Not classified",
    10,
  );
  await options.selectOption("#problem-order", "host");
  await waitFor(
    "the hosts in their order",
    async () => {
      const hosts = await rows(popup).locator(".host-cell").allTextContents();
      return [...new Set(hosts)].join() === "core-switch,db-01,printer-2nd-floor,web-01,web-02";
    },
    10,
  );
  await options.selectOption("#problem-order", "newest");
  await expectEnds("HTTP service is down", "Toner is low");
  await popup.close();
});

test("shows operational data behind the name, in a column or not at all", async () => {
  await openTab("display");
  const choices = await options.locator("#operational-data option").allTextContents();
  assert.deepEqual(choices, ["Behind the problem name", "In a separate column", "Off"]);
  const popup = await openPage("popup.html", popupViewport);
  const heading = popup.getByRole("columnheader", { name: "Operational data" });
  const disk = rows(popup).filter({ hasText: "Disk space is critically low" });
  await disk.waitFor();
  assert.equal(await heading.count(), 0);

  await options.selectOption("#operational-data", "column");
  await heading.waitFor();
  assert.equal(await disk.locator(".problem-cell").textContent(), "Disk space is critically low on /var");
  assert.equal(await disk.locator(".opdata-cell").textContent(), "Used: 97.2 %");
  assert.ok(await popup.locator(".table-scroll").evaluate((table) => table.scrollWidth <= table.clientWidth), "all columns fit into the popup");
  await screenshot(popup.locator("body"), "popup-opdata-column-en");
  await popup.fill("#search", "97.2");
  assert.equal(await rows(popup).count(), 1);

  await options.selectOption("#operational-data", "off");
  await popup.locator("#empty").waitFor();
  assert.equal(await heading.count(), 0);
  await popup.fill("#search", "");
  assert.equal(await disk.textContent().then((text) => text.includes("97.2")), false);
  await options.selectOption("#operational-data", "name");
  await popup.close();
});

test("applies the host group filter", async () => {
  await openTab("filters");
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

test("filters hosts, problems and tags with wildcards", async () => {
  const field = (row, column) => options.getByRole("textbox", { name: `${row} ${column}`, exact: true });
  const setPatterns = async (row, column, text) => {
    await field(row, column).fill(text);
    await field(row, column).press("Tab");
  };
  const names = (state) => state.problems.map((problem) => problem.name).sort();

  await setPatterns("Hosts", "Show only", "web-*\n\n DB-* ");
  let state = await waitForState("the shown hosts", (next) => next.problems.length === 6);
  assert.ok(state.problems.every((problem) => ["web-01", "web-02", "db-01"].includes(problem.hosts[0].name)));
  assert.equal(await field("Hosts", "Show only").inputValue(), "web-*\nDB-*");
  assert.deepEqual((await storedSettings()).includeHosts, ["web-*", "DB-*"]);

  await setPatterns("Problems", "Hide", "*postgresql*");
  await waitForState("the hidden problems", (next) => next.problems.length === 4);
  await setPatterns("Tags", "Hide", "scope:notice");
  state = await waitForState("the hidden tag", (next) => next.problems.length === 3);
  assert.deepEqual(names(state), ["Disk space is critically low on /var", "HTTP service is down", "High CPU load"]);
  await setPatterns("Tags", "Show only", "scope:perf*\ncomponent: http");
  state = await waitForState("the shown tags", (next) => next.problems.length === 2);
  assert.deepEqual(names(state), ["HTTP service is down", "High CPU load"]);

  const popup = await openPage("popup.html", popupViewport);
  await rows(popup).nth(1).waitFor();
  assert.equal(await rows(popup).count(), 2);
  await popup.close();
  await screenshot(options.locator(".card", { has: options.locator(".text-filters") }), "options-text-filters-en");

  // Closing the page does not end the editing with a change event, so the patterns are also saved while typing.
  await field("Hosts", "Hide").fill(" printer-* ");
  await waitFor("the patterns saved while typing", async () => (await storedSettings()).excludeHosts.includes("printer-*"), 5);
  assert.equal(await field("Hosts", "Hide").inputValue(), " printer-* ", "the text being typed stays as it is");
  assert.ok(await field("Hosts", "Hide").evaluate((input) => input === document.activeElement), "the field keeps the focus");

  for (const row of ["Hosts", "Problems", "Tags"]) {
    for (const column of ["Show only", "Hide"]) {
      await setPatterns(row, column, "");
    }
  }
  await waitForState("all problems again", (next) => next.problems.length === visibleProblems);
});

test("follows the colour scheme of the browser and the theme setting", async () => {
  await openTab("general");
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
  for (const tab of ["filters", "alerts", "display"]) {
    await openTab(tab);
    await screenshot(options, `options-${tab}-dark-en`);
  }
  await openTab("general");
  await options.selectOption("#theme", "auto");
  await popup.close();
});

test("switches to German in the settings", async () => {
  await openTab("general");
  await options.selectOption("#language", "de");
  await options.waitForFunction(() => document.documentElement.lang === "de");
  assert.match(await options.locator("#connection-status").textContent(), /Verbunden mit Zabbix 8\.0/);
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
  for (const tab of ["filters", "alerts", "display", "general"]) {
    await openTab(tab);
    await screenshot(options, `options-${tab}-light-de`);
  }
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

test("opens the popup with only the new problems", async () => {
  await openTab("alerts");
  const autoPopup = options.getByRole("combobox", { name: "Open the popup", exact: true });
  assert.equal(await autoPopup.isEnabled(), true);
  assert.match(await options.locator("#auto-popup-hint").textContent(), /as if you had clicked the icon/);
  await autoPopup.selectOption("new");
  await screenshot(options.locator(".card", { has: autoPopup }), "options-new-problems-en");
  await withNewProblem(async ({ eventid }) => {
    await closeOpenedPopup();
    const request = (mode) =>
      options.evaluate(
        ([chosen, id]) => chrome.storage.session.set({ popupRequest: { mode: chosen, eventids: [id], createdAt: Date.now() } }),
        [mode, eventid],
      );
    await request("new");
    const popup = await openPage("popup.html", popupViewport);
    await popup.locator("#new-only").getByText("Only the new problems are shown.").waitFor();
    await rows(popup).first().waitFor();
    assert.deepEqual(await rows(popup).locator(".problem-cell").allTextContents(), ["High memory utilization (Used: 96.3 %)"]);
    assert.equal(await popup.locator("#problems tr.is-new").count(), 1);
    await screenshot(popup.locator("body"), "popup-auto-new-en");
    await popup.getByRole("button", { name: "Show all" }).click();
    await rows(popup).nth(visibleProblems).waitFor();
    assert.equal(await popup.locator("#new-only").isHidden(), true);
    assert.equal(await popup.locator("#problems tr.is-new").count(), 1, "the new problem stays highlighted");
    await popup.close();

    // A popup the user opens afterwards shows the usual list.
    const again = await openPage("popup.html", popupViewport);
    await rows(again).nth(visibleProblems).waitFor();
    assert.equal(await again.locator("#new-only").isHidden(), true);
    await again.close();

    // With "all" the popup shows every problem and highlights the new ones.
    await request("all");
    const all = await openPage("popup.html", popupViewport);
    await rows(all).nth(visibleProblems).waitFor();
    assert.equal(await all.locator("#new-only").isHidden(), true);
    assert.deepEqual(await all.locator("#problems tr.is-new .problem-cell").allTextContents(), ["High memory utilization (Used: 96.3 %)"]);
    await all.close();
  });
  await autoPopup.selectOption("off");
});

test("plays the chosen sound and an own MP3 file", async () => {
  await openTab("alerts");
  const sound = options.getByRole("combobox", { name: "Play a sound", exact: true });
  assert.equal(await sound.inputValue(), "off");
  assert.equal(await options.isDisabled("#test-sound"), true);
  assert.deepEqual(await sound.locator("option").allTextContents(), ["Off", "Ding-dong", "Beep", "Bell", "Alarm", "Ping", "Own MP3 file"]);
  const playAndWait = async () => {
    await options.click("#test-sound");
    await options.locator("#sound-status").getByText("Sound played.").waitFor();
  };
  try {
    await sound.selectOption("bell");
    await playAndWait();
    const offscreenDocuments = await options.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] })).length);
    assert.equal(offscreenDocuments, 1, "Chromium plays in an offscreen document");

    await sound.selectOption("custom");
    assert.match(await options.locator("#sound-file-name").textContent(), /No file chosen yet/);
    await playAndWait();
    await options.setInputFiles("#sound-file", { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("no sound") });
    await options.locator("#sound-status").getByText("Please choose an MP3 file.").waitFor();
    await options.setInputFiles("#sound-file", { name: "fake.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("no sound either") });
    await options.locator("#sound-status").getByText("The browser cannot play this file.").waitFor();
    await options.setInputFiles("#sound-file", { name: "silence.mp3", mimeType: "audio/mpeg", buffer: silentMp3() });
    await options.locator("#sound-status").getByText("Saved: silence.mp3").waitFor();
    assert.equal(await options.locator("#sound-file-name").textContent(), "Current file: silence.mp3");
    await screenshot(options.locator(".card", { has: sound }), "options-sound-en");
    await playAndWait();
  } finally {
    await sound.selectOption("off");
  }
});

test("acknowledges a problem with a message from the popup", async () => {
  const name = "High CPU load";
  const [event] = await callZabbix(zabbixUrl, "problem.get", { output: ["eventid"], source: 0, object: 0, search: { name } }, token);
  const popup = await openPage("popup.html", popupViewport);
  const row = rows(popup).filter({ hasText: name });
  const dialog = popup.getByRole("dialog", { name: "Acknowledge problem" });
  const acknowledgeButton = dialog.getByRole("button", { name: "Acknowledge", exact: true });
  try {
    await row.waitFor();
    const acknowledged = rows(popup).filter({ hasText: "Too many PostgreSQL connections" });
    assert.equal(await acknowledged.getByRole("button").count(), 0, "an acknowledged problem has no button");
    const open = row.getByRole("button", { name: "No", exact: true });
    assert.equal(await open.getAttribute("title"), "Acknowledge problem");

    await open.click();
    await dialog.waitFor();
    assert.equal(await dialog.locator("#acknowledge-problem").textContent(), `web-01: ${name}`);
    await popup.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });

    await open.click();
    await dialog.getByRole("textbox", { name: "Message (optional)" }).fill("Looking into it.");
    await screenshot(popup, "popup-acknowledge-en");
    // A token that Zabbix rejects shows its answer in the dialog and keeps the message.
    const settings = await storedSettings();
    await options.evaluate((stored) => chrome.storage.local.set({ settings: { ...stored, apiToken: "rejected" } }), settings);
    await acknowledgeButton.click();
    await dialog.locator('#acknowledge-status[data-kind="error"]').waitFor();
    assert.match(await dialog.locator("#acknowledge-status").textContent(), /^Zabbix reports: /);
    assert.equal(await dialog.getByRole("textbox").inputValue(), "Looking into it.");
    assert.equal(await acknowledgeButton.isEnabled(), true);
    await options.evaluate((stored) => chrome.storage.local.set({ settings: stored }), settings);
    await waitForState("the problems with the valid token", (next) => next.error === null);

    await acknowledgeButton.click();
    await dialog.waitFor({ state: "hidden" });
    await row.locator(".ack-cell.green").waitFor();
    assert.equal(await row.locator(".ack-cell").textContent(), "Yes");
    const [problem] = await callZabbix(
      zabbixUrl,
      "problem.get",
      { output: ["acknowledged"], eventids: [event.eventid], selectAcknowledges: ["action", "message"] },
      token,
    );
    assert.equal(problem.acknowledged, "1");
    assert.deepEqual([problem.acknowledges[0].action, problem.acknowledges[0].message], ["6", "Looking into it."]);
  } finally {
    await callZabbix(zabbixUrl, "event.acknowledge", { eventids: [event.eventid], action: 16 }, token);
  }
  await waitFor(
    "the problem unacknowledged again",
    async () => {
      await refresh();
      return (await readState())?.problems.some((problem) => problem.name === name && !problem.acknowledged);
    },
    stateTimeoutSeconds,
  );
  await popup.close();
});

test("explains a declined notification permission", async () => {
  await openTab("alerts");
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
  assert.equal(await options.isEnabled("#notification-severity"), true);
  assert.equal(await options.inputValue("#notification-severity"), "2");
  await options.click("#test-notification");
  await options.locator("#notification-status").getByText("Test notification sent").waitFor();
  assert.ok("test" in (await options.evaluate(() => chrome.notifications.getAll())));
  await screenshot(options.locator(".card", { has: options.locator("#notifications") }), "options-notifications-en");
});

test("notifies about a new problem", async () => {
  await withNewProblem(async () => {
    assert.equal((await waitFor("the notification", async () => (await eventNotifications()).length > 0 && eventNotifications(), 10)).length, 1);
    const { knownEventFilter } = await options.evaluate(() => chrome.storage.session.get("knownEventFilter"));
    assert.match(knownEventFilter, /^[0-9a-f]{64}$/, "only a digest of the filter key, which names the token");
  });
});

test("announces new problems in each way from its own severity", async () => {
  await openTab("alerts");
  const severity = (name) => options.getByRole("combobox", { name: `${name} From severity`, exact: true });
  assert.equal(await severity("Popup").isDisabled(), true, "no severity for an alert that is off");
  assert.equal(await severity("Sound").isDisabled(), true);
  await options.evaluate(async () => {
    const shown = Object.keys(await chrome.notifications.getAll());
    await Promise.all(shown.map((id) => chrome.notifications.clear(id)));
  });
  await severity("Desktop notification").selectOption("5");
  await options.selectOption("#auto-popup", "new");
  await severity("Popup").selectOption("4");
  await waitFor("the thresholds", async () => (await storedSettings()).autoPopupSeverity === 4, 10);
  assert.equal((await storedSettings()).notificationSeverity, 5);
  await screenshot(options, "options-alerts-en");
  // The problem is of severity high, so only the popup announces it.
  await withNewProblem(async () => {
    await closeOpenedPopup();
    assert.deepEqual(await eventNotifications(), []);
  });
  await options.selectOption("#auto-popup", "off");

  await options.evaluate(() => {
    window.playedSounds = [];
    chrome.runtime.onMessage.addListener((message) => {
      if (message.type === "play-sound") {
        window.playedSounds.push(message.sound);
      }
    });
  });
  const playedSounds = () => options.evaluate(() => window.playedSounds);
  await options.selectOption("#sound", "ping");
  await severity("Sound").selectOption("5");
  await waitFor("the threshold of the sound", async () => (await storedSettings()).soundSeverity === 5, 10);
  await withNewProblem(async () => assert.deepEqual(await eventNotifications(), []));
  assert.deepEqual(await playedSounds(), []);
  await severity("Sound").selectOption("4");
  await waitFor("the threshold of the sound", async () => (await storedSettings()).soundSeverity === 4, 10);
  await withNewProblem(async () => {
    await waitFor("the sound", async () => (await playedSounds()).length > 0, 10);
    assert.deepEqual(await playedSounds(), ["ping"]);
    assert.deepEqual(await eventNotifications(), []);
  });
  await options.selectOption("#sound", "off");
  await severity("Desktop notification").selectOption("2");
});

test("lets a new problem blink for the blink period of Zabbix", async () => {
  await openTab("display");
  assert.equal((await readState()).blinkSeconds, 120);
  assert.equal(await options.isChecked("#blink-new-problems"), true);
  assert.match(await options.locator("#blink-hint").textContent(), /currently 2m;/);
  await withNewProblem(async () => {
    const popup = await openPage("popup.html", popupViewport);
    const fresh = rows(popup).filter({ hasText: "High memory utilization" });
    await fresh.waitFor();
    assert.equal(await popup.locator("#problems tr.is-new").count(), 1, "only the new problem blinks");
    // The popup renders the list anew when its own check on opening is done, so the cell is looked up and read in one
    // step; a cell found before and read after the new rendering would no longer be part of the page.
    const newCellStyle = (property) =>
      popup.evaluate((name) => {
        const cell = document.querySelector("#problems tr.is-new td");
        return cell === null ? null : getComputedStyle(cell)[name];
      }, property);
    assert.equal(await newCellStyle("animationName"), "problem-blink");
    await popup.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await newCellStyle("animationName"), "none", "no blinking with reduced motion");
    assert.equal(await newCellStyle("fontWeight"), "600");
    await screenshot(popup.locator("body"), "popup-new-problem-en");
    await options.uncheck("#blink-new-problems");
    await popup.locator("#problems tr.is-new").waitFor({ state: "detached" });
    await options.check("#blink-new-problems");
    await popup.close();
  });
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

test("gives back the access to a server whose address was replaced", async () => {
  // Stands in for the prompt of the browser, which the tests cannot answer.
  await options.evaluate(() => {
    window.removedOrigins = [];
    Object.defineProperty(chrome.permissions, "request", { value: async () => true });
    Object.defineProperty(chrome.permissions, "remove", { value: async ({ origins }) => window.removedOrigins.push(...origins) });
  });
  const removedOrigins = () => options.evaluate(() => window.removedOrigins);
  const zabbixOrigin = `http://${new URL(zabbixUrl).hostname}/*`;
  assert.equal(await (await connect("http://replaced.invalid/zabbix", token)).getAttribute("data-kind"), "error");
  assert.deepEqual(await removedOrigins(), [zabbixOrigin]);
  assert.equal(await (await connect("http://replaced.invalid", token)).getAttribute("data-kind"), "error");
  assert.deepEqual(await removedOrigins(), [zabbixOrigin], "another path of the same server keeps the access");
  assert.equal(await (await connect(zabbixUrl, token)).getAttribute("data-kind"), "ok");
  assert.deepEqual(await removedOrigins(), [zabbixOrigin, "http://replaced.invalid/*"]);
  await options.reload();
  await waitForState("the recovery", (next) => next.error === null);
});

test("checks regularly again after the browser dropped the alarm", async () => {
  const alarm = () => options.evaluate(() => chrome.alarms.get("poll"));
  assert.ok(await alarm());
  const session = await context.newCDPSession(options);
  await session.send("ServiceWorker.enable");
  await session.send("ServiceWorker.stopAllWorkers");
  await options.evaluate(() => chrome.alarms.clear("poll"));
  await refresh();
  await waitFor("the alarm", alarm, 10);
  await session.detach();
});

test("uses German in a German browser", async () => {
  const { browser, id } = await launch("de-DE");
  const popup = await openPage("popup.html", popupViewport, browser, id);
  await popup.locator("#message-action").waitFor();
  assert.equal(await popup.evaluate(() => document.documentElement.lang), "de");
  assert.match(await popup.locator("#message-text").textContent(), /API-Token/);
  await screenshot(popup.locator("body"), "popup-not-configured-de");
});
