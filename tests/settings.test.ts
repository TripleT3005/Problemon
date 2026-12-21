import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  defaultSettings,
  isConfigured,
  isValidServerUrl,
  needsNewCheck,
  normalizeServerUrl,
  normalizeSettings,
  originPattern,
  problemFilterDigest,
  problemFilterKey,
  sendsTokenInPlainText,
} from "../src/shared/settings.ts";

describe("normalizeSettings", () => {
  test("uses the defaults for missing or invalid values", () => {
    assert.deepEqual(normalizeSettings(undefined), defaultSettings);
    assert.deepEqual(
      normalizeSettings({
        refreshSeconds: 5,
        theme: "pink",
        acknowledgement: 1,
        badgeSeverity: 9,
        notifications: "yes",
        severityTiles: "tiny",
        problemOrder: "random",
        operationalData: true,
        blinkNewProblems: 1,
        includeHosts: "web-*",
        autoPopup: "always",
        sound: "siren",
        excludeTags: [" ", 5],
      }),
      defaultSettings,
    );
    assert.equal(defaultSettings.severityTiles, "large");
    assert.equal(defaultSettings.problemOrder, "newest");
    assert.equal(defaultSettings.operationalData, "name");
    assert.equal(defaultSettings.blinkNewProblems, true);
    assert.equal(defaultSettings.autoPopup, "off");
    assert.equal(defaultSettings.sound, "off");
    assert.deepEqual([defaultSettings.notificationSeverity, defaultSettings.autoPopupSeverity, defaultSettings.soundSeverity], [2, 2, 2]);
  });

  test("keeps valid values", () => {
    const settings = normalizeSettings({
      serverUrl: " https://zabbix.example.com/zabbix/ ",
      apiToken: " secret ",
      refreshSeconds: 300,
      severities: [5, 3, 3, 9, "4"],
      acknowledgement: "all",
      badgeSeverity: 4,
      includeGroupIds: ["2", "2", "abc", 7],
      includeHosts: [" web-* ", "web-*", "db-01"],
      excludeTags: ["scope:notice"],
      autoPopup: "new",
      sound: "custom",
      notificationSeverity: 3,
      autoPopupSeverity: 4,
      soundSeverity: 5,
      severityTiles: "slim",
      problemOrder: "host",
      operationalData: "column",
      blinkNewProblems: false,
      theme: "dark",
      language: "de",
    });
    assert.equal(settings.serverUrl, "https://zabbix.example.com/zabbix");
    assert.equal(settings.apiToken, "secret");
    assert.equal(settings.refreshSeconds, 300);
    assert.deepEqual(settings.severities, [3, 5]);
    assert.equal(settings.acknowledgement, "all");
    assert.equal(settings.badgeSeverity, 4);
    assert.deepEqual(settings.includeGroupIds, ["2"]);
    assert.deepEqual(settings.includeHosts, ["web-*", "db-01"]);
    assert.deepEqual(settings.excludeTags, ["scope:notice"]);
    assert.equal(settings.autoPopup, "new");
    assert.equal(settings.sound, "custom");
    assert.deepEqual([settings.notificationSeverity, settings.autoPopupSeverity, settings.soundSeverity], [3, 4, 5]);
    assert.equal(settings.severityTiles, "slim");
    assert.equal(settings.problemOrder, "host");
    assert.equal(settings.operationalData, "column");
    assert.equal(settings.blinkNewProblems, false);
    assert.equal(settings.theme, "dark");
    assert.equal(settings.language, "de");
  });

  test("takes the shared threshold of earlier versions for all three alerts", () => {
    for (const stored of [{ newProblemSeverity: 4 }, { notificationSeverity: 4 }]) {
      const settings = normalizeSettings(stored);
      assert.deepEqual([settings.notificationSeverity, settings.autoPopupSeverity, settings.soundSeverity], [4, 4, 4]);
      assert.equal("newProblemSeverity" in settings, false);
    }
    const changed = normalizeSettings({ newProblemSeverity: 3, soundSeverity: 5 });
    assert.deepEqual([changed.notificationSeverity, changed.autoPopupSeverity, changed.soundSeverity], [3, 3, 5]);
  });

  test("allows to show no severity at all", () => {
    assert.deepEqual(normalizeSettings({ severities: [] }).severities, []);
  });
});

describe("server address", () => {
  test("removes pages and trailing slashes that were pasted with the address", () => {
    assert.equal(normalizeServerUrl("https://zabbix.example.com/zabbix.php?action=dashboard.view"), "https://zabbix.example.com");
    assert.equal(normalizeServerUrl("http://zabbix.example.com:8080/zabbix/api_jsonrpc.php"), "http://zabbix.example.com:8080/zabbix");
    assert.equal(normalizeServerUrl("https://zabbix.example.com///"), "https://zabbix.example.com");
  });

  test("needs http or https and a host", () => {
    assert.equal(isValidServerUrl("https://zabbix.example.com"), true);
    assert.equal(isValidServerUrl("http://zabbix.example.com:8080/zabbix"), true);
    assert.equal(isValidServerUrl("zabbix.example.com"), false);
    assert.equal(isValidServerUrl("ftp://zabbix.example.com"), false);
    assert.equal(isValidServerUrl("https://user:password@zabbix.example.com"), false);
  });

  test("asks for the host without the port, as match patterns cannot name one", () => {
    assert.equal(originPattern("http://zabbix.example.com:8080/zabbix"), "http://zabbix.example.com/*");
  });

  test("counts as configured with an address and a token", () => {
    assert.equal(isConfigured(normalizeSettings({ serverUrl: "https://zabbix.example.com" })), false);
    assert.equal(isConfigured(normalizeSettings({ serverUrl: "https://zabbix.example.com", apiToken: "token" })), true);
  });
});

describe("sendsTokenInPlainText", () => {
  test("warns about http addresses that leave the computer", () => {
    assert.equal(sendsTokenInPlainText("http://zabbix.example.com:8080/zabbix"), true);
    assert.equal(sendsTokenInPlainText("HTTP://192.0.2.10"), true);
    assert.equal(sendsTokenInPlainText("https://zabbix.example.com"), false);
    assert.equal(sendsTokenInPlainText("http://localhost:8080"), false);
    assert.equal(sendsTokenInPlainText("http://127.0.0.1"), false);
    assert.equal(sendsTokenInPlainText("http://[::1]:8080"), false);
    assert.equal(sendsTokenInPlainText("zabbix.example.com"), false);
  });
});

describe("needsNewCheck", () => {
  test("asks Zabbix again only for settings that change the problems or the interval", () => {
    assert.equal(needsNewCheck(defaultSettings, { ...defaultSettings, theme: "dark", language: "de", badgeSeverity: 4, notifications: true }), false);
    assert.equal(needsNewCheck(defaultSettings, { ...defaultSettings, problemOrder: "severity", operationalData: "column" }), false);
    assert.equal(needsNewCheck(defaultSettings, { ...defaultSettings, refreshSeconds: 300 }), true);
    assert.equal(needsNewCheck(defaultSettings, { ...defaultSettings, severities: [5] }), true);
    assert.equal(needsNewCheck(defaultSettings, { ...defaultSettings, apiToken: "other" }), true);
  });
});

describe("problemFilterDigest", () => {
  test("changes with the filters and the token without containing the token", async () => {
    const settings = { ...defaultSettings, serverUrl: "https://zabbix.example.com", apiToken: "secret-token" };
    const digest = await problemFilterDigest(settings);
    assert.match(digest, /^[0-9a-f]{64}$/);
    assert.equal(await problemFilterDigest({ ...settings }), digest);
    assert.notEqual(await problemFilterDigest({ ...settings, apiToken: "other-token" }), digest);
    assert.notEqual(await problemFilterDigest({ ...settings, includeHosts: ["web-*"] }), digest);
    assert.equal(digest.includes("secret"), false);
  });
});

describe("problemFilterKey", () => {
  test("changes with the filter but not with the appearance", () => {
    const key = problemFilterKey(defaultSettings);
    assert.equal(problemFilterKey({ ...defaultSettings, theme: "dark", language: "de", refreshSeconds: 600 }), key);
    assert.notEqual(problemFilterKey({ ...defaultSettings, excludeGroupIds: ["4"] }), key);
    assert.notEqual(problemFilterKey({ ...defaultSettings, includeProblems: ["*disk*"] }), key);
    assert.notEqual(problemFilterKey({ ...defaultSettings, excludeTags: ["scope:notice"] }), key);
  });
});
