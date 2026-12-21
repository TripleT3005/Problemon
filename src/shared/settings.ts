import { type AutoPopup, autoPopupChoices } from "./autoPopup.ts";
import { normalizePatterns, type TextFilters, textFilterKeys } from "./filters.ts";
import { isRecord, stringArray } from "./json.ts";
import { isSeverityLevel, type SeverityLevel, severityLevels, toSeverityLevel } from "./severity.ts";
import { type SoundChoice, soundChoices } from "./sounds.ts";

// Types
export type ThemePreference = "auto" | "light" | "dark";
export type AcknowledgementFilter = "all" | "unacknowledged" | "acknowledged";
export type BadgeCount = "all" | "unacknowledged";
export type SeverityTiles = "large" | "slim" | "off";
export type ProblemOrder = "newest" | "oldest" | "severity" | "host";
export type OperationalData = "name" | "column" | "off";

export interface Settings extends TextFilters {
  readonly serverUrl: string;
  readonly apiToken: string;
  readonly refreshSeconds: number;
  readonly severities: readonly SeverityLevel[];
  readonly acknowledgement: AcknowledgementFilter;
  readonly showSuppressed: boolean;
  readonly showSymptoms: boolean;
  readonly includeGroupIds: readonly string[];
  readonly excludeGroupIds: readonly string[];
  readonly badgeCount: BadgeCount;
  /** Only problems from this severity count on the icon; 0 counts all. */
  readonly badgeSeverity: SeverityLevel;
  readonly notifications: boolean;
  /** Only new problems from this severity show a notification; the popup and the sound have their own threshold. */
  readonly notificationSeverity: SeverityLevel;
  readonly autoPopup: AutoPopup;
  readonly autoPopupSeverity: SeverityLevel;
  readonly sound: SoundChoice;
  readonly soundSeverity: SeverityLevel;
  readonly problemOrder: ProblemOrder;
  /** Where the popup shows the operational data: behind the problem name, in a column of its own or not at all, as in Zabbix. */
  readonly operationalData: OperationalData;
  /** How the popup shows the number of problems per severity, which also filter the list on a click. */
  readonly severityTiles: SeverityTiles;
  /** New problems blink in the popup for the blink period of Zabbix. */
  readonly blinkNewProblems: boolean;
  readonly theme: ThemePreference;
  /** Language code chosen in the settings, empty to follow the browser. */
  readonly language: string;
}

// Constants
export const refreshChoices: readonly number[] = [30, 60, 120, 300, 600, 900];
export const themeChoices: readonly ThemePreference[] = ["auto", "light", "dark"];
export const acknowledgementChoices: readonly AcknowledgementFilter[] = ["unacknowledged", "acknowledged", "all"];
export const badgeCountChoices: readonly BadgeCount[] = ["all", "unacknowledged"];
export const severityTilesChoices: readonly SeverityTiles[] = ["large", "slim", "off"];
export const problemOrderChoices: readonly ProblemOrder[] = ["newest", "oldest", "severity", "host"];
export const operationalDataChoices: readonly OperationalData[] = ["name", "column", "off"];

const defaultAlertSeverity: SeverityLevel = 2;

export const defaultSettings: Settings = {
  serverUrl: "",
  apiToken: "",
  refreshSeconds: 60,
  severities: severityLevels,
  acknowledgement: "unacknowledged",
  showSuppressed: false,
  showSymptoms: false,
  includeGroupIds: [],
  excludeGroupIds: [],
  includeHosts: [],
  excludeHosts: [],
  includeProblems: [],
  excludeProblems: [],
  includeTags: [],
  excludeTags: [],
  badgeCount: "all",
  badgeSeverity: 0,
  notifications: false,
  notificationSeverity: defaultAlertSeverity,
  autoPopup: "off",
  autoPopupSeverity: defaultAlertSeverity,
  sound: "off",
  soundSeverity: defaultAlertSeverity,
  problemOrder: "newest",
  operationalData: "name",
  severityTiles: "large",
  blinkNewProblems: true,
  theme: "auto",
  language: "",
};

// Normalizing
export function normalizeSettings(value: unknown): Settings {
  const stored = isRecord(value) ? value : {};
  const severities = Array.isArray(stored["severities"]) ? [...new Set(stored["severities"].filter(isSeverityLevel))].sort() : defaultSettings.severities;
  // Version 0.3 had one threshold for all three, version 0.2 only that of the notifications.
  const sharedSeverity = toSeverityLevel(stored["newProblemSeverity"] ?? stored["notificationSeverity"], defaultAlertSeverity);
  return {
    serverUrl: typeof stored["serverUrl"] === "string" ? normalizeServerUrl(stored["serverUrl"]) : defaultSettings.serverUrl,
    apiToken: typeof stored["apiToken"] === "string" ? stored["apiToken"].trim() : defaultSettings.apiToken,
    refreshSeconds: choice(stored["refreshSeconds"], refreshChoices, defaultSettings.refreshSeconds),
    severities,
    acknowledgement: choice(stored["acknowledgement"], acknowledgementChoices, defaultSettings.acknowledgement),
    showSuppressed: flag(stored["showSuppressed"], defaultSettings.showSuppressed),
    showSymptoms: flag(stored["showSymptoms"], defaultSettings.showSymptoms),
    includeGroupIds: ids(stored["includeGroupIds"]),
    excludeGroupIds: ids(stored["excludeGroupIds"]),
    includeHosts: normalizePatterns(stored["includeHosts"]),
    excludeHosts: normalizePatterns(stored["excludeHosts"]),
    includeProblems: normalizePatterns(stored["includeProblems"]),
    excludeProblems: normalizePatterns(stored["excludeProblems"]),
    includeTags: normalizePatterns(stored["includeTags"]),
    excludeTags: normalizePatterns(stored["excludeTags"]),
    badgeCount: choice(stored["badgeCount"], badgeCountChoices, defaultSettings.badgeCount),
    badgeSeverity: toSeverityLevel(stored["badgeSeverity"], defaultSettings.badgeSeverity),
    notifications: flag(stored["notifications"], defaultSettings.notifications),
    notificationSeverity: toSeverityLevel(stored["notificationSeverity"], sharedSeverity),
    autoPopup: choice(stored["autoPopup"], autoPopupChoices, defaultSettings.autoPopup),
    autoPopupSeverity: toSeverityLevel(stored["autoPopupSeverity"], sharedSeverity),
    sound: choice(stored["sound"], soundChoices, defaultSettings.sound),
    soundSeverity: toSeverityLevel(stored["soundSeverity"], sharedSeverity),
    problemOrder: choice(stored["problemOrder"], problemOrderChoices, defaultSettings.problemOrder),
    operationalData: choice(stored["operationalData"], operationalDataChoices, defaultSettings.operationalData),
    severityTiles: choice(stored["severityTiles"], severityTilesChoices, defaultSettings.severityTiles),
    blinkNewProblems: flag(stored["blinkNewProblems"], defaultSettings.blinkNewProblems),
    theme: choice(stored["theme"], themeChoices, defaultSettings.theme),
    language: typeof stored["language"] === "string" ? stored["language"].trim() : defaultSettings.language,
  };
}

function choice<T>(value: unknown, choices: readonly T[], fallback: T): T {
  return choices.find((item) => item === value) ?? fallback;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function ids(value: unknown): string[] {
  return [...new Set(stringArray(value).filter((id) => /^\d+$/.test(id)))];
}

// Permissions
/** Requested when notifications are switched on, so that a policy blocking it does not block the whole extension. */
export const notificationPermission: chrome.permissions.Permissions = { permissions: ["notifications"] };

// Server address
/** Trims the address and removes a trailing slash or a page such as /zabbix.php that was pasted with it. */
export function normalizeServerUrl(raw: string): string {
  let url = raw.trim();
  url = url.replace(/[?#].*$/, "");
  url = url.replace(/\/[a-z_]+\.php$/i, "");
  return url.replace(/\/+$/, "");
}

export function isValidServerUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.hostname !== "" && parsed.username === "" && parsed.password === "";
  } catch {
    return false;
  }
}

/** Whether the token would travel through the network in plain text; a loopback address never leaves the computer. */
export function sendsTokenInPlainText(url: string): boolean {
  if (!isValidServerUrl(url)) {
    return false;
  }
  const { protocol, hostname } = new URL(url);
  return protocol === "http:" && hostname !== "localhost" && hostname !== "[::1]" && !/^127\./.test(hostname);
}

/** Match pattern for the host permission; patterns cannot name a port, so it covers every port of the host. */
export function originPattern(url: string): string {
  const parsed = new URL(url);
  return `${parsed.protocol}//${parsed.hostname}/*`;
}

export function isConfigured(settings: Settings): boolean {
  return isValidServerUrl(settings.serverUrl) && settings.apiToken !== "";
}

/** Settings that only change how the last result is shown need no new request to Zabbix. */
export function needsNewCheck(previous: Settings, next: Settings): boolean {
  return problemFilterKey(previous) !== problemFilterKey(next) || previous.refreshSeconds !== next.refreshSeconds;
}

/** Changes to these settings change which problems are shown, so they start a new baseline for notifications. */
export function problemFilterKey(settings: Settings): string {
  return JSON.stringify([
    settings.serverUrl,
    settings.apiToken,
    settings.severities,
    settings.acknowledgement,
    settings.showSuppressed,
    settings.showSymptoms,
    settings.includeGroupIds,
    settings.excludeGroupIds,
    ...textFilterKeys.map((key) => settings[key]),
  ]);
}

/** The filter key names the API token, so only this digest of it is kept beside the known problems. */
export async function problemFilterDigest(settings: Settings): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(problemFilterKey(settings)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
