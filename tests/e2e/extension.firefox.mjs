// Loads the built extension into Firefox and checks its main functions against the test Zabbix from
// tests/zabbix/compose.yaml. The full tests run in Chromium (extension.e2e.mjs); these check that the shared code
// also works in Firefox. Needs the test Zabbix with the firefox service of that file:
// docker compose -f tests/zabbix/compose.yaml --profile firefox up -d --wait

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { callZabbix, pushValues, tokenFile, waitFor } from "../zabbix/api.mjs";
import { root, zabbixUrl } from "./browser.mjs";
import { choose, fill, find, firefoxZabbixUrl, launchFirefox, openPage, run, textOf, waitUntil } from "./firefox.mjs";

// Constants
const outputFolder = join(root, "tests", "e2e", "output");
const token = readFileSync(tokenFile, "utf8").trim();
const visibleProblems = 9;
const acknowledgedProblems = 2;
const stateTimeoutSeconds = 60;

// Browser
let driver;
let optionsTab;

async function screenshot(name, selector = "body") {
  const image = await (await find(driver, selector)).takeScreenshot();
  const version = (await driver.getCapabilities()).getBrowserVersion();
  writeFileSync(join(outputFolder, `firefox-${version.split(".")[0]}-${name}.png`), image, "base64");
}

/** Opens the popup page in a new tab, runs the checks and closes the tab again. */
async function withPopup(check) {
  await openPage(driver, "popup.html");
  await driver.manage().window().setRect({ width: 680, height: 700 });
  try {
    await check();
  } finally {
    await driver.close();
    await driver.switchTo().window(optionsTab);
    await driver.manage().window().setRect({ width: 1100, height: 900 });
  }
}

// Extension state
function readState() {
  return run(driver, `return (await chrome.storage.session.get("state")).state ?? null;`);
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

function badge() {
  return run(driver, `return { text: await chrome.action.getBadgeText({}), color: await chrome.action.getBadgeBackgroundColor({}) };`);
}

function refresh() {
  return run(driver, `return chrome.runtime.sendMessage({ type: "refresh" });`);
}

// Options page
async function openTab(name) {
  await (await find(driver, `#tab-${name}`)).click();
}

async function connect(serverUrl, apiToken) {
  // The page marks the first tab when it is ready; before that a click would only submit the empty form.
  await find(driver, '[role="tab"][aria-selected="true"]');
  await fill(driver, "#server-url", serverUrl);
  await fill(driver, "#api-token", apiToken);
  await (await find(driver, "#connect")).click();
  return waitUntil(driver, "the connection status", async () => {
    const kind = await (await find(driver, "#connection-status")).getAttribute("data-kind");
    return ["ok", "error"].includes(kind) ? kind : null;
  });
}

// Setup
before(async () => {
  mkdirSync(outputFolder, { recursive: true });
  driver = await launchFirefox();
  optionsTab = await driver.getWindowHandle();
  await driver.manage().window().setRect({ width: 1100, height: 900 });
});

after(async () => {
  await driver?.quit();
});

// Tests
test("starts the background script and asks for the configuration first", async () => {
  const state = await waitForState("the first check", (next) => next.error !== null);
  assert.equal(state.error.kind, "notConfigured");
  assert.equal((await badge()).text, "?");
  await withPopup(async () => {
    await waitUntil(driver, "the request for an API token", async () => /API token/.test(await textOf(driver, "#message-text")));
    assert.equal(await (await find(driver, "#message-action")).isDisplayed(), true);
    await screenshot("popup-not-configured");
  });
});

test("connects to Zabbix 8.0 and lists the host groups", async () => {
  assert.equal(await connect(firefoxZabbixUrl, token), "ok", await textOf(driver, "#connection-status"));
  assert.match(await textOf(driver, "#connection-status"), /Connected to Zabbix 8\.0/);
  assert.equal(await (await find(driver, "#connection-form")).isDisplayed(), false, "the working connection takes one line");
  await waitUntil(driver, "the host groups", async () => (await textOf(driver, "#groups")).includes("Office/Printers"));
  await screenshot("options");
});

test("shows the problems in the popup and on the icon", async () => {
  const unacknowledged = await waitForState("the problems", (next) => next.error === null && next.problems.length > 0);
  assert.equal(unacknowledged.problems.length, visibleProblems - acknowledgedProblems);
  await choose(driver, "#acknowledgement", "all");
  await waitForState("all problems", (next) => next.error === null && next.problems.length === visibleProblems);
  assert.deepEqual(await badge(), { text: String(visibleProblems), color: [228, 89, 89, 255] });
  await withPopup(async () => {
    await waitUntil(driver, "the problem list", async () => (await driver.findElements({ css: "#problems tr" })).length === visibleProblems);
    assert.match(await textOf(driver, "#problems tr:first-child .problem-cell"), /HTTP service is down/);
    const counts = await run(driver, `return [...document.querySelectorAll(".tile-count")].map((count) => count.textContent);`);
    assert.deepEqual(counts, ["1", "3", "1", "2", "1", "1"]);
    await screenshot("popup");
  });
});

test("shows operational data in a column of its own", async () => {
  await openTab("display");
  await choose(driver, "#operational-data", "column");
  await withPopup(async () => {
    await waitUntil(driver, "the column", async () => (await find(driver, "#opdata-heading")).isDisplayed());
    await waitUntil(driver, "the problem list", async () => (await driver.findElements({ css: "#problems .opdata-cell" })).length === visibleProblems);
    assert.equal(await run(driver, `const table = document.querySelector(".table-scroll"); return table.scrollWidth <= table.clientWidth;`), true);
    await screenshot("popup-opdata-column");
  });
  await choose(driver, "#operational-data", "name");
});

test("sends a test notification and notifies about a new problem", async () => {
  // Headless Firefox has no place to show notifications and closes them at once, so the test collects them on closing.
  await run(driver, "window.shownNotifications = []; chrome.notifications.onClosed.addListener((id) => window.shownNotifications.push(id));");
  await openTab("alerts");
  await (await find(driver, "#notifications")).click();
  await waitUntil(driver, "the test button", async () => (await find(driver, "#test-notification")).isEnabled());
  assert.equal(await run(driver, `return document.querySelector("#notification-severity").value;`), "2");
  await (await find(driver, "#test-notification")).click();
  await waitUntil(driver, "the test notification", async () => /Test notification sent/.test(await textOf(driver, "#notification-status")));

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
    const notifications = await waitUntil(driver, "the notification", async () => {
      const shown = await run(driver, "return [...window.shownNotifications, ...Object.keys(await chrome.notifications.getAll())];");
      return shown.some((id) => id.startsWith("event:")) ? shown : null;
    });
    assert.ok(notifications.includes("test"), JSON.stringify(notifications));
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

test("acknowledges a problem with a message", async () => {
  const name = "High CPU load";
  const [event] = await callZabbix(zabbixUrl, "problem.get", { output: ["eventid"], source: 0, object: 0, search: { name } }, token);
  try {
    await withPopup(async () => {
      await waitUntil(driver, "the problem list", async () => (await driver.findElements({ css: "#problems tr" })).length === visibleProblems);
      const row = await driver.findElement({ xpath: `//tr[.//a[starts-with(., "${name}")]]` });
      await (await row.findElement({ css: ".ack-button" })).click();
      await waitUntil(driver, "the dialog", async () => (await find(driver, "#acknowledge-dialog")).isDisplayed());
      await fill(driver, "#acknowledge-message", "Looking into it.");
      await screenshot("popup-acknowledge");
      await (await find(driver, "#acknowledge-confirm")).click();
      await waitUntil(driver, "the closed dialog", async () => !(await (await find(driver, "#acknowledge-dialog")).isDisplayed()));
    });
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
      return (await readState())?.problems.some((item) => item.name === name && !item.acknowledged);
    },
    stateTimeoutSeconds,
  );
});

test("opens the popup for a new problem from Firefox 149", async () => {
  await openTab("alerts");
  const version = Number((await driver.getCapabilities()).getBrowserVersion().split(".")[0]);
  const supported = version >= 149;
  assert.equal(await (await find(driver, "#auto-popup")).isEnabled(), supported);
  assert.match(await textOf(driver, "#auto-popup-hint"), supported ? /as if you had clicked the icon/ : /Firefox 149 or later/);
  if (!supported) {
    return;
  }
  await choose(driver, "#auto-popup", "new");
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
    // The popup takes the request of the background script when it opens.
    await waitFor("the popup", async () => !(await run(driver, `return "popupRequest" in (await chrome.storage.session.get("popupRequest"));`)), 10);
  } finally {
    await choose(driver, "#auto-popup", "off");
    await pushValues(zabbixUrl, [{ itemid: item.itemid, value: "61.5", clock: clock + 1 }], token);
  }
  await waitFor(
    "the resolved problem",
    async () => {
      await refresh();
      return !(await readState())?.problems.some((problem) => problem.name === "High memory utilization");
    },
    stateTimeoutSeconds,
  );
});

test("plays the chosen sound in the background page", async () => {
  await openTab("alerts");
  await choose(driver, "#sound", "bell");
  try {
    await waitUntil(driver, "the play button", async () => (await find(driver, "#test-sound")).isEnabled());
    await (await find(driver, "#test-sound")).click();
    await waitUntil(driver, "the sound", async () => (await (await find(driver, "#sound-status")).getAttribute("data-kind")) || null);
    assert.equal(await (await find(driver, "#sound-status")).getAttribute("data-kind"), "ok", await textOf(driver, "#sound-status"));
  } finally {
    await choose(driver, "#sound", "off");
  }
});

test("switches to German in the settings", async () => {
  await openTab("general");
  await choose(driver, "#language", "de");
  await waitUntil(driver, "the German settings", async () => (await textOf(driver, 'label[for="language"]')) === "Sprache");
  await withPopup(async () => {
    await waitUntil(driver, "the German popup", async () => /Aktuelle Probleme/.test(await textOf(driver, "#problem-list h2")));
    await screenshot("popup-de");
  });
  await choose(driver, "#language", "en");
});
