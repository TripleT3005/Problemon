import { blinkSecondsLeft } from "../shared/blink.ts";
import { element, externalLink } from "../shared/dom.ts";
import { formatTime } from "../shared/format.ts";
import { t, translatePage } from "../shared/i18n.ts";
import { applyLanguage, loadTexts } from "../shared/localization.ts";
import { refreshMessage } from "../shared/messages.ts";
import { hostNames, matchesSearch, sortProblems, summarize } from "../shared/problems.ts";
import { defaultSettings, isConfigured, type Settings } from "../shared/settings.ts";
import { severityLevels, severityStyle } from "../shared/severity.ts";
import { loadSettings, loadState, onSettingsChanged, onStateChanged, type PollState } from "../shared/storage.ts";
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
const problemRows = element<HTMLTableSectionElement>("problems");
const emptyText = element<HTMLElement>("empty");
const updatedText = element<HTMLElement>("updated");
const shownText = element<HTMLElement>("shown");

// State
let settings: Settings = defaultSettings;
let state: PollState | null = null;
let languageCode = "en";
const selectedSeverities = new Set<number>();
let blinkEndTimer: ReturnType<typeof setTimeout> | undefined;

// Start
async function start(): Promise<void> {
  settings = await loadSettings();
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
  const problems = sortProblems(state?.problems ?? []);
  // Before the first successful check zeros and "No problems" would look like an all-clear.
  const hasData = state !== null && (state.error === null || problems.length > 0);
  if (settings.severityTiles === "off") {
    // Without tiles a filter chosen on them could not be seen or undone.
    selectedSeverities.clear();
  }
  severityTiles.hidden = !hasData || settings.severityTiles === "off";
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
  severityTiles.replaceChildren(...tiles);
}

function renderProblems(problems: readonly Problem[]): void {
  const search = searchInput.value.trim();
  const shown = problems.filter((problem) => (selectedSeverities.size === 0 || selectedSeverities.has(problem.severity)) && matchesSearch(problem, search));
  const nowSeconds = Date.now() / 1000;
  const blinkSeconds = settings.blinkNewProblems ? (state?.blinkSeconds ?? 0) : 0;
  const blinkLeft = shown.map((problem) => blinkSecondsLeft(problem, nowSeconds, blinkSeconds));
  problemRows.replaceChildren(...shown.map((problem, index) => problemRow(problem, (blinkLeft[index] ?? 0) > 0)));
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
  time.title = new Date(problem.clock * 1000).toLocaleString(languageCode);

  const hosts = cell("host-cell");
  hosts.append(
    ...problem.hosts.flatMap((host, index) => [...(index > 0 ? [", "] : []), externalLink(hostProblemsUrl(settings.serverUrl, host.hostid), host.name)]),
  );
  hosts.title = hostNames(problem);

  const name = cell("problem-cell");
  name.style.backgroundColor = style.color;
  name.style.color = style.textColor;
  name.title = severityName(state?.severityStyles ?? [], problem.severity);
  const text = problem.opdata === "" ? problem.name : `${problem.name} (${problem.opdata})`;
  name.append(externalLink(eventUrl(settings.serverUrl, problem), text));
  if (problem.suppressed) {
    const suppressed = document.createElement("span");
    suppressed.className = "tag";
    suppressed.textContent = t("popup.suppressed");
    name.append(" ", suppressed);
  }

  const duration = cell("duration-cell", durationText(Date.now() / 1000 - problem.clock));
  const acknowledged = cell(problem.acknowledged ? "ack-cell green" : "ack-cell red", t(problem.acknowledged ? "popup.yes" : "popup.no"));

  row.append(time, hosts, name, duration, acknowledged);
  return row;
}

function cell(className: string, text = ""): HTMLTableCellElement {
  const result = document.createElement("td");
  result.className = className;
  result.textContent = text;
  return result;
}

void start();
