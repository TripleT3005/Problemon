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
  const order = (...args: Parameters<typeof sortProblems>) => sortProblems(...args).map((item) => item.eventid);

  test("sorts by time in both directions", () => {
    assert.deepEqual(order(problems, "newest"), ["3", "1", "2", "4"]);
    assert.deepEqual(order(problems, "oldest"), ["4", "2", "1", "3"]);
  });

  test("shows the newer event first when both started in the same second", () => {
    assert.deepEqual(order([problem("9", 2, 100), problem("10", 2, 100)], "newest"), ["10", "9"]);
  });

  test("sorts by severity, then newest first", () => {
    assert.deepEqual(order(problems, "severity"), ["2", "4", "3", "1"]);
  });

  test("sorts by host with numbers in their order, then newest first", () => {
    const on = (name: string, item: Problem): Problem => ({ ...item, hosts: [{ hostid: name, name }] });
    const hosts = [on("web-10", problem("1", 2, 300)), on("web-2", problem("2", 2, 100)), on("web-2", problem("3", 2, 200))];
    assert.deepEqual(order(hosts, "host"), ["3", "2", "1"]);
  });
});

describe("summarize", () => {
  test("counts per severity and unacknowledged problems", () => {
    const summary = summarize(problems);
    assert.equal(summary.total, 4);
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
  const fresh = (...args: Parameters<typeof newProblems>) => newProblems(...args).map((item) => item.eventid);

  test("reports nothing on the first check", () => {
    assert.deepEqual(fresh(problems, null, 500), []);
  });

  test("reports the problems that were not known", () => {
    assert.deepEqual(fresh(problems, ["1", "3"], 500), ["2", "4"]);
    assert.deepEqual(fresh(problems, [], 500), ["1", "2", "3", "4"]);
  });

  test("does not report an older problem that moves up into a full list", () => {
    const shown = [problem("12", 2, 40), problem("10", 2, 30), problem("9", 2, 20)];
    assert.deepEqual(fresh(shown, ["11", "10"], 2), ["12"]);
    assert.deepEqual(fresh(shown, ["11", "10"], 3), ["12", "9"], "a list with room left out nothing");
  });
});

describe("matchesSearch", () => {
  test("finds every word in name, operational data or host", () => {
    assert.equal(matchesSearch(problem("1", 2, 0), "web problem", true), true);
    assert.equal(matchesSearch(problem("1", 2, 0), "WEB-01", true), true);
    assert.equal(matchesSearch(problem("1", 2, 0), "db", true), false);
    assert.equal(matchesSearch(problem("1", 2, 0), "  ", true), true);
  });

  test("leaves out operational data that is not shown", () => {
    const item = { ...problem("1", 2, 0), opdata: "Used: 97 %" };
    assert.equal(matchesSearch(item, "used", true), true);
    assert.equal(matchesSearch(item, "used", false), false);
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
