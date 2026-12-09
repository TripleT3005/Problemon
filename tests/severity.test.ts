import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  contrastTextColor,
  defaultSeverityStyles,
  normalizeColor,
  parseSeveritySettings,
  parseStoredSeverityStyles,
  toSeverityLevel,
} from "../src/shared/severity.ts";

describe("parseSeveritySettings", () => {
  test("keeps the Zabbix defaults and their text colours", () => {
    const styles = parseSeveritySettings({
      severity_name_5: "Disaster",
      severity_color_5: "E45959",
    });
    assert.deepEqual(styles, defaultSeverityStyles);
    assert.equal(styles[5]?.textColor, "#4B0C0C");
  });

  test("takes custom names and colours from the server", () => {
    const styles = parseSeveritySettings({
      severity_name_4: "Critical",
      severity_color_4: "000080",
      severity_name_2: "Warning",
      severity_color_2: "not a colour",
    });
    assert.deepEqual(styles[4], { customName: "Critical", color: "#000080", textColor: "#FFFFFF" });
    assert.deepEqual(styles[2], defaultSeverityStyles[2]);
  });

  test("falls back to the defaults without a result", () => {
    assert.deepEqual(parseSeveritySettings(null), defaultSeverityStyles);
  });
});

describe("stored styles", () => {
  test("restores valid styles and replaces broken ones", () => {
    assert.deepEqual(parseStoredSeverityStyles([...defaultSeverityStyles]), defaultSeverityStyles);
    assert.deepEqual(parseStoredSeverityStyles("broken"), defaultSeverityStyles);
  });
});

describe("colours", () => {
  test("normalizes hex colours", () => {
    assert.equal(normalizeColor("e45959"), "#E45959");
    assert.equal(normalizeColor("#abcdef"), "#ABCDEF");
    assert.equal(normalizeColor("red"), null);
  });

  test("chooses the text colour with more contrast", () => {
    assert.equal(contrastTextColor("#FFFFFF"), "#000000");
    assert.equal(contrastTextColor("#000080"), "#FFFFFF");
    assert.equal(contrastTextColor("#FFC859"), "#000000");
  });
});

describe("toSeverityLevel", () => {
  test("accepts numbers and numeric strings from 0 to 5", () => {
    assert.equal(toSeverityLevel("4", 0), 4);
    assert.equal(toSeverityLevel(2, 0), 2);
    assert.equal(toSeverityLevel(6, 3), 3);
    assert.equal(toSeverityLevel("", 3), 3);
  });
});
