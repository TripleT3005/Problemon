import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { acknowledgeMessage, isAcknowledgeMessage, isRefreshMessage, parseAcknowledgeResult } from "../src/shared/messages.ts";

describe("isAcknowledgeMessage", () => {
  test("accepts an event id with a message of up to 2048 characters", () => {
    assert.equal(isAcknowledgeMessage(acknowledgeMessage("12", "")), true);
    assert.equal(isAcknowledgeMessage(acknowledgeMessage("12", "x".repeat(2048))), true);
    assert.equal(isRefreshMessage(acknowledgeMessage("12", "")), false);
  });

  test("refuses other event ids and messages", () => {
    assert.equal(isAcknowledgeMessage(acknowledgeMessage("12 OR 1", "")), false);
    assert.equal(isAcknowledgeMessage(acknowledgeMessage("", "")), false);
    assert.equal(isAcknowledgeMessage(acknowledgeMessage("12", "x".repeat(2049))), false);
    assert.equal(isAcknowledgeMessage({ type: "acknowledge", eventid: 12, message: "" }), false);
    assert.equal(isAcknowledgeMessage({ type: "refresh" }), false);
  });
});

describe("parseAcknowledgeResult", () => {
  test("reads success and errors", () => {
    assert.deepEqual(parseAcknowledgeResult({ ok: true }), { ok: true });
    assert.deepEqual(parseAcknowledgeResult({ ok: false, error: { kind: "api", detail: "No permissions" } }), {
      ok: false,
      error: { kind: "api", detail: "No permissions" },
    });
  });

  test("treats a missing or unknown answer as a network error", () => {
    assert.deepEqual(parseAcknowledgeResult(undefined), { ok: false, error: { kind: "network", detail: "" } });
    assert.deepEqual(parseAcknowledgeResult({ ok: false, error: { kind: "strange", detail: 5 } }), {
      ok: false,
      error: { kind: "network", detail: "5" },
    });
  });
});
