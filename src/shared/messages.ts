import { isRecord, stringField } from "./json.ts";
import type { StateError, StateErrorKind } from "./storage.ts";

// Types
export interface AcknowledgeMessage {
  readonly type: "acknowledge";
  readonly eventid: string;
  readonly message: string;
}

export type AcknowledgeResult = { readonly ok: true } | { readonly ok: false; readonly error: StateError };

// Constants
/** Zabbix refuses longer messages. */
export const maxAcknowledgeMessageLength = 2048;

const stateErrorKinds: readonly StateErrorKind[] = ["notConfigured", "permission", "network", "timeout", "redirect", "http", "response", "api"];

// Refresh
export const refreshMessage = { type: "refresh" } as const;

export function isRefreshMessage(value: unknown): boolean {
  return isRecord(value) && value["type"] === refreshMessage.type;
}

// Acknowledge
export function acknowledgeMessage(eventid: string, message: string): AcknowledgeMessage {
  return { type: "acknowledge", eventid, message };
}

export function isAcknowledgeMessage(value: unknown): value is AcknowledgeMessage {
  return (
    isRecord(value) &&
    value["type"] === "acknowledge" &&
    typeof value["eventid"] === "string" &&
    /^\d+$/.test(value["eventid"]) &&
    typeof value["message"] === "string" &&
    value["message"].length <= maxAcknowledgeMessageLength
  );
}

/** Reads the answer of the background script; a missing or unknown answer counts as a network error. */
export function parseAcknowledgeResult(value: unknown): AcknowledgeResult {
  if (isRecord(value) && value["ok"] === true) {
    return { ok: true };
  }
  const error = isRecord(value) && isRecord(value["error"]) ? value["error"] : {};
  const kind = stateErrorKinds.find((item) => item === error["kind"]) ?? "network";
  return { ok: false, error: { kind, detail: stringField(error, "detail") } };
}
