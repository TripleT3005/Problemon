import { type PopupRequest, parsePopupRequest } from "./autoPopup.ts";
import { defaultBlinkSeconds } from "./blink.ts";
import { isRecord } from "./json.ts";
import { normalizeSettings, type Settings } from "./settings.ts";
import { parseStoredSeverityStyles, type SeverityStyle } from "./severity.ts";
import { type CustomSound, parseCustomSound } from "./sounds.ts";
import type { Problem, ZabbixErrorKind } from "./zabbix.ts";

// Types
export type StateErrorKind = ZabbixErrorKind | "notConfigured" | "permission";

export interface StateError {
  readonly kind: StateErrorKind;
  readonly detail: string;
}

/** The changed settings, or a function that derives them from the stored settings. */
export type SettingsChanges = Partial<Settings> | ((current: Settings) => Partial<Settings>);

export interface PollState {
  readonly updatedAt: number;
  readonly problems: readonly Problem[];
  readonly severityStyles: readonly SeverityStyle[];
  /** The blink period of Zabbix in seconds. */
  readonly blinkSeconds: number;
  readonly error: StateError | null;
}

// Constants
const settingsKey = "settings";
const stateKey = "state";
const stateVersion = 1;
const popupRequestKey = "popupRequest";
/** Apart from the settings, which are read often, while the file is only needed to play it. */
const customSoundKey = "customSound";

// State
let pendingSave: Promise<unknown> = Promise.resolve();

// Settings
export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(settingsKey);
  return normalizeSettings(stored[settingsKey]);
}

/** Saves one change after the other on top of the stored settings, so that quick changes in a row do not undo each other. */
export function saveSettings(changes: SettingsChanges): Promise<Settings> {
  const save = pendingSave.then(async () => {
    const current = await loadSettings();
    const settings = normalizeSettings({ ...current, ...(typeof changes === "function" ? changes(current) : changes) });
    await chrome.storage.local.set({ [settingsKey]: settings });
    return settings;
  });
  pendingSave = save.catch(() => undefined);
  return save;
}

export function onSettingsChanged(listener: (settings: Settings, previous: Settings) => void): void {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    const change = changes[settingsKey];
    if (areaName === "local" && change !== undefined) {
      listener(normalizeSettings(change.newValue), normalizeSettings(change.oldValue));
    }
  });
}

// Poll state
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

// Own sound
export async function loadCustomSound(): Promise<CustomSound | null> {
  const stored = await chrome.storage.local.get(customSoundKey);
  return parseCustomSound(stored[customSoundKey]);
}

export async function saveCustomSound(sound: CustomSound): Promise<void> {
  await chrome.storage.local.set({ [customSoundKey]: sound });
}

// Popup request
export async function savePopupRequest(request: PopupRequest): Promise<void> {
  await chrome.storage.session.set({ [popupRequestKey]: request });
}

/** Reads the request once, so that a popup the user opens later shows the usual list. */
export async function takePopupRequest(now: number): Promise<PopupRequest | null> {
  const stored = await chrome.storage.session.get(popupRequestKey);
  await chrome.storage.session.remove(popupRequestKey);
  return parsePopupRequest(stored[popupRequestKey], now);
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
    blinkSeconds: typeof value["blinkSeconds"] === "number" ? value["blinkSeconds"] : defaultBlinkSeconds,
    error,
  };
}
