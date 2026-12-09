import { isRecord } from "./json.ts";
import { normalizeSettings, type Settings } from "./settings.ts";
import { parseStoredSeverityStyles, type SeverityStyle } from "./severity.ts";
import type { Problem, ZabbixErrorKind } from "./zabbix.ts";

// Types
export type StateErrorKind = ZabbixErrorKind | "notConfigured" | "permission";

export interface StateError {
  readonly kind: StateErrorKind;
  readonly detail: string;
}

export interface PollState {
  readonly updatedAt: number;
  readonly problems: readonly Problem[];
  readonly severityStyles: readonly SeverityStyle[];
  readonly error: StateError | null;
}

// Constants
const settingsKey = "settings";
const stateKey = "state";
const stateVersion = 1;

// Settings
export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(settingsKey);
  return normalizeSettings(stored[settingsKey]);
}

export async function saveSettings(changes: Partial<Settings>): Promise<Settings> {
  const settings = normalizeSettings({ ...(await loadSettings()), ...changes });
  await chrome.storage.local.set({ [settingsKey]: settings });
  return settings;
}

export function onSettingsChanged(listener: (settings: Settings) => void): void {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    const change = changes[settingsKey];
    if (areaName === "local" && change !== undefined) {
      listener(normalizeSettings(change.newValue));
    }
  });
}

// State
// The state lives in the session storage: it is only a cache of the last check and the next check rebuilds it.
export async function loadState(): Promise<PollState | null> {
  const stored = await chrome.storage.session.get(stateKey);
  return parseState(stored[stateKey]);
}

export async function saveState(state: PollState): Promise<void> {
  await chrome.storage.session.set({ [stateKey]: { ...state, version: stateVersion } });
}

export function onStateChanged(listener: (state: PollState | null) => void): void {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    const change = changes[stateKey];
    if (areaName === "session" && change !== undefined) {
      listener(parseState(change.newValue));
    }
  });
}

function parseState(value: unknown): PollState | null {
  if (!isRecord(value) || value["version"] !== stateVersion || !Array.isArray(value["problems"])) {
    return null;
  }
  const error = isRecord(value["error"]) ? (value["error"] as unknown as StateError) : null;
  return {
    updatedAt: typeof value["updatedAt"] === "number" ? value["updatedAt"] : 0,
    // Written only by the background script of this extension in the same version.
    problems: value["problems"] as Problem[],
    severityStyles: parseStoredSeverityStyles(value["severityStyles"]),
    error,
  };
}
