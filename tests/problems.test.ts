import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { formatDuration } from "../src/shared/format.ts";
import { badgeProblems, badgeText, matchesSearch, newProblems, sortProblems, summarize } from "../src/shared/problems.ts";
import type { SeverityLevel } from "../src/shared/severity.ts";
import type { Problem } from "../src/shared/zabbix.ts";

function problem(eventid: string, severity: SeverityLevel, clock: number, acknowledged = false): Problem {
  return {
    eventid,
    triggerid: `t${eventid}`,
    name: `Problem ${eventid}`,
    severity,
    clock,
    acknowledged,
    suppressed: false,
    opdata: "",
    hosts: [{ hostid: "1", name: "web-01" }],
  };
}

const problems = [problem("1", 2, 100), problem("2", 5, 50, true), problem("3", 2, 200), problem("4", 4, 10)];

describe("sortProblems", () => {
  test("sorts by severity, then newest first", () => {
    assert.deepEqual(
      sortProblems(problems).map((item) => item.eventid),
      ["2", "4", "3", "1"],
    );
  });
});

describe("summarize", () => {
  test("counts per severity and unacknowledged problems", () => {
    const summary = summarize(problems);
    assert.equal(summary.total, 4);
    assert.equal(summary.unacknowledged, 3);
    assert.deepEqual(summary.bySeverity, [0, 0, 2, 0, 1, 1]);
    assert.equal(summary.highestSeverity, 5);
    assert.equal(summarize([]).highestSeverity, null);
  });
});

describe("badge", () => {
  test("counts all or only unacknowledged problems", () => {
    assert.equal(badgeProblems(problems, "all", 0).length, 4);
    assert.deepEqual(
      badgeProblems(problems, "unacknowledged", 0).map((item) => item.eventid),
      ["1", "3", "4"],
    );
  });

  test("counts only problems from the chosen severity", () => {
    assert.deepEqual(
      badgeProblems(problems, "all", 4).map((item) => item.eventid),
      ["2", "4"],
    );
    assert.deepEqual(
      badgeProblems(problems, "unacknowledged", 4).map((item) => item.eventid),
      ["4"],
    );
    assert.equal(badgeProblems(problems, "all", 5).length, 1);
  });

  test("shows nothing for zero and caps large numbers", () => {
    assert.equal(badgeText(0), "");
    assert.equal(badgeText(42), "42");
    assert.equal(badgeText(1234), "999+");
  });
});

describe("newProblems", () => {
  test("reports nothing on the first check", () => {
    assert.deepEqual(newProblems(problems, null, 0), []);
  });

  test("reports unknown problems from the minimum severity", () => {
    const fresh = newProblems(problems, new Set(["1"]), 3);
    assert.deepEqual(
      fresh.map((item) => item.eventid),
      ["2", "4"],
    );
  });
});

describe("matchesSearch", () => {
  test("finds every word in name, operational data or host", () => {
    assert.equal(matchesSearch(problem("1", 2, 0), "web problem"), true);
    assert.equal(matchesSearch(problem("1", 2, 0), "WEB-01"), true);
    assert.equal(matchesSearch(problem("1", 2, 0), "db"), false);
    assert.equal(matchesSearch(problem("1", 2, 0), "  "), true);
  });
});

describe("formatDuration", () => {
  const short = (unit: string, count: number) => `${count}${unit[0]}`;

  test("shows the three largest units from the first one that is not zero", () => {
    assert.equal(formatDuration(2 * 86_400 + 4 * 3_600 + 13 * 60 + 5, short), "2d 4h 13m");
    assert.equal(formatDuration(3_600 * 5 + 7, short), "5h 7s");
    assert.equal(formatDuration(75, short), "1m 15s");
  });

  test("shows zero seconds for no time", () => {
    assert.equal(formatDuration(-5, short), "0s");
  });
});
