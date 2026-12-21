import { blinkSecondsLeft } from "../shared/blink.ts";
import { element, externalLink, replaceKeepingFocus } from "../shared/dom.ts";
import { errorDetail } from "../shared/errors.ts";
import { formatFullTime, formatTime } from "../shared/format.ts";
import { t, translatePage } from "../shared/i18n.ts";
import { applyLanguage, loadTexts } from "../shared/localization.ts";
import { type AcknowledgeResult, acknowledgeMessage, parseAcknowledgeResult, refreshMessage } from "../shared/messages.ts";
import { hostNames, matchesSearch, sortProblems, summarize } from "../shared/problems.ts";
import { defaultSettings, isConfigured, type Settings } from "../shared/settings.ts";
import { severityLevels, severityStyle } from "../shared/severity.ts";
import { loadSettings, loadState, onSettingsChanged, onStateChanged, type PollState, takePopupRequest } from "../shared/storage.ts";
import { durationText, errorText, severityName } from "../shared/texts.ts";
import { applyTheme } from "../shared/theme.ts";
import { eventUrl, hostProblemsUrl, type Problem, problemViewUrl } from "../shared/zabbix.ts";

// Constants
const durationRefreshMs = 30_000;

// Elements
const refreshButton = element<HTMLButtonElement>("refresh");
const openZabbixButton = element<HTMLButtonElement>("open-zabbix");
const settingsButton = element<HTMLButtonElement>("open-settings");
const message = element<HTMLElement>("message");
const messageText = element<HTMLElement>("message-text");
const messageAction = element<HTMLButtonElement>("message-action");
const severityTiles = element<HTMLElement>("severity-tiles");
const problemList = element<HTMLElement>("problem-list");
const searchInput = element<HTMLInputElement>("search");
const operationalDataHeading = element<HTMLElement>("opdata-heading");
const problemRows = element<HTMLTableSectionElement>("problems");
const emptyText = element<HTMLElement>("empty");
const updatedText = element<HTMLElement>("updated");
const shownText = element<HTMLElement>("shown");
const newOnlyNotice = element<HTMLElement>("new-only");
const showAllButton = element<HTMLButtonElement>("show-all");
const acknowledgeDialog = element<HTMLDialogElement>("acknowledge-dialog");
const acknowledgeForm = element<HTMLFormElement>("acknowledge-form");
const acknowledgeProblemText = element<HTMLElement>("acknowledge-problem");
const acknowledgeMessageInput = element<HTMLTextAreaElement>("acknowledge-message");
const acknowledgeStatus = element<HTMLElement>("acknowledge-status");
const acknowledgeCancelButton = element<HTMLButtonElement>("acknowledge-cancel");
const acknowledgeConfirmButton = element<HTMLButtonElement>("acknowledge-confirm");

// State
let settings: Settings = defaultSettings;
let state: PollState | null = null;
let languageCode = "en";
const selectedSeverities = new Set<number>();
let blinkEndTimer: ReturnType<typeof setTimeout> | undefined;
/** The event of the problem in the acknowledge dialog, null while the dialog is closed. */
let acknowledgingEventid: string | null = null;
let acknowledgeBusy = false;
/** The problems that made the background script open the popup; they stay highlighted while it is open. */
let announcedEventids: ReadonlySet<string> = new Set();
let showOnlyAnnounced = false;

// Start
async function start(): Promise<void> {
  settings = await loadSettings();
  const request = await takePopupRequest(Date.now());
  announcedEventids = new Set(request?.eventids ?? []);
  showOnlyAnnounced = request?.mode === "new";
  await applySettings();
  bindEvents();
  state = await loadState();
  render();
  onStateChanged((next) => {
    state = next;
    render();
  });
  onSettingsChanged((next) => {
    settings = next;
    void applySettings().then(render);
  });
  setInterval(render, durationRefreshMs);
  void refresh();
}

async function applySettings(): Promise<void> {
  applyTheme(settings.theme);
  const language = await loadTexts(settings.language);
  applyLanguage(language);
  languageCode = language.code;
  translatePage();
}

function bindEvents(): void {
  refreshButton.addEventListener("click", () => void refresh());
  settingsButton.addEventListener("click", () => void chrome.runtime.openOptionsPage());
  openZabbixButton.addEventListener("click", () => void chrome.tabs.create({ url: problemViewUrl(settings.serverUrl) }));
  messageAction.addEventListener("click", () => void chrome.runtime.openOptionsPage());
  searchInput.addEventListener("input", render);
  showAllButton.addEventListener("click", () => {
    showOnlyAnnounced = false;
    render();
  });
  acknowledgeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    void submitAcknowledge();
  });
  acknowledgeCancelButton.addEventListener("click", () => acknowledgeDialog.close());
  acknowledgeDialog.addEventListener("cancel", (event) => {
    // Closing would not stop the request, so the problem could be acknowledged after all.
    if (acknowledgeBusy) {
      event.preventDefault();
    }
  });
  acknowledgeDialog.addEventListener("close", () => {
    acknowledgingEventid = null;
    document.body.classList.remove("has-dialog");
  });
}

async function refresh(): Promise<void> {
  refreshButton.classList.add("is-loading");
  try {
    await chrome.runtime.sendMessage(refreshMessage);
  } catch {
    // Without an answer the popup keeps the last result until the next scheduled check.
  } finally {
    refreshButton.classList.remove("is-loading");
  }
}

// Rendering
function render(): void {
  const configured = isConfigured(settings);
  openZabbixButton.hidden = !configured;
  renderMessage();
  const problems = sortProblems(state?.problems ?? [], settings.problemOrder);
  // Before the first successful check zeros and "No problems" would look like an all-clear.
  const hasData = state !== null && (state.error === null || problems.length > 0);
  if (settings.severityTiles === "off") {
    // Without tiles a filter chosen on them could not be seen or undone.
    selectedSeverities.clear();
  }
  severityTiles.hidden = !hasData || settings.severityTiles === "off";
  newOnlyNotice.hidden = !hasData || !showOnlyAnnounced;
  problemList.hidden = !hasData;
  renderTiles(problems);
  renderProblems(problems);
  shownText.hidden = !hasData;
  updatedText.textContent =
    hasData && state !== null && state.updatedAt > 0 ? t("popup.updated", { time: formatTime(state.updatedAt / 1000, languageCode) }) : "";
}

function renderMessage(): void {
  const error = state?.error ?? (isConfigured(settings) ? null : { kind: "notConfigured" as const, detail: "" });
  message.hidden = error === null;
  if (error === null) {
    return;
  }
  message.classList.toggle("is-info", error.kind === "notConfigured");
  messageText.textContent = errorText(error);
  messageAction.hidden = error.kind !== "notConfigured" && error.kind !== "permission";
}

function renderTiles(problems: readonly Problem[]): void {
  const summary = summarize(problems);
  const styles = state?.severityStyles ?? [];
  const slim = settings.severityTiles === "slim";
  const tiles = [...severityLevels]
    .reverse()
    .filter((level) => settings.severities.includes(level))
    .map((level) => {
      const style = severityStyle(styles, level);
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "severity-tile";
      tile.dataset["focusKey"] = String(level);
      tile.style.backgroundColor = style.color;
      tile.style.color = style.textColor;
      tile.setAttribute("aria-pressed", String(selectedSeverities.has(level)));
      // Slim tiles show only the number, so the tooltip names the severity.
      tile.title = slim ? [severityName(styles, level), t("popup.filterSeverity")].join("\n") : t("popup.filterSeverity");
      const count = document.createElement("span");
      count.className = "tile-count";
      count.textContent = String(summary.bySeverity[level] ?? 0);
      const name = document.createElement("span");
      name.className = "tile-name";
      name.textContent = severityName(styles, level);
      tile.append(count, name);
      tile.addEventListener("click", () => {
        if (!selectedSeverities.delete(level)) {
          selectedSeverities.add(level);
        }
        render();
      });
      return tile;
    });
  severityTiles.classList.toggle("has-selection", selectedSeverities.size > 0);
  severityTiles.classList.toggle("is-slim", slim);
  replaceKeepingFocus(severityTiles, tiles);
}

function renderProblems(problems: readonly Problem[]): void {
  const search = searchInput.value.trim();
  const shown = problems.filter(
    (problem) =>
      (!showOnlyAnnounced || announcedEventids.has(problem.eventid)) &&
      (selectedSeverities.size === 0 || selectedSeverities.has(problem.severity)) &&
      matchesSearch(problem, search, settings.operationalData !== "off"),
  );
  operationalDataHeading.hidden = settings.operationalData !== "column";
  const nowSeconds = Date.now() / 1000;
  const blinkSeconds = settings.blinkNewProblems ? (state?.blinkSeconds ?? 0) : 0;
  const blinkLeft = shown.map((problem) => blinkSecondsLeft(problem, nowSeconds, blinkSeconds));
  replaceKeepingFocus(
    problemRows,
    shown.map((problem, index) => problemRow(problem, (blinkLeft[index] ?? 0) > 0 || announcedEventids.has(problem.eventid))),
  );
  scheduleBlinkEnd(blinkLeft);
  emptyText.hidden = shown.length > 0;
  emptyText.textContent = problems.length > 0 ? t("popup.noMatches") : t("popup.noProblems");
  shownText.textContent =
    shown.length === problems.length ? t("popup.count", { count: problems.length }) : t("popup.countFiltered", { shown: shown.length, count: problems.length });
}

/** Shows the list again when the first problem stops blinking, which can be before the next regular update. */
function scheduleBlinkEnd(blinkLeft: readonly number[]): void {
  clearTimeout(blinkEndTimer);
  const blinking = blinkLeft.filter((seconds) => seconds > 0);
  if (blinking.length > 0) {
    blinkEndTimer = setTimeout(render, Math.ceil(Math.min(...blinking) * 1000));
  }
}

function problemRow(problem: Problem, blinking: boolean): HTMLTableRowElement {
  const row = document.createElement("tr");
  row.classList.toggle("is-new", blinking);
  const style = severityStyle(state?.severityStyles ?? [], problem.severity);

  const time = cell("time-cell", formatTime(problem.clock, languageCode));
  time.title = formatFullTime(problem.clock, languageCode);

  const hosts = cell("host-cell");
  hosts.append(
    ...problem.hosts.flatMap((host, index) => [...(index > 0 ? [", "] : []), externalLink(hostProblemsUrl(settings.serverUrl, host.hostid), host.name)]),
  );
  hosts.title = hostNames(problem);

  const name = cell("problem-cell");
  name.style.backgroundColor = style.color;
  name.style.color = style.textColor;
  name.title = severityName(state?.severityStyles ?? [], problem.severity);
  const text = settings.operationalData === "name" && problem.opdata !== "" ? `${problem.name} (${problem.opdata})` : problem.name;
  name.append(externalLink(eventUrl(settings.serverUrl, problem), text));
  if (problem.suppressed) {
    const suppressed = document.createElement("span");
    suppressed.className = "tag";
    suppressed.textContent = t("popup.suppressed");
    name.append(" ", suppressed);
  }

  const duration = cell("duration-cell", durationText(Date.now() / 1000 - problem.clock));
  const acknowledged = problem.acknowledged ? cell("ack-cell green", t("popup.yes")) : acknowledgeCell(problem);

  row.append(time, hosts, name, ...(settings.operationalData === "column" ? [cell("opdata-cell", problem.opdata)] : []), duration, acknowledged);
  for (const [index, control] of row.querySelectorAll<HTMLElement>("a, button").entries()) {
    control.dataset["focusKey"] = `${problem.eventid}:${index}`;
  }
  return row;
}

/** Like in Zabbix, the "No" of an unacknowledged problem opens the dialog to acknowledge it. */
function acknowledgeCell(problem: Problem): HTMLTableCellElement {
  const result = cell("ack-cell red");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ack-button";
  button.textContent = t("popup.no");
  button.title = t("popup.acknowledge");
  button.setAttribute("aria-haspopup", "dialog");
  button.addEventListener("click", () => openAcknowledgeDialog(problem));
  result.append(button);
  return result;
}

function cell(className: string, text = ""): HTMLTableCellElement {
  const result = document.createElement("td");
  result.className = className;
  result.textContent = text;
  return result;
}

// Acknowledging
function openAcknowledgeDialog(problem: Problem): void {
  acknowledgingEventid = problem.eventid;
  acknowledgeProblemText.textContent = `${hostNames(problem)}: ${problem.name}`;
  acknowledgeMessageInput.value = "";
  setAcknowledgeBusy(false);
  showAcknowledgeStatus("", "");
  // The popup grows with its content, and the dialog is not part of it.
  document.body.classList.add("has-dialog");
  acknowledgeDialog.showModal();
}

async function submitAcknowledge(): Promise<void> {
  const eventid = acknowledgingEventid;
  if (eventid === null || acknowledgeBusy) {
    return;
  }
  setAcknowledgeBusy(true);
  showAcknowledgeStatus("busy", t("popup.acknowledge.busy"));
  let result: AcknowledgeResult;
  try {
    result = parseAcknowledgeResult(await chrome.runtime.sendMessage(acknowledgeMessage(eventid, acknowledgeMessageInput.value)));
  } catch (error) {
    result = { ok: false, error: { kind: "network", detail: errorDetail(error) } };
  }
  setAcknowledgeBusy(false);
  if (acknowledgingEventid !== eventid) {
    return;
  }
  if (result.ok) {
    acknowledgeDialog.close();
  } else {
    showAcknowledgeStatus("error", errorText(result.error));
    acknowledgeMessageInput.focus();
  }
}

function setAcknowledgeBusy(busy: boolean): void {
  acknowledgeBusy = busy;
  acknowledgeMessageInput.readOnly = busy;
  acknowledgeCancelButton.disabled = busy;
  acknowledgeConfirmButton.disabled = busy;
}

function showAcknowledgeStatus(kind: "" | "busy" | "error", text: string): void {
  acknowledgeStatus.dataset["kind"] = kind;
  acknowledgeStatus.textContent = text;
}

void start();
