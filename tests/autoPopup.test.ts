import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { canOpenPopupAutomatically, parsePopupRequest } from "../src/shared/autoPopup.ts";

const chrome = (version: number) => `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version}.0.0.0 Safari/537.36`;
const firefox = (version: number) => `Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:${version}.0) Gecko/20100101 Firefox/${version}.0`;

describe("canOpenPopupAutomatically", () => {
  test("needs Chrome or Edge 127 or Firefox 149", () => {
    assert.equal(canOpenPopupAutomatically(chrome(126)), false);
    assert.equal(canOpenPopupAutomatically(chrome(127)), true);
    assert.equal(canOpenPopupAutomatically(`${chrome(127)} Edg/127.0.0.0`), true);
    assert.equal(canOpenPopupAutomatically(firefox(148)), false);
    assert.equal(canOpenPopupAutomatically(firefox(149)), true);
    assert.equal(canOpenPopupAutomatically("Mozilla/5.0"), false);
  });
});

describe("parsePopupRequest", () => {
  const now = 1_000_000;

  test("reads a recent request", () => {
    assert.deepEqual(parsePopupRequest({ mode: "new", eventids: ["12", 13, "14"], createdAt: now - 5_000 }, now), {
      mode: "new",
      eventids: ["12", "14"],
      createdAt: now - 5_000,
    });
  });

  test("ignores old, future and broken requests", () => {
    assert.equal(parsePopupRequest({ mode: "all", eventids: [], createdAt: now - 61_000 }, now), null);
    assert.equal(parsePopupRequest({ mode: "all", eventids: [], createdAt: now + 1_000 }, now), null);
    assert.equal(parsePopupRequest({ mode: "off", eventids: [], createdAt: now }, now), null);
    assert.equal(parsePopupRequest(undefined, now), null);
  });
});
