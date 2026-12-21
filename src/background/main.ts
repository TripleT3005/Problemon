import { canOpenPopupAutomatically } from "../shared/autoPopup.ts";
import { defaultBlinkSeconds } from "../shared/blink.ts";
import { errorDetail } from "../shared/errors.ts";
import { t } from "../shared/i18n.ts";
import { stringArray } from "../shared/json.ts";
import { loadTexts } from "../shared/localization.ts";
import {
  type AcknowledgeMessage,
  type AcknowledgeResult,
  isAcknowledgeMessage,
  isRefreshMessage,
  isTestSoundMessage,
  parseSoundResult,
  type SoundResult,
} from "../shared/messages.ts";
import { badgeProblems, badgeText, hostNames, newProblems, summarize } from "../shared/problems.ts";
import { isConfigured, needsNewCheck, notificationPermission, originPattern, problemFilterDigest, type Settings } from "../shared/settings.ts";
import { defaultSeverityStyles, type SeverityLevel, type SeverityStyle, severityStyle } from "../shared/severity.ts";
import { playSound, playSoundMessage } from "../shared/sounds.ts";
import {
  loadCustomSound,
  loadSettings,
  loadState,
  onSettingsChanged,
  type PollState,
  type StateError,
  savePopupRequest,
  saveState,
} from "../shared/storage.ts";
import { errorText, severityName } from "../shared/texts.ts";
import {
  acknowledgeProblem,
  type DisplaySettings,
  eventUrl,
  getDisplaySettings,
  getProblems,
  type Problem,
  problemViewUrl,
  ZabbixError,
} from "../shared/zabbix.ts";

// Constants
const alarmName = "poll";
const problemLimit = 500;
const maxSingleNotifications = 3;
const notificationPrefix = "event:";
const summaryNotificationId = "summary";
const knownEventsKey = "knownEventIds";
const filterKeyKey = "knownEventFilter";
// Zabbix frontend colours of .status-red and .status-green.
const errorBadgeColor = "#D64E4E";
const errorBadgeTextColor = "#FFFFFF";
const okBadgeColor = "#34AF67";

// State
let runningPoll: Promise<void> | null = null;
let pollRequested = false;
let listensToNotificationClicks = false;
let creatingOffscreenDocument: Promise<void> | null = null;

// Scheduling
async function schedule(): Promise<void> {
  const settings = await loadSettings();
  await chrome.alarms.clear(alarmName);
  if (isConfigured(settings)) {
    await chrome.alarms.create(alarmName, { periodInMinutes: settings.refreshSeconds / 60 });
  }
  await poll();
}

/** Firefox drops the alarm when the extension is switched off and sends no event when it is switched on again. */
async function restoreSchedule(): Promise<void> {
  if ((await chrome.alarms.get(alarmName)) === undefined) {
    await schedule();
  }
}

/** Starts a check; a request during a running check repeats it afterwards, so that changed settings are not lost. */
function poll(): Promise<void> {
  if (runningPoll !== null) {
    pollRequested = true;
    return runningPoll;
  }
  runningPoll = (async () => {
    do {
      pollRequested = false;
      await checkProblems();
    } while (pollRequested);
  })().finally(() => {
    runningPoll = null;
  });
  return runningPoll;
}

// Checking
async function checkProblems(): Promise<void> {
  const settings = await loadSettings();
  await loadTexts(settings.language);
  const previous = await loadState();
  const error = await configurationError(settings);
  if (error !== null) {
    await finish(settings, { updatedAt: Date.now(), problems: [], ...previousDisplay(previous), error });
    return;
  }
  const connection = { serverUrl: settings.serverUrl, apiToken: settings.apiToken };
  let display: DisplaySettings;
  let problems: Problem[];
  try {
    [display, problems] = await Promise.all([
      getDisplaySettings(connection),
      getProblems(connection, {
        severities: settings.severities,
        acknowledgement: settings.acknowledgement,
        showSuppressed: settings.showSuppressed,
        showSymptoms: settings.showSymptoms,
        includeGroupIds: settings.includeGroupIds,
        excludeGroupIds: settings.excludeGroupIds,
        textFilters: settings,
        limit: problemLimit,
      }),
    ]);
  } catch (caught) {
    await finish(settings, {
      updatedAt: Date.now(),
      problems: previous?.problems ?? [],
      ...previousDisplay(previous),
      error: toStateError(caught),
    });
    return;
  }
  await finish(settings, { updatedAt: Date.now(), problems, ...display, error: null });
  try {
    await announceNewProblems(settings, problems, display.severityStyles);
  } catch (error) {
    // A missing notification or popup must not turn a successful check into an error.
    console.warn("Problemon: announcing new problems failed", error);
  }
}

function toStateError(caught: unknown): StateError {
  return caught instanceof ZabbixError ? { kind: caught.kind, detail: caught.detail } : { kind: "network", detail: errorDetail(caught) };
}

async function configurationError(settings: Settings): Promise<StateError | null> {
  if (!isConfigured(settings)) {
    return { kind: "notConfigured", detail: "" };
  }
  const granted = await chrome.permissions.contains({ origins: [originPattern(settings.serverUrl)] });
  return granted ? null : { kind: "permission", detail: new URL(settings.serverUrl).host };
}

/** Keeps the last severity names, colours and blink period of Zabbix while it cannot be asked. */
function previousDisplay(previous: PollState | null): Pick<PollState, "severityStyles" | "blinkSeconds"> {
  return { severityStyles: previous?.severityStyles ?? defaultSeverityStyles, blinkSeconds: previous?.blinkSeconds ?? defaultBlinkSeconds };
}

async function finish(settings: Settings, state: PollState): Promise<void> {
  await saveState(state);
  await updateBadge(settings, state);
}

// Badge
async function updateBadge(settings: Settings, state: PollState): Promise<void> {
  if (state.error !== null) {
    const text = state.error.kind === "notConfigured" ? "?" : "!";
    await setBadge(text, errorBadgeColor, errorBadgeTextColor, `${t("app.name")}: ${errorText(state.error)}`);
    return;
  }
  const counted = badgeProblems(state.problems, settings.badgeCount, settings.badgeSeverity);
  const summary = summarize(counted);
  if (summary.highestSeverity === null) {
    await setBadge("", okBadgeColor, errorBadgeTextColor, `${t("app.name")}: ${t("badge.none")}`);
    return;
  }
  const style = severityStyle(state.severityStyles, summary.highestSeverity);
  const details = [...summary.bySeverity.entries()]
    .reverse()
    .filter(([, count]) => count > 0)
    .map(([level, count]) => `${severityName(state.severityStyles, level)}: ${count}`)
    .join(", ");
  const title = `${t("app.name")}: ${t(settings.badgeCount === "unacknowledged" ? "badge.unacknowledged" : "badge.problems", { count: summary.total })} (${details})`;
  await setBadge(badgeText(summary.total), style.color, style.textColor, title);
}

/** Shows the last result again for settings that only change how it is shown, without asking Zabbix. */
async function refreshBadge(): Promise<void> {
  // A running check would show its result with the settings it started with.
  await runningPoll;
  const settings = await loadSettings();
  await loadTexts(settings.language);
  const state = await loadState();
  if (state !== null) {
    await updateBadge(settings, state);
  }
}

async function setBadge(text: string, color: string, textColor: string, title: string): Promise<void> {
  await Promise.all([
    chrome.action.setBadgeText({ text }),
    chrome.action.setBadgeBackgroundColor({ color }),
    chrome.action.setBadgeTextColor({ color: textColor }),
    chrome.action.setTitle({ title }),
  ]);
}

// New problems
async function announceNewProblems(settings: Settings, problems: readonly Problem[], styles: readonly SeverityStyle[]): Promise<void> {
  const filterKey = await problemFilterDigest(settings);
  const stored = await chrome.storage.session.get([knownEventsKey, filterKeyKey]);
  const knownIds = stored[filterKeyKey] === filterKey && Array.isArray(stored[knownEventsKey]) ? stringArray(stored[knownEventsKey]) : null;
  await chrome.storage.session.set({ [knownEventsKey]: problems.map((problem) => problem.eventid), [filterKeyKey]: filterKey });
  const fresh = newProblems(problems, knownIds, problemLimit);
  const freshFrom = (minimum: SeverityLevel): Problem[] => fresh.filter((problem) => problem.severity >= minimum);
  const results = await Promise.allSettled([
    notify(settings, freshFrom(settings.notificationSeverity), styles),
    openPopup(settings, freshFrom(settings.autoPopupSeverity)),
    playAlarm(settings, freshFrom(settings.soundSeverity)),
  ]);
  for (const result of results) {
    if (result.status === "rejected") {
      console.warn("Problemon: announcing new problems failed", result.reason);
    }
  }
}

// Notifications
async function notify(settings: Settings, fresh: readonly Problem[], styles: readonly SeverityStyle[]): Promise<void> {
  const notifications = chrome.notifications;
  if (fresh.length === 0 || !settings.notifications || notifications === undefined || !(await chrome.permissions.contains(notificationPermission))) {
    return;
  }
  if (fresh.length > maxSingleNotifications) {
    await notifications.create(summaryNotificationId, {
      type: "basic",
      iconUrl: chrome.runtime.getURL("icons/icon-128.png"),
      title: t("notification.summary", { count: fresh.length }),
      message: fresh
        .slice(0, 5)
        .map((problem) => `${hostNames(problem)}: ${problem.name}`)
        .join("\n"),
      priority: 2,
    });
    return;
  }
  for (const problem of fresh) {
    await notifications.create(`${notificationPrefix}${problem.triggerid}:${problem.eventid}`, {
      type: "basic",
      iconUrl: chrome.runtime.getURL("icons/icon-128.png"),
      title: `${severityName(styles, problem.severity)}: ${hostNames(problem)}`,
      message: problem.name,
      contextMessage: t("app.name"),
      priority: problem.severity >= 4 ? 2 : 1,
    });
  }
}

// Popup
async function openPopup(settings: Settings, fresh: readonly Problem[]): Promise<void> {
  if (fresh.length === 0 || settings.autoPopup === "off" || !canOpenPopupAutomatically(navigator.userAgent)) {
    return;
  }
  await savePopupRequest({ mode: settings.autoPopup, eventids: fresh.map((problem) => problem.eventid), createdAt: Date.now() });
  try {
    await chrome.action.openPopup();
  } catch (error) {
    // The browser can refuse, for example without a window to open it in; the number on the icon and the notification remain.
    console.info("Problemon: the popup could not be opened", error);
  }
}

// Sound
async function playAlarm(settings: Settings, fresh: readonly Problem[]): Promise<void> {
  if (fresh.length > 0 && settings.sound !== "off") {
    const result = await playChosenSound(settings);
    if (!result.ok) {
      console.warn("Problemon: the sound could not be played", result.detail);
    }
  }
}

/** Plays the chosen sound; without an own file the chime stands in, so that the alarm is not lost. */
async function playChosenSound(settings: Settings): Promise<SoundResult> {
  const custom = settings.sound === "custom" ? await loadCustomSound() : null;
  const message =
    custom !== null
      ? playSoundMessage("custom", custom.dataUrl)
      : playSoundMessage(settings.sound === "off" || settings.sound === "custom" ? "chime" : settings.sound);
  const offscreen = chrome.offscreen;
  try {
    if (offscreen === undefined) {
      await playSound(message);
      return { ok: true };
    }
    await ensureOffscreenDocument(offscreen);
    return parseSoundResult(await chrome.runtime.sendMessage(message));
  } catch (error) {
    return { ok: false, detail: errorDetail(error) };
  }
}

async function ensureOffscreenDocument(offscreen: chrome.OffscreenApi): Promise<void> {
  const existing = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  if (existing.length > 0) {
    return;
  }
  // Only one offscreen document may exist, so a second sound waits for the first creation.
  creatingOffscreenDocument ??= offscreen
    .createDocument({ url: "pages/offscreen.html", reasons: ["AUDIO_PLAYBACK"], justification: "Plays the alarm sound for new problems." })
    .finally(() => {
      creatingOffscreenDocument = null;
    });
  await creatingOffscreenDocument;
}

async function openNotification(id: string): Promise<void> {
  const settings = await loadSettings();
  if (!isConfigured(settings)) {
    return;
  }
  if (id === summaryNotificationId) {
    await chrome.tabs.create({ url: problemViewUrl(settings.serverUrl) });
  } else if (id.startsWith(notificationPrefix)) {
    const [triggerid = "", eventid = ""] = id.slice(notificationPrefix.length).split(":");
    await chrome.tabs.create({ url: eventUrl(settings.serverUrl, { triggerid, eventid }) });
  }
  await chrome.notifications?.clear(id);
}

/** The notifications API only exists while its optional permission is granted, so the listener is added once it is. */
function listenToNotificationClicks(): void {
  if (listensToNotificationClicks || chrome.notifications === undefined) {
    return;
  }
  chrome.notifications.onClicked.addListener((id) => {
    void openNotification(id);
  });
  listensToNotificationClicks = true;
}

// Acknowledging
async function acknowledge(request: AcknowledgeMessage): Promise<AcknowledgeResult> {
  const settings = await loadSettings();
  const error = await configurationError(settings);
  if (error !== null) {
    return { ok: false, error };
  }
  try {
    await acknowledgeProblem({ serverUrl: settings.serverUrl, apiToken: settings.apiToken }, request.eventid, request.message);
  } catch (caught) {
    return { ok: false, error: toStateError(caught) };
  }
  // The answer waits for the new list, so that the popup does not show the problem as unacknowledged again after its dialog closes.
  await poll();
  return { ok: true };
}

// Events
chrome.runtime.onInstalled.addListener((details) => {
  void (async () => {
    await schedule();
    if (details.reason === "install" && !isConfigured(await loadSettings())) {
      await chrome.runtime.openOptionsPage();
    }
  })();
});

chrome.runtime.onStartup.addListener(() => {
  void schedule();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === alarmName) {
    void poll();
  }
});

onSettingsChanged((settings, previous) => {
  void (needsNewCheck(previous, settings) ? schedule() : refreshBadge());
});

chrome.permissions.onAdded.addListener(() => {
  listenToNotificationClicks();
  void poll();
});

chrome.permissions.onRemoved.addListener(() => {
  void poll();
});

listenToNotificationClicks();
void restoreSchedule();

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (isRefreshMessage(message)) {
    void poll().then(() => sendResponse({ done: true }));
    return true;
  }
  if (isTestSoundMessage(message)) {
    void loadSettings().then(playChosenSound).then(sendResponse);
    return true;
  }
  if (isAcknowledgeMessage(message)) {
    void acknowledge(message).then(sendResponse);
    return true;
  }
  return false;
});
