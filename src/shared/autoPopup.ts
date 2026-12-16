import { isRecord, stringArray } from "./json.ts";

// Types
export type AutoPopup = "off" | "new" | "all";

/** Left by the background script for the popup it opens, so that the popup knows which problems are new. */
export interface PopupRequest {
  readonly mode: Exclude<AutoPopup, "off">;
  readonly eventids: readonly string[];
  readonly createdAt: number;
}

// Constants
export const autoPopupChoices: readonly AutoPopup[] = ["off", "new", "all"];

/** A popup that the user opens later than this is a popup of its own, not the one the new problems opened. */
const requestLifetimeMs = 60_000;

/** Before these versions action.openPopup() only works after a click of the user. */
const firstChromeVersion = 127;
const firstFirefoxVersion = 149;

// Support
export function canOpenPopupAutomatically(userAgent: string): boolean {
  const firefox = /Firefox\/(\d+)/.exec(userAgent);
  if (firefox !== null) {
    return Number(firefox[1]) >= firstFirefoxVersion;
  }
  // Edge names the same Chromium version.
  const chrome = /Chrome\/(\d+)/.exec(userAgent);
  return chrome !== null && Number(chrome[1]) >= firstChromeVersion;
}

// Requests
export function parsePopupRequest(value: unknown, now: number): PopupRequest | null {
  if (!isRecord(value) || (value["mode"] !== "new" && value["mode"] !== "all") || typeof value["createdAt"] !== "number") {
    return null;
  }
  const age = now - value["createdAt"];
  if (age < 0 || age > requestLifetimeMs) {
    return null;
  }
  return { mode: value["mode"], eventids: stringArray(value["eventids"]), createdAt: value["createdAt"] };
}
