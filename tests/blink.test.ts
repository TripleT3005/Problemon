import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { blinkSecondsLeft, defaultBlinkSeconds, parseBlinkPeriod } from "../src/shared/blink.ts";

describe("parseBlinkPeriod", () => {
  test("reads seconds with and without a time suffix", () => {
    assert.equal(parseBlinkPeriod("2m"), 120);
    assert.equal(parseBlinkPeriod("30s"), 30);
    assert.equal(parseBlinkPeriod("90"), 90);
    assert.equal(parseBlinkPeriod(" 1h "), 3600);
    assert.equal(parseBlinkPeriod("0"), 0);
  });

  test("stops at one day, the most Zabbix accepts", () => {
    assert.equal(parseBlinkPeriod("1d"), 86_400);
    assert.equal(parseBlinkPeriod("2w"), 86_400);
  });

  test("keeps the default of Zabbix for invalid values", () => {
    for (const value of [undefined, null, 120, "", "2 minutes", "-1m", "{$BLINK}"]) {
      assert.equal(parseBlinkPeriod(value), defaultBlinkSeconds, String(value));
    }
  });
});

describe("blinkSecondsLeft", () => {
  test("counts down from the start of the problem", () => {
    assert.equal(blinkSecondsLeft({ clock: 1000 }, 1000, 120), 120);
    assert.equal(blinkSecondsLeft({ clock: 1000 }, 1100, 120), 20);
    assert.equal(blinkSecondsLeft({ clock: 1000 }, 1120, 120), 0);
    assert.equal(blinkSecondsLeft({ clock: 1000 }, 5000, 120), 0);
  });

  test("lets nothing blink with a blink period of 0", () => {
    assert.equal(blinkSecondsLeft({ clock: 1000 }, 1000, 0), 0);
  });
});
