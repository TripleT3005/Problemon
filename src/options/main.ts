import { element, externalLink } from "../shared/dom.ts";
import { t, translatePage } from "../shared/i18n.ts";
import { languages } from "../shared/languages.ts";
import { applyLanguage, automaticLanguage, loadTexts } from "../shared/localization.ts";
import {
  type AcknowledgementFilter,
  type BadgeCount,
  isConfigured,
  isValidServerUrl,
  normalizeServerUrl,
  originPattern,
  refreshChoices,
  type Settings,
  type ThemePreference,
} from "../shared/settings.ts";
import { defaultSeverityStyles, type SeverityStyle, severityLevels, severityStyle, toSeverityLevel } from "../shared/severity.ts";
import { loadSettings, loadState, onSettingsChanged, saveSettings } from "../shared/storage.ts";
import { durationText, errorText, severityName } from "../shared/texts.ts";
import { applyTheme } from "../shared/theme.ts";
import { getHostGroups, getSeverityStyles, getVersion, type HostGroup, majorVersion, ZabbixError } from "../shared/zabbix.ts";

// Types
type GroupChoice = "" | "include" | "exclude";
type StatusKind = "" | "busy" | "ok" | "error";

// Constants
const supportedMajorVersion = 8;

// Elements
const connectionForm = element<HTMLFormElement>("connection-form");
const serverUrlInput = element<HTMLInputElement>("server-url");
const apiTokenInput = element<HTMLInputElement>("api-token");
const toggleTokenButton = element<HTMLButtonElement>("toggle-token");
const connectButton = element<HTMLButtonElement>("connect");
const connectionStatus = element<HTMLOutputElement>("connection-status");
const severityChoices = element<HTMLElement>("severities");
const acknowledgementSelect = element<HTMLSelectElement>("acknowledgement");
const showSuppressedInput = element<HTMLInputElement>("show-suppressed");
const showSymptomsInput = element<HTMLInputElement>("show-symptoms");
const groupSearchInput = element<HTMLInputElement>("group-search");
const resetGroupsButton = element<HTMLButtonElement>("reset-groups");
const groupStatus = element<HTMLElement>("group-status");
const groupRows = element<HTMLTableSectionElement>("groups");
const refreshSelect = element<HTMLSelectElement>("refresh-seconds");
const badgeCountSelect = element<HTMLSelectElement>("badge-count");
const badgeSeveritySelect = element<HTMLSelectElement>("badge-severity");
const notificationsInput = element<HTMLInputElement>("notifications");
const notificationSeveritySelect = element<HTMLSelectElement>("notification-severity");
const themeSelect = element<HTMLSelectElement>("theme");
const languageSelect = element<HTMLSelectElement>("language");
const versionText = element<HTMLElement>("version");
const projectLink = element<HTMLElement>("project-link");

// State
let settings: Settings;
let severityStyles: readonly SeverityStyle[] = defaultSeverityStyles;
let hostGroups: readonly HostGroup[] | null = null;
let groupError = "";
let appliedLanguage: string | null = null;

// Start
async function start(): Promise<void> {
  settings = await loadSettings();
  severityStyles = (await loadState())?.severityStyles ?? defaultSeverityStyles;
  serverUrlInput.value = settings.serverUrl;
  apiTokenInput.value = settings.apiToken;
  await applyAppearance();
  bindEvents();
  onSettingsChanged((next) => {
    settings = next;
    void applyAppearance();
  });
  if (isConfigured(settings) && (await chrome.permissions.contains({ origins: [originPattern(settings.serverUrl)] }))) {
    void loadServerData();
  } else {
    renderGroups();
  }
}

/** Translates the page and shows the stored values; runs again whenever the settings change. */
async function applyAppearance(): Promise<void> {
  applyTheme(settings.theme);
  if (appliedLanguage !== settings.language) {
    if (appliedLanguage !== null) {
      // The status was written in the previous language and only reports on the last click.
      clearStatus();
    }
    applyLanguage(await loadTexts(settings.language));
    appliedLanguage = settings.language;
    translatePage();
    const manifest = chrome.runtime.getManifest();
    versionText.textContent = t("options.version", { version: manifest.version });
    projectLink.replaceChildren(externalLink(manifest.homepage_url ?? "", t("options.project")));
  }
  renderControls();
}

function renderControls(): void {
  renderSeverityChoices();
  fillSelect(
    refreshSelect,
    refreshChoices.map((seconds) => [String(seconds), durationText(seconds)]),
  );
  fillSelect(badgeSeveritySelect, [
    ["0", t("options.badgeSeverity.all")],
    ...severityLevels.filter((level) => level > 0).map((level) => [String(level), severityName(severityStyles, level)] as [string, string]),
  ]);
  fillSelect(
    notificationSeveritySelect,
    [...severityLevels].map((level) => [String(level), severityName(severityStyles, level)]),
  );
  fillSelect(languageSelect, [
    ["", t("options.language.automatic", { language: languageName(automaticLanguage()) })],
    ...languages.map((language) => [language.code, language.name] as [string, string]),
  ]);
  acknowledgementSelect.value = settings.acknowledgement;
  showSuppressedInput.checked = settings.showSuppressed;
  showSymptomsInput.checked = settings.showSymptoms;
  refreshSelect.value = String(settings.refreshSeconds);
  badgeCountSelect.value = settings.badgeCount;
  badgeSeveritySelect.value = String(settings.badgeSeverity);
  notificationsInput.checked = settings.notifications;
  notificationSeveritySelect.value = String(settings.notificationSeverity);
  notificationSeveritySelect.disabled = !settings.notifications;
  themeSelect.value = settings.theme;
  languageSelect.value = settings.language;
  renderGroups();
}

function renderSeverityChoices(): void {
  const choices = [...severityLevels].map((level) => {
    const label = document.createElement("label");
    label.className = "severity-choice";
    const style = severityStyle(severityStyles, level);
    label.style.setProperty("--severity-color", style.color);
    label.style.setProperty("--severity-text", style.textColor);
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = settings.severities.includes(level);
    input.addEventListener("change", () => {
      const severities = severityLevels.filter((item) => (item === level ? input.checked : settings.severities.includes(item)));
      void saveSettings({ severities });
    });
    const name = document.createElement("span");
    name.textContent = severityName(severityStyles, level);
    label.append(input, name);
    return label;
  });
  severityChoices.replaceChildren(...choices);
}

function fillSelect(select: HTMLSelectElement, options: readonly (readonly [string, string])[]): void {
  select.replaceChildren(
    ...options.map(([value, text]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = text;
      return option;
    }),
  );
}

function languageName(code: string): string {
  return languages.find((language) => language.code === code)?.name ?? code;
}

// Events
function bindEvents(): void {
  connectionForm.addEventListener("submit", (event) => {
    event.preventDefault();
    connect();
  });
  toggleTokenButton.addEventListener("click", () => {
    const show = apiTokenInput.type === "password";
    apiTokenInput.type = show ? "text" : "password";
    toggleTokenButton.dataset["text"] = show ? "options.apiToken.hide" : "options.apiToken.show";
    toggleTokenButton.textContent = t(toggleTokenButton.dataset["text"]);
  });
  acknowledgementSelect.addEventListener("change", () => void saveSettings({ acknowledgement: acknowledgementSelect.value as AcknowledgementFilter }));
  showSuppressedInput.addEventListener("change", () => void saveSettings({ showSuppressed: showSuppressedInput.checked }));
  showSymptomsInput.addEventListener("change", () => void saveSettings({ showSymptoms: showSymptomsInput.checked }));
  refreshSelect.addEventListener("change", () => void saveSettings({ refreshSeconds: Number(refreshSelect.value) }));
  badgeCountSelect.addEventListener("change", () => void saveSettings({ badgeCount: badgeCountSelect.value as BadgeCount }));
  badgeSeveritySelect.addEventListener("change", () => void saveSettings({ badgeSeverity: toSeverityLevel(badgeSeveritySelect.value, 0) }));
  notificationsInput.addEventListener("change", () => void saveSettings({ notifications: notificationsInput.checked }));
  notificationSeveritySelect.addEventListener(
    "change",
    () => void saveSettings({ notificationSeverity: toSeverityLevel(notificationSeveritySelect.value, 3) }),
  );
  themeSelect.addEventListener("change", () => void saveSettings({ theme: themeSelect.value as ThemePreference }));
  languageSelect.addEventListener("change", () => void saveSettings({ language: languageSelect.value }));
  groupSearchInput.addEventListener("input", renderGroups);
  resetGroupsButton.addEventListener("click", () => void saveSettings({ includeGroupIds: [], excludeGroupIds: [] }));
}

// Connection
function connect(): void {
  const serverUrl = normalizeServerUrl(serverUrlInput.value);
  const apiToken = apiTokenInput.value.trim();
  if (!isValidServerUrl(serverUrl)) {
    showStatus("error", t("options.serverUrl.invalid"));
    serverUrlInput.focus();
    return;
  }
  if (apiToken === "") {
    showStatus("error", t("options.apiToken.missing"));
    apiTokenInput.focus();
    return;
  }
  // The browser only asks for a permission during a click, so the request has to start before anything is awaited.
  const permission = chrome.permissions.request({ origins: [originPattern(serverUrl)] });
  void finishConnect(serverUrl, apiToken, permission);
}

async function finishConnect(serverUrl: string, apiToken: string, permission: Promise<boolean>): Promise<void> {
  connectButton.disabled = true;
  showStatus("busy", t("options.connect.testing"));
  try {
    if (!(await permission)) {
      showStatus("error", t("options.connect.permissionDenied"));
      return;
    }
    serverUrlInput.value = serverUrl;
    settings = await saveSettings({ serverUrl, apiToken });
    const version = await getVersion(serverUrl);
    await loadServerData();
    if (groupError !== "") {
      showStatus("error", groupError);
      return;
    }
    const versionHint = majorVersion(version) === supportedMajorVersion ? "" : ` ${t("options.connect.otherVersion", { version })}`;
    showStatus("ok", `${t("options.connect.success", { version })}${versionHint}`);
  } catch (error) {
    showStatus("error", zabbixErrorText(error));
  } finally {
    connectButton.disabled = false;
  }
}

async function loadServerData(): Promise<void> {
  const connection = { serverUrl: settings.serverUrl, apiToken: settings.apiToken };
  try {
    const [groups, styles] = await Promise.all([getHostGroups(connection), getSeverityStyles(connection)]);
    hostGroups = groups;
    severityStyles = styles;
    groupError = "";
  } catch (error) {
    hostGroups = null;
    groupError = zabbixErrorText(error);
  }
  renderControls();
}

function zabbixErrorText(error: unknown): string {
  return error instanceof ZabbixError ? errorText({ kind: error.kind, detail: error.detail }) : String(error);
}

function showStatus(kind: StatusKind, text: string): void {
  connectionStatus.dataset["kind"] = kind;
  connectionStatus.textContent = text;
}

function clearStatus(): void {
  delete connectionStatus.dataset["kind"];
  connectionStatus.textContent = "";
}

// Host groups
function renderGroups(): void {
  const included = new Set(settings.includeGroupIds);
  const excluded = new Set(settings.excludeGroupIds);
  groupStatus.textContent = groupSummary(included.size, excluded.size);
  resetGroupsButton.disabled = included.size === 0 && excluded.size === 0;
  if (hostGroups === null) {
    groupRows.replaceChildren();
    return;
  }
  const search = groupSearchInput.value.trim().toLocaleLowerCase();
  const rows = hostGroups
    .filter((group) => search === "" || group.name.toLocaleLowerCase().includes(search))
    .map((group) => groupRow(group, included.has(group.groupid) ? "include" : excluded.has(group.groupid) ? "exclude" : ""));
  groupRows.replaceChildren(...rows);
}

function groupSummary(includedCount: number, excludedCount: number): string {
  if (hostGroups === null) {
    return groupError !== "" ? groupError : t("options.hostGroups.connectFirst");
  }
  if (includedCount === 0 && excludedCount === 0) {
    return t("options.hostGroups.all");
  }
  return t("options.hostGroups.selected", { included: includedCount, excluded: excludedCount });
}

function groupRow(group: HostGroup, choice: GroupChoice): HTMLTableRowElement {
  const row = document.createElement("tr");
  row.dataset["choice"] = choice;
  const name = document.createElement("td");
  name.textContent = group.name;
  const choiceCell = document.createElement("td");
  const select = document.createElement("select");
  select.setAttribute("aria-label", group.name);
  fillSelect(select, [
    ["", t("options.hostGroups.neutral")],
    ["include", t("options.hostGroups.include")],
    ["exclude", t("options.hostGroups.exclude")],
  ]);
  select.value = choice;
  select.addEventListener("change", () => void saveGroupChoice(group.groupid, select.value as GroupChoice));
  choiceCell.append(select);
  row.append(name, choiceCell);
  return row;
}

async function saveGroupChoice(groupid: string, choice: GroupChoice): Promise<void> {
  const includeGroupIds = settings.includeGroupIds.filter((id) => id !== groupid);
  const excludeGroupIds = settings.excludeGroupIds.filter((id) => id !== groupid);
  if (choice === "include") {
    includeGroupIds.push(groupid);
  } else if (choice === "exclude") {
    excludeGroupIds.push(groupid);
  }
  await saveSettings({ includeGroupIds, excludeGroupIds });
}

void start();
