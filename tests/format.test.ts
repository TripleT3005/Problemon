import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { formatFullTime, formatTime } from "../src/shared/format.ts";

const clock = 1_765_360_985;

describe("formatTime", () => {
  test("shows the time of day for today and date and time otherwise", () => {
    const date = new Date(clock * 1000);
    const nextDay = new Date(date.getTime() + 86_400_000);
    assert.equal(formatTime(clock, "en", date), new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(date));
    assert.equal(
      formatTime(clock, "de", nextDay),
      new Intl.DateTimeFormat("de", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(date),
    );
  });

  test("keeps the languages apart when it reuses formatters", () => {
    const date = new Date(clock * 1000);
    assert.notEqual(formatTime(clock, "en", date), formatTime(clock, "de", date));
    assert.equal(formatTime(clock, "en", date), formatTime(clock, "en", date));
  });
});

describe("formatFullTime", () => {
  test("shows what toLocaleString shows", () => {
    for (const language of ["en", "de"]) {
      assert.equal(formatFullTime(clock, language), new Date(clock * 1000).toLocaleString(language));
    }
  });
});
