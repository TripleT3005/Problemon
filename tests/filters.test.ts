import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  createTextFilter,
  type FilterSubject,
  hasTextFilters,
  normalizePatterns,
  patternLines,
  type TextFilters,
  tagMatcher,
  wildcardMatcher,
} from "../src/shared/filters.ts";

const noFilters: TextFilters = { includeHosts: [], excludeHosts: [], includeProblems: [], excludeProblems: [], includeTags: [], excludeTags: [] };

const webCpu: FilterSubject = {
  name: "High CPU load",
  hostNames: ["web-01"],
  tags: [
    { tag: "component", value: "cpu" },
    { tag: "scope", value: "performance" },
  ],
};

const dbDisk: FilterSubject = { name: "Disk space is low on /var", hostNames: ["db-01", "db-02"], tags: [{ tag: "scope", value: "capacity" }] };

describe("normalizePatterns", () => {
  test("trims the patterns and drops blanks and duplicates", () => {
    assert.deepEqual(normalizePatterns(["a", 1, " b ", "", "a"]), ["a", "b"]);
    assert.deepEqual(normalizePatterns("web-*"), []);
    assert.deepEqual(patternLines(" web-*\r\n\n*disk*\nweb-*  \n"), ["web-*", "*disk*"]);
  });

  test("ignores other values and overlong patterns", () => {
    assert.deepEqual(normalizePatterns(undefined), []);
    assert.deepEqual(normalizePatterns({ pattern: "a" }), []);
    assert.deepEqual(normalizePatterns(["x".repeat(201), "y"]), ["y"]);
    assert.equal(normalizePatterns(Array.from({ length: 150 }, (_, index) => `p${index}`)).length, 100);
  });
});

describe("wildcardMatcher", () => {
  test("matches the whole text with * for any text", () => {
    assert.equal(wildcardMatcher("web-*")("web-01"), true);
    assert.equal(wildcardMatcher("web-*")("old-web-01"), false);
    assert.equal(wildcardMatcher("*disk*")("Disk space is low"), true);
    assert.equal(wildcardMatcher("db-01")("db-012"), false);
    assert.equal(wildcardMatcher("*")(""), true);
    assert.equal(wildcardMatcher("a*c*e")("abcde"), true);
  });

  test("ignores upper and lower case, also beyond ASCII", () => {
    assert.equal(wildcardMatcher("WEB-01")("web-01"), true);
    assert.equal(wildcardMatcher("drucker-ä*")("Drucker-Ärger"), true);
  });

  test("takes other characters literally", () => {
    assert.equal(wildcardMatcher("Interface Gi0/1 (x)?")("Interface Gi0/1 (x)?"), true);
    assert.equal(wildcardMatcher("a.c")("abc"), false);
    assert.equal(wildcardMatcher("[ab]")("a"), false);
  });
});

describe("tagMatcher", () => {
  test("matches the name alone or name and value", () => {
    assert.equal(tagMatcher("scope")({ tag: "scope", value: "performance" }), true);
    assert.equal(tagMatcher("scope:perf*")({ tag: "scope", value: "performance" }), true);
    assert.equal(tagMatcher("scope : performance")({ tag: "scope", value: "performance" }), true);
    assert.equal(tagMatcher("scope:capacity")({ tag: "scope", value: "performance" }), false);
    assert.equal(tagMatcher("scope:")({ tag: "scope", value: "performance" }), false);
    assert.equal(tagMatcher("scope:")({ tag: "scope", value: "" }), true);
    assert.equal(tagMatcher("*:cpu")({ tag: "component", value: "cpu" }), true);
  });
});

describe("createTextFilter", () => {
  test("shows everything without patterns", () => {
    assert.equal(hasTextFilters(noFilters), false);
    assert.equal(createTextFilter(noFilters)(webCpu), true);
  });

  test("needs a match in every list with patterns to show", () => {
    const filters = { ...noFilters, includeHosts: ["web-*", "db-*"], includeTags: ["scope:performance"] };
    assert.equal(hasTextFilters(filters), true);
    assert.equal(createTextFilter(filters)(webCpu), true);
    assert.equal(createTextFilter(filters)(dbDisk), false);
  });

  test("hides a problem when one host, the name or one tag matches", () => {
    assert.equal(createTextFilter({ ...noFilters, excludeHosts: ["db-02"] })(dbDisk), false);
    assert.equal(createTextFilter({ ...noFilters, excludeProblems: ["*cpu*"] })(webCpu), false);
    assert.equal(createTextFilter({ ...noFilters, excludeTags: ["component"] })(webCpu), false);
    assert.equal(createTextFilter({ ...noFilters, excludeTags: ["component"] })(dbDisk), true);
  });

  test("lets hiding win over showing", () => {
    assert.equal(createTextFilter({ ...noFilters, includeHosts: ["web-*"], excludeProblems: ["High*"] })(webCpu), false);
  });
});
