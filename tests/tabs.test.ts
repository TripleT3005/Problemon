import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { tabTarget } from "../src/options/tabs.ts";

describe("tabTarget", () => {
  test("moves with the arrow keys and around the ends", () => {
    assert.equal(tabTarget("ArrowRight", 0, 4), 1);
    assert.equal(tabTarget("ArrowRight", 3, 4), 0);
    assert.equal(tabTarget("ArrowLeft", 2, 4), 1);
    assert.equal(tabTarget("ArrowLeft", 0, 4), 3);
  });

  test("jumps to the first and the last tab", () => {
    assert.equal(tabTarget("Home", 2, 4), 0);
    assert.equal(tabTarget("End", 1, 4), 3);
  });

  test("leaves all other keys alone", () => {
    assert.equal(tabTarget("Tab", 1, 4), null);
    assert.equal(tabTarget("Enter", 1, 4), null);
  });
});
