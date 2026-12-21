import { type AutoPopup, canOpenPopupAutomatically } from "../shared/autoPopup.ts";
import { defaultBlinkSeconds } from "../shared/blink.ts";
import { element, externalLink } from "../shared/dom.ts";
import { errorDetail } from "../shared/errors.ts";
import { patternLines, type TextFilters, textFilterKeys } from "../shared/filters.ts";
import { t, translatePage } from "../shared/i18n.ts";
import { languages } from "../shared/languages.ts";
import { applyLanguage, automaticLanguage, loadTexts } from "../shared/localization.ts";
import { parseSoundResult, type SoundResult, testSoundMessage } from "../shared/messages.ts";
import {
  type AcknowledgementFilter,
  type BadgeCount,
  isConfigured,
  isValidServerUrl,
  normalizeServerUrl,
  notificationPermission,
  type OperationalData,
  originPattern,
  type ProblemOrder,
  refreshChoices,
  type Settings,
  type SeverityTiles,
  sendsTokenInPlainText,
  type ThemePreference,
} from "../shared/settings.ts";
import { defaultSeverityStyles, type SeverityLevel, type SeverityStyle, severityLevels, severityStyle, toSeverityLevel } from "../shared/severity.ts";
import { customSoundProblem, type SoundChoice } from "../shared/sounds.ts";
import { loadCustomSound, loadSettings, loadState, onSettingsChanged, saveCustomSound, saveSettings } from "../shared/storage.ts";
import { durationText, errorText, severityName } from "../shared/texts.ts";
import { applyTheme } from "../shared/theme.ts";
import { type DisplaySettings, getDisplaySettings, getHostGroups, getVersion, type HostGroup, majorVersion, ZabbixError } from "../shared/zabbix.ts";
import { bindTabs } from "./tabs.ts";

// Types
type GroupChoice = "" | "include" | "exclude";
type StatusKind = "" | "busy" | "ok" | "error";

interface ServerData {
  readonly version: string;
  readonly groups: readonly HostGroup[];
  readonly display: DisplaySettings;
}

// Constants
const supportedMajorVersion = 8;
const testNotificationId = "test";
const autoPopupSupported = canOpenPopupAutomatically(navigator.userAgent);
/** Long enough not to start a check for every letter. */
const textFilterSaveDelayMs = 800;

// Elements
const connectionCard = element<HTMLElement>("connection");
const connectionSummary = element<HTMLElement>("connection-summary");
const connectionAddress = element<HTMLElement>("connection-address");
const unencryptedTag = element<HTMLElement>("connection-unencrypted");
const connectionForm = element<HTMLFormElement>("connection-form");
const serverUrlInput = element<HTMLInputElement>("server-url");
const apiTokenInput = element<HTMLInputElement>("api-token");
const plainTextWarning = element<HTMLParagraphElement>("plain-text-warning");
const toggleTokenButton = element<HTMLButtonElement>("toggle-token");
const connectButton = element<HTMLButtonElement>("connect");
const cancelConnectionButton = element<HTMLButtonElement>("cancel-connection");
const changeConnectionButton = element<HTMLButtonElement>("change-connection");
const connectionStatus = element<HTMLOutputElement>("connection-status");
const tabList = element<HTMLElement>("tabs");
const severityChoices = element<HTMLElement>("severities");
const acknowledgementSelect = element<HTMLSelectElement>("acknowledgement");
const showSuppressedInput = element<HTMLInputElement>("show-suppressed");
const showSymptomsInput = element<HTMLInputElement>("show-symptoms");
const groupSearchInput = element<HTMLInputElement>("group-search");
const resetGroupsButton = element<HTMLButtonElement>("reset-groups");
const groupStatus = element<HTMLElement>("group-status");
const groupRows = element<HTMLTableSectionElement>("groups");
const textFilterInputs: Readonly<Record<keyof TextFilters, HTMLTextAreaElement>> = {
  includeHosts: element("include-hosts"),
  excludeHosts: element("exclude-hosts"),
  includeProblems: element("include-problems"),
  excludeProblems: element("exclude-problems"),
  includeTags: element("include-tags"),
  excludeTags: element("exclude-tags"),
};
const refreshSelect = element<HTMLSelectElement>("refresh-seconds");
const badgeCountSelect = element<HTMLSelectElement>("badge-count");
const badgeSeveritySelect = element<HTMLSelectElement>("badge-severity");
const notificationsInput = element<HTMLInputElement>("notifications");
const notificationSeveritySelect = element<HTMLSelectElement>("notification-severity");
const autoPopupSelect = element<HTMLSelectElement>("auto-popup");
const autoPopupHint = element<HTMLElement>("auto-popup-hint");
const autoPopupSeveritySelect = element<HTMLSelectElement>("auto-popup-severity");
const soundSelect = element<HTMLSelectElement>("sound");
const soundSeveritySelect = element<HTMLSelectElement>("sound-severity");
const testSoundButton = element<HTMLButtonElement>("test-sound");
const customSoundRow = element<HTMLElement>("custom-sound");
const soundFileInput = element<HTMLInputElement>("sound-file");
const soundFileName = element<HTMLElement>("sound-file-name");
const soundStatus = element<HTMLOutputElement>("sound-status");
const testNotificationButton = element<HTMLButtonElement>("test-notification");
const notificationStatus = element<HTMLOutputElement>("notification-status");
const themeSelect = element<HTMLSelectElement>("theme");
const problemOrderSelect = element<HTMLSelectElement>("problem-order");
const operationalDataSelect = element<HTMLSelectElement>("operational-data");
const severityTilesSelect = element<HTMLSelectElement>("severity-tiles");
const severityTilesHint = element<HTMLElement>("severity-tiles-hint");
const blinkInput = element<HTMLInputElement>("blink-new-problems");
const blinkHint = element<HTMLElement>("blink-hint");
const languageSelect = element<HTMLSelectElement>("language");
const versionText = element<HTMLElement>("version");
const projectLink = element<HTMLElement>("project-link");

// State
let settings: Settings;
let severityStyles: readonly SeverityStyle[] = defaultSeverityStyles;
let blinkSeconds = defaultBlinkSeconds;
let hostGroups: readonly HostGroup[] | null = null;
let groupError = "";
/** The version of the connected Zabbix, null without a working connection. */
let serverVersion: string | null = null;
let editingConnection = true;
let connecting = false;
/** The number of the newest check of the connection; an earlier one that answers late no longer counts. */
let latestCheck = 0;
let appliedLanguage: string | null = null;
let notificationsGranted = false;
let customSoundName: string | null = null;
const textFilterTimers = new Map<keyof TextFilters, ReturnType<typeof setTimeout>>();

// Start
async function start(): Promise<void> {
  settings = await loadSettings();
  const state = await loadState();
  severityStyles = state?.severityStyles ?? defaultSeverityStyles;
  blinkSeconds = state?.blinkSeconds ?? defaultBlinkSeconds;
  notificationsGranted = await chrome.permissions.contains(notificationPermission);
  customSoundName = (await loadCustomSound())?.name ?? null;
  const canConnect = isConfigured(settings) && (await chrome.permissions.contains({ origins: [originPattern(settings.serverUrl)] }));
  editingConnection = !canConnect;
  await applyAppearance();
  fillConnectionForm();
  bindEvents();
  bindTabs(tabList);
  onSettingsChanged((next) => {
    const sameConnection = next.serverUrl === settings.serverUrl && next.apiToken === settings.apiToken;
    settings = next;
    void applyAppearance();
    // Changed on another settings page; what this page connects to it checks itself.
    if (!sameConnection && !connecting) {
      void checkStoredConnection();
    }
  });
  if (canConnect) {
    void checkStoredConnection();
  }
}

/** Translates the page and shows the stored values; runs again whenever the settings change. */
async function applyAppearance(): Promise<void> {
  applyTheme(settings.theme);
  if (appliedLanguage !== settings.language) {
    if (appliedLanguage !== null) {
      // The statuses were written in the previous language; only that of a working connection is written anew.
      clearStatus(connectionStatus);
      clearStatus(notificationStatus);
      clearStatus(soundStatus);
    }
    applyLanguage(await loadTexts(settings.language));
    appliedLanguage = settings.language;
    translatePage();
    const manifest = chrome.runtime.getManifest();
    versionText.textContent = t("options.version", { version: manifest.version });
    projectLink.replaceChildren(externalLink(manifest.homepage_url ?? "", t("options.project")));
    buildControls();
    showConnectedStatus();
  }
  showSettings();
}

/** Creates the choices; only a new language, new severity names or new host groups need this, so that a change keeps the focus. */
function buildControls(): void {
  renderSeverityChoices();
  autoPopupSelect.disabled = !autoPopupSupported;
  autoPopupHint.textContent = t(autoPopupSupported ? "options.autoPopup.hint" : "options.autoPopup.unsupported");
  blinkHint.textContent = blinkSeconds > 0 ? t("options.blink.hint", { duration: durationText(blinkSeconds) }) : t("options.blink.off");
  fillSelect(
    refreshSelect,
    refreshChoices.map((seconds) => [String(seconds), durationText(seconds)]),
  );
  fillSelect(badgeSeveritySelect, [
    ["0", t("options.badgeSeverity.all")],
    ...severityLevels.filter((level) => level > 0).map((level) => [String(level), severityName(severityStyles, level)] as [string, string]),
  ]);
  for (const select of [notificationSeveritySelect, autoPopupSeveritySelect, soundSeveritySelect]) {
    fillSelect(
      select,
      severityLevels.map((level) => [String(level), severityName(severityStyles, level)]),
    );
  }
  fillSelect(languageSelect, [
    ["", t("options.language.automatic", { language: languageName(automaticLanguage()) })],
    ...languages.map((language) => [language.code, language.name] as [string, string]),
  ]);
  renderGroups();
}

function showSettings(): void {
  showConnection();
  for (const input of severityChoices.querySelectorAll<HTMLInputElement>("input[data-level]")) {
    input.checked = settings.severities.includes(toSeverityLevel(input.dataset["level"], 0));
  }
  acknowledgementSelect.value = settings.acknowledgement;
  showSuppressedInput.checked = settings.showSuppressed;
  showSymptomsInput.checked = settings.showSymptoms;
  refreshSelect.value = String(settings.refreshSeconds);
  badgeCountSelect.value = settings.badgeCount;
  badgeSeveritySelect.value = String(settings.badgeSeverity);
  const notificationsOn = settings.notifications && notificationsGranted;
  notificationsInput.checked = notificationsOn;
  notificationSeveritySelect.value = String(settings.notificationSeverity);
  notificationSeveritySelect.disabled = !notificationsOn;
  autoPopupSelect.value = autoPopupSupported ? settings.autoPopup : "off";
  autoPopupSeveritySelect.value = String(settings.autoPopupSeverity);
  autoPopupSeveritySelect.disabled = autoPopupSelect.value === "off";
  soundSelect.value = settings.sound;
  soundSeveritySelect.value = String(settings.soundSeverity);
  soundSeveritySelect.disabled = settings.sound === "off";
  testSoundButton.disabled = settings.sound === "off";
  customSoundRow.hidden = settings.sound !== "custom";
  soundFileName.textContent = customSoundName === null ? t("options.sound.fileMissing") : t("options.sound.fileCurrent", { name: customSoundName });
  testNotificationButton.disabled = !notificationsOn;
  themeSelect.value = settings.theme;
  problemOrderSelect.value = settings.problemOrder;
  operationalDataSelect.value = settings.operationalData;
  severityTilesSelect.value = settings.severityTiles;
  severityTilesHint.hidden = settings.severityTiles !== "off";
  blinkInput.checked = settings.blinkNewProblems;
  languageSelect.value = settings.language;
  showGroupChoices();
  showTextFilters();
}

/**
 * Keeps the text of the field being edited, whose newest letters may not be saved yet, and the text of the others while
 * it only differs in blank lines or spaces, so that a change saved elsewhere does not move the cursor.
 */
function showTextFilters(): void {
  for (const key of textFilterKeys) {
    const input = textFilterInputs[key];
    const stored = settings[key].join("\n");
    if (input !== document.activeElement && patternLines(input.value).join("\n") !== stored) {
      input.value = stored;
    }
  }
}

/** Saves while typing too, because closing the page does not end the editing with a change event. */
function scheduleTextFilterSave(key: keyof TextFilters): void {
  clearTimeout(textFilterTimers.get(key));
  textFilterTimers.set(
    key,
    setTimeout(() => saveTextFilter(key, false), textFilterSaveDelayMs),
  );
}

/** Saves the patterns of a field; tidying its text up waits until the field is left, so that the cursor stays. */
function saveTextFilter(key: keyof TextFilters, tidy: boolean): void {
  clearTimeout(textFilterTimers.get(key));
  const input = textFilterInputs[key];
  const patterns = patternLines(input.value);
  if (tidy) {
    input.value = patterns.join("\n");
  }
  if (patterns.join("\n") === settings[key].join("\n")) {
    return;
  }
  const changes: Partial<Record<keyof TextFilters, string[]>> = {};
  changes[key] = patterns;
  void saveSettings(changes);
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
    input.dataset["level"] = String(level);
    input.addEventListener("change", () => {
      // Read now: until this change is saved, an earlier one can show the stored state again.
      const shown = input.checked;
      void saveSettings((current) => ({
        severities: severityLevels.filter((item) => (item === level ? shown : current.severities.includes(item))),
      }));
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

function selectedSeverity(select: HTMLSelectElement): SeverityLevel {
  return toSeverityLevel(select.value, 0);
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
  serverUrlInput.addEventListener("input", showPlainTextWarning);
  changeConnectionButton.addEventListener("click", () => {
    clearStatus(connectionStatus);
    editConnection(true);
  });
  cancelConnectionButton.addEventListener("click", () => {
    editConnection(false);
    showConnectedStatus();
  });
  toggleTokenButton.addEventListener("click", () => showToken(apiTokenInput.type === "password"));
  acknowledgementSelect.addEventListener("change", () => void saveSettings({ acknowledgement: acknowledgementSelect.value as AcknowledgementFilter }));
  showSuppressedInput.addEventListener("change", () => void saveSettings({ showSuppressed: showSuppressedInput.checked }));
  showSymptomsInput.addEventListener("change", () => void saveSettings({ showSymptoms: showSymptomsInput.checked }));
  refreshSelect.addEventListener("change", () => void saveSettings({ refreshSeconds: Number(refreshSelect.value) }));
  badgeCountSelect.addEventListener("change", () => void saveSettings({ badgeCount: badgeCountSelect.value as BadgeCount }));
  badgeSeveritySelect.addEventListener("change", () => void saveSettings({ badgeSeverity: selectedSeverity(badgeSeveritySelect) }));
  notificationsInput.addEventListener("change", () => {
    if (notificationsInput.checked) {
      // The browser only asks for a permission during a click, so the request has to start before anything is awaited.
      void enableNotifications(chrome.permissions.request(notificationPermission));
    } else {
      void disableNotifications();
    }
  });
  testNotificationButton.addEventListener("click", () => void sendTestNotification());
  chrome.permissions.onAdded.addListener(() => void updateNotificationPermission());
  chrome.permissions.onRemoved.addListener(() => void updateNotificationPermission());
  notificationSeveritySelect.addEventListener("change", () => void saveSettings({ notificationSeverity: selectedSeverity(notificationSeveritySelect) }));
  autoPopupSeveritySelect.addEventListener("change", () => void saveSettings({ autoPopupSeverity: selectedSeverity(autoPopupSeveritySelect) }));
  soundSeveritySelect.addEventListener("change", () => void saveSettings({ soundSeverity: selectedSeverity(soundSeveritySelect) }));
  autoPopupSelect.addEventListener("change", () => void saveSettings({ autoPopup: autoPopupSelect.value as AutoPopup }));
  soundSelect.addEventListener("change", () => {
    clearStatus(soundStatus);
    void saveSettings({ sound: soundSelect.value as SoundChoice });
  });
  testSoundButton.addEventListener("click", () => void playTestSound());
  soundFileInput.addEventListener("change", () => void chooseSoundFile());
  themeSelect.addEventListener("change", () => void saveSettings({ theme: themeSelect.value as ThemePreference }));
  problemOrderSelect.addEventListener("change", () => void saveSettings({ problemOrder: problemOrderSelect.value as ProblemOrder }));
  operationalDataSelect.addEventListener("change", () => void saveSettings({ operationalData: operationalDataSelect.value as OperationalData }));
  severityTilesSelect.addEventListener("change", () => void saveSettings({ severityTiles: severityTilesSelect.value as SeverityTiles }));
  blinkInput.addEventListener("change", () => void saveSettings({ blinkNewProblems: blinkInput.checked }));
  languageSelect.addEventListener("change", () => void saveSettings({ language: languageSelect.value }));
  groupSearchInput.addEventListener("input", renderGroups);
  for (const key of textFilterKeys) {
    textFilterInputs[key].addEventListener("input", () => scheduleTextFilterSave(key));
    textFilterInputs[key].addEventListener("change", () => saveTextFilter(key, true));
  }
  resetGroupsButton.addEventListener("click", () => void saveSettings({ includeGroupIds: [], excludeGroupIds: [] }));
}

// Connection
/** With a working connection the card shrinks to the address and the status, until the connection is to be changed. */
function showConnection(): void {
  connectionCard.classList.toggle("is-compact", !editingConnection);
  connectionForm.hidden = !editingConnection;
  connectionSummary.hidden = editingConnection;
  changeConnectionButton.hidden = editingConnection;
  cancelConnectionButton.hidden = serverVersion === null;
  connectionAddress.textContent = settings.serverUrl;
  unencryptedTag.hidden = !sendsTokenInPlainText(settings.serverUrl);
}

/** Opens the form with the stored connection or closes it. */
function editConnection(editing: boolean): void {
  if (editing === editingConnection) {
    return;
  }
  // The focused control disappears with the form or the summary, so the focus moves on to the other one.
  const moveFocus = connectionCard.contains(document.activeElement);
  editingConnection = editing;
  if (editing) {
    fillConnectionForm();
  }
  showConnection();
  if (moveFocus) {
    (editing ? serverUrlInput : changeConnectionButton).focus();
  }
}

function fillConnectionForm(): void {
  serverUrlInput.value = settings.serverUrl;
  apiTokenInput.value = settings.apiToken;
  showToken(false);
  showPlainTextWarning();
}

function showToken(visible: boolean): void {
  apiTokenInput.type = visible ? "text" : "password";
  toggleTokenButton.dataset["text"] = visible ? "options.apiToken.hide" : "options.apiToken.show";
  toggleTokenButton.textContent = t(toggleTokenButton.dataset["text"]);
}

/** Closes the form for a working connection or opens it with the reason why there is none. */
function showConnectionResult(): void {
  editConnection(serverVersion === null);
  if (serverVersion === null) {
    showStatus("error", groupError);
  } else {
    showConnectedStatus();
  }
}

function showConnectedStatus(): void {
  if (serverVersion === null || editingConnection) {
    return;
  }
  const versionHint = majorVersion(serverVersion) === supportedMajorVersion ? "" : ` ${t("options.connect.otherVersion", { version: serverVersion })}`;
  showStatus("ok", `${t("options.connect.success", { version: serverVersion })}${versionHint}`);
}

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

function showPlainTextWarning(): void {
  plainTextWarning.hidden = !sendsTokenInPlainText(normalizeServerUrl(serverUrlInput.value));
}

async function finishConnect(serverUrl: string, apiToken: string, permission: Promise<boolean>): Promise<void> {
  setConnecting(true);
  showStatus("busy", t("options.connect.testing"));
  try {
    if (!(await permission)) {
      showStatus("error", t("options.connect.permissionDenied"));
      return;
    }
    serverUrlInput.value = serverUrl;
    const previousUrl = settings.serverUrl;
    settings = await saveSettings({ serverUrl, apiToken });
    await releaseServerAccess(previousUrl);
    if (await loadServerData()) {
      showConnectionResult();
    }
  } catch (error) {
    showStatus("error", errorDetail(error));
  } finally {
    setConnecting(false);
    // The button lost the focus while it was disabled.
    if (document.activeElement === document.body) {
      (editingConnection ? connectButton : changeConnectionButton).focus();
    }
  }
}

function setConnecting(busy: boolean): void {
  connecting = busy;
  connectButton.disabled = busy;
  // Cancelling would not stop the request, so the new connection could be saved after all.
  cancelConnectionButton.disabled = busy;
}

/** Gives back the access to a server whose address was replaced, so that only the current one stays reachable. */
async function releaseServerAccess(previousUrl: string): Promise<void> {
  if (isValidServerUrl(previousUrl) && originPattern(previousUrl) !== originPattern(settings.serverUrl)) {
    await removePermission({ origins: [originPattern(previousUrl)] });
  }
}

/** Checks the stored connection; a form that was opened meanwhile stays open, because someone is filling it in. */
async function checkStoredConnection(): Promise<void> {
  if (!editingConnection) {
    showStatus("busy", t("options.connect.testing"));
  }
  if ((await loadServerData()) && !editingConnection) {
    showConnectionResult();
  }
}

/** Checks the connection and loads what the choices show; returns false if a later check has replaced this one. */
async function loadServerData(): Promise<boolean> {
  latestCheck += 1;
  const check = latestCheck;
  const connection = { serverUrl: settings.serverUrl, apiToken: settings.apiToken };
  let data: ServerData | null = null;
  let failure = "";
  try {
    // The version first, because it tells a wrong address from a wrong token.
    const version = await getVersion(connection.serverUrl);
    const [groups, display] = await Promise.all([getHostGroups(connection), getDisplaySettings(connection)]);
    data = { version, groups, display };
  } catch (error) {
    failure = zabbixErrorText(error);
  }
  if (check !== latestCheck) {
    return false;
  }
  serverVersion = data?.version ?? null;
  hostGroups = data?.groups ?? null;
  groupError = failure;
  if (data !== null) {
    severityStyles = data.display.severityStyles;
    blinkSeconds = data.display.blinkSeconds;
  }
  buildControls();
  showSettings();
  return true;
}

function zabbixErrorText(error: unknown): string {
  return error instanceof ZabbixError ? errorText({ kind: error.kind, detail: error.detail }) : errorDetail(error);
}

function showStatus(kind: StatusKind, text: string, output = connectionStatus): void {
  output.dataset["kind"] = kind;
  output.textContent = text;
}

function clearStatus(output: HTMLOutputElement): void {
  delete output.dataset["kind"];
  output.textContent = "";
}

// Permissions
async function removePermission(permission: chrome.permissions.Permissions): Promise<void> {
  try {
    await chrome.permissions.remove(permission);
  } catch {
    // A permission that the manifest or a policy grants cannot be removed; the settings alone decide then.
  }
}

// Notifications
async function enableNotifications(request: Promise<boolean>): Promise<void> {
  clearStatus(notificationStatus);
  try {
    notificationsGranted = await request;
  } catch {
    notificationsGranted = false;
  }
  if (!notificationsGranted) {
    showStatus("error", t("options.notifications.denied"), notificationStatus);
    showSettings();
    return;
  }
  settings = await saveSettings({ notifications: true });
  showSettings();
}

async function disableNotifications(): Promise<void> {
  clearStatus(notificationStatus);
  settings = await saveSettings({ notifications: false });
  await removePermission(notificationPermission);
  await updateNotificationPermission();
}

async function updateNotificationPermission(): Promise<void> {
  notificationsGranted = await chrome.permissions.contains(notificationPermission);
  showSettings();
}

async function sendTestNotification(): Promise<void> {
  if (chrome.notifications === undefined) {
    return;
  }
  await chrome.notifications.create(testNotificationId, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icons/icon-128.png"),
    title: t("app.name"),
    message: t("notification.test"),
  });
  showStatus("", t("options.notifications.testSent"), notificationStatus);
}

// Sound
async function playTestSound(): Promise<void> {
  clearStatus(soundStatus);
  let result: SoundResult;
  try {
    result = parseSoundResult(await chrome.runtime.sendMessage(testSoundMessage));
  } catch (error) {
    result = { ok: false, detail: errorDetail(error) };
  }
  if (result.ok) {
    showStatus("ok", t("options.sound.played"), soundStatus);
  } else {
    showStatus("error", t("options.sound.failed", { detail: result.detail }), soundStatus);
  }
}

async function chooseSoundFile(): Promise<void> {
  const file = soundFileInput.files?.[0];
  soundFileInput.value = "";
  if (file === undefined) {
    return;
  }
  const problem = customSoundProblem(file);
  if (problem !== null) {
    showStatus("error", t(problem === "type" ? "options.sound.fileType" : "options.sound.fileSize"), soundStatus);
    return;
  }
  const bytes = await file.arrayBuffer();
  try {
    // Decoding shows whether the browser can play the file, also when its name only claims to be an MP3 file.
    await new OfflineAudioContext(1, 1, 44_100).decodeAudioData(bytes.slice(0));
  } catch {
    showStatus("error", t("options.sound.fileBroken"), soundStatus);
    return;
  }
  await saveCustomSound({ name: file.name, dataUrl: `data:audio/mpeg;base64,${base64(bytes)}` });
  customSoundName = file.name;
  showSettings();
  showStatus("ok", t("options.sound.fileSaved", { name: file.name }), soundStatus);
}

function base64(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let text = "";
  // In chunks, because String.fromCharCode cannot take a whole file as arguments.
  for (let index = 0; index < view.length; index += 0x8000) {
    text += String.fromCharCode(...view.subarray(index, index + 0x8000));
  }
  return btoa(text);
}

// Host groups
/** Creates the rows of the groups that match the search; showGroupChoices fills in the stored choices. */
function renderGroups(): void {
  if (hostGroups === null) {
    groupRows.replaceChildren();
  } else {
    const search = groupSearchInput.value.trim().toLocaleLowerCase();
    groupRows.replaceChildren(...hostGroups.filter((group) => search === "" || group.name.toLocaleLowerCase().includes(search)).map(groupRow));
  }
  showGroupChoices();
}

function showGroupChoices(): void {
  const included = new Set(settings.includeGroupIds);
  const excluded = new Set(settings.excludeGroupIds);
  groupStatus.textContent = groupSummary(included.size, excluded.size);
  resetGroupsButton.disabled = included.size === 0 && excluded.size === 0;
  for (const row of groupRows.rows) {
    const groupid = row.dataset["groupid"] ?? "";
    const choice: GroupChoice = included.has(groupid) ? "include" : excluded.has(groupid) ? "exclude" : "";
    row.dataset["choice"] = choice;
    const select = row.querySelector("select");
    if (select !== null) {
      select.value = choice;
    }
  }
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

function groupRow(group: HostGroup): HTMLTableRowElement {
  const row = document.createElement("tr");
  row.dataset["groupid"] = group.groupid;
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
  select.addEventListener("change", () => void saveGroupChoice(group.groupid, select.value as GroupChoice));
  choiceCell.append(select);
  row.append(name, choiceCell);
  return row;
}

function saveGroupChoice(groupid: string, choice: GroupChoice): Promise<Settings> {
  return saveSettings((current) => ({
    includeGroupIds: [...current.includeGroupIds.filter((id) => id !== groupid), ...(choice === "include" ? [groupid] : [])],
    excludeGroupIds: [...current.excludeGroupIds.filter((id) => id !== groupid), ...(choice === "exclude" ? [groupid] : [])],
  }));
}

void start();
