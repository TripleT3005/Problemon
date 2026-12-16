import { parseBlinkPeriod } from "./blink.ts";
import { errorDetail } from "./errors.ts";
import { createTextFilter, hasTagFilters, hasTextFilters, type Tag, type TextFilters } from "./filters.ts";
import { isRecord, type JsonRecord, numberField, records, stringField } from "./json.ts";
import type { AcknowledgementFilter } from "./settings.ts";
import { parseSeveritySettings, type SeverityLevel, type SeverityStyle, toSeverityLevel } from "./severity.ts";

// Types
export type ZabbixErrorKind = "network" | "timeout" | "redirect" | "http" | "response" | "api";

export class ZabbixError extends Error {
  readonly kind: ZabbixErrorKind;
  readonly detail: string;

  constructor(kind: ZabbixErrorKind, detail = "") {
    super(detail === "" ? kind : `${kind}: ${detail}`);
    this.name = "ZabbixError";
    this.kind = kind;
    this.detail = detail;
  }
}

export interface Connection {
  readonly serverUrl: string;
  readonly apiToken: string;
}

export type FetchFunction = (url: string, init: RequestInit) => Promise<Response>;

export interface CallOptions {
  readonly fetch?: FetchFunction;
  readonly timeoutMs?: number;
}

export interface HostGroup {
  readonly groupid: string;
  readonly name: string;
}

export interface Host {
  readonly hostid: string;
  readonly name: string;
}

/** How the frontend of Zabbix shows problems, set under Administration → General. */
export interface DisplaySettings {
  readonly severityStyles: SeverityStyle[];
  /** How long problems blink after they start; 0 lets none blink. */
  readonly blinkSeconds: number;
}

export interface Problem {
  readonly eventid: string;
  readonly triggerid: string;
  readonly name: string;
  readonly severity: SeverityLevel;
  readonly clock: number;
  readonly acknowledged: boolean;
  readonly suppressed: boolean;
  readonly opdata: string;
  readonly hosts: readonly Host[];
}

export interface ProblemQuery {
  readonly severities: readonly SeverityLevel[];
  readonly acknowledgement: AcknowledgementFilter;
  readonly showSuppressed: boolean;
  readonly showSymptoms: boolean;
  readonly includeGroupIds: readonly string[];
  readonly excludeGroupIds: readonly string[];
  readonly textFilters: TextFilters;
  readonly limit: number;
}

// Constants
const defaultTimeoutMs = 15_000;
const triggerSourceAndObject = { source: 0, object: 0 };

// State
let requestId = 0;

// Requests
export function apiUrl(serverUrl: string): string {
  return `${serverUrl}/api_jsonrpc.php`;
}

export async function callApi(
  connection: Connection,
  method: string,
  params: unknown,
  options: CallOptions & { readonly anonymous?: boolean } = {},
): Promise<unknown> {
  const headers: Record<string, string> = { "Content-Type": "application/json-rpc" };
  if (options.anonymous !== true) {
    headers["Authorization"] = `Bearer ${connection.apiToken}`;
  }
  requestId += 1;
  const fetchFunction = options.fetch ?? ((url: string, init: RequestInit) => fetch(url, init));
  let response: Response;
  try {
    response = await fetchFunction(apiUrl(connection.serverUrl), {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", method, params, id: requestId }),
      // The session cookie of a Zabbix tab must not decide which user the extension acts as.
      credentials: "omit",
      cache: "no-store",
      // A redirect, for example from http to https, would lose the token and the request; the address has to be the one Zabbix answers on.
      redirect: "manual",
      signal: AbortSignal.timeout(options.timeoutMs ?? defaultTimeoutMs),
    });
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "TimeoutError";
    throw new ZabbixError(isTimeout ? "timeout" : "network", errorDetail(error));
  }
  if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
    throw new ZabbixError("redirect");
  }
  if (!response.ok) {
    throw new ZabbixError("http", `${response.status} ${response.statusText}`.trim());
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new ZabbixError("response");
  }
  if (!isRecord(data)) {
    throw new ZabbixError("response");
  }
  const error = data["error"];
  if (isRecord(error)) {
    throw new ZabbixError("api", [stringField(error, "message"), stringField(error, "data")].filter((part) => part !== "").join(" "));
  }
  if (!("result" in data)) {
    throw new ZabbixError("response");
  }
  return data["result"];
}

// Server
export async function getVersion(serverUrl: string, options: CallOptions = {}): Promise<string> {
  const result = await callApi({ serverUrl, apiToken: "" }, "apiinfo.version", {}, { ...options, anonymous: true });
  if (typeof result !== "string") {
    throw new ZabbixError("response");
  }
  return result;
}

export function majorVersion(version: string): number {
  const major = Number.parseInt(version, 10);
  return Number.isFinite(major) ? major : 0;
}

/** The severity names and colours and the blink period; a role without access to settings.get keeps the defaults. */
export async function getDisplaySettings(connection: Connection, options: CallOptions = {}): Promise<DisplaySettings> {
  let result: unknown = null;
  try {
    result = await callApi(connection, "settings.get", { output: "extend" }, options);
  } catch (error) {
    if (!(error instanceof ZabbixError && error.kind === "api")) {
      throw error;
    }
  }
  return { severityStyles: parseSeveritySettings(result), blinkSeconds: parseBlinkPeriod(isRecord(result) ? result["blink_period"] : undefined) };
}

// Host groups
/** All host groups, also those without hosts of their own, because selecting a parent group covers its nested groups. */
export async function getHostGroups(connection: Connection, options: CallOptions = {}): Promise<HostGroup[]> {
  const result = await callApi(connection, "hostgroup.get", { output: ["groupid", "name"], sortfield: "name" }, options);
  return records(result).map(toHostGroup);
}

function toHostGroup(record: JsonRecord): HostGroup {
  return { groupid: stringField(record, "groupid"), name: stringField(record, "name") };
}

/** Adds the nested groups below each selected group, as the problem view of Zabbix does ("Linux" also covers "Linux/Web"). */
export function withSubgroups(groups: readonly HostGroup[], groupIds: readonly string[]): string[] {
  const selected = new Set(groupIds);
  const prefixes = groups.filter((group) => selected.has(group.groupid)).map((group) => `${group.name}/`);
  const result = groups.filter((group) => selected.has(group.groupid) || prefixes.some((prefix) => group.name.startsWith(prefix)));
  return result.map((group) => group.groupid);
}

// Problems
/**
 * Reads the current problems like the problem view of the Zabbix frontend: problems of disabled triggers, items or
 * hosts and of triggers that depend on another trigger in problem state are left out.
 */
export async function getProblems(connection: Connection, query: ProblemQuery, options: CallOptions = {}): Promise<Problem[]> {
  const groupFilter = await resolveGroupFilter(connection, query, options);
  if (groupFilter === "nothing") {
    return [];
  }
  const textFilter = hasTextFilters(query.textFilters) ? createTextFilter(query.textFilters) : null;
  const problems: Problem[] = [];
  let eventidTill: string | null = null;
  // Problems of hidden triggers and those the text filters leave out are dropped after each page, so keep reading pages until the limit is reached.
  for (;;) {
    const page = records(await callApi(connection, "problem.get", problemParams(query, groupFilter, eventidTill), options));
    if (page.length === 0) {
      break;
    }
    const hostsByTrigger = await getTriggerHosts(connection, [...new Set(page.map((record) => stringField(record, "objectid")))], options);
    for (const record of page) {
      const hosts = hostsByTrigger.get(stringField(record, "objectid"));
      if (hosts === undefined) {
        continue;
      }
      const problem = toProblem(record, hosts);
      if (textFilter === null || textFilter({ name: problem.name, hostNames: hosts.map((host) => host.name), tags: records(record["tags"]).map(toTag) })) {
        problems.push(problem);
      }
    }
    const lastEventid = stringField(page.at(-1) ?? {}, "eventid");
    if (problems.length >= query.limit || page.length < query.limit || !/^\d+$/.test(lastEventid)) {
      break;
    }
    const nextEventidTill = BigInt(lastEventid) - 1n;
    // A server that ignored eventid_till would return the same page again and again.
    if (eventidTill !== null && nextEventidTill >= BigInt(eventidTill)) {
      break;
    }
    eventidTill = String(nextEventidTill);
  }
  return problems.slice(0, query.limit);
}

type GroupFilter = { readonly groupids?: string[]; readonly hostids?: string[] } | "nothing";

async function resolveGroupFilter(connection: Connection, query: ProblemQuery, options: CallOptions): Promise<GroupFilter> {
  if (query.includeGroupIds.length === 0 && query.excludeGroupIds.length === 0) {
    return {};
  }
  const groups = await getHostGroups(connection, options);
  const included = query.includeGroupIds.length > 0 ? withSubgroups(groups, query.includeGroupIds) : null;
  if (included !== null && included.length === 0) {
    return "nothing";
  }
  if (query.excludeGroupIds.length === 0) {
    return { groupids: included ?? [] };
  }
  const excluded = new Set(withSubgroups(groups, query.excludeGroupIds));
  const shownGroupIds = (included ?? groups.map((group) => group.groupid)).filter((groupid) => !excluded.has(groupid));
  if (shownGroupIds.length === 0) {
    return "nothing";
  }
  // A host in a shown and in an excluded group stays hidden, so the filter has to work on hosts.
  const [shownHosts, excludedHosts] = await Promise.all([
    callApi(connection, "host.get", { output: ["hostid"], groupids: shownGroupIds }, options),
    excluded.size > 0 ? callApi(connection, "host.get", { output: ["hostid"], groupids: [...excluded] }, options) : Promise.resolve([]),
  ]);
  const excludedHostIds = new Set(records(excludedHosts).map((host) => stringField(host, "hostid")));
  const hostids = records(shownHosts)
    .map((host) => stringField(host, "hostid"))
    .filter((hostid) => !excludedHostIds.has(hostid));
  return hostids.length > 0 ? { hostids } : "nothing";
}

function problemParams(query: ProblemQuery, groupFilter: Exclude<GroupFilter, "nothing">, eventidTill: string | null): Record<string, unknown> {
  const params: Record<string, unknown> = {
    output: ["eventid", "objectid", "clock", "name", "severity", "acknowledged", "suppressed", "opdata"],
    ...triggerSourceAndObject,
    recent: false,
    severities: query.severities,
    sortfield: ["eventid"],
    sortorder: "DESC",
    limit: query.limit,
    ...groupFilter,
  };
  if (!query.showSuppressed) {
    params["suppressed"] = false;
  }
  if (!query.showSymptoms) {
    params["symptom"] = false;
  }
  if (query.acknowledgement !== "all") {
    params["acknowledged"] = query.acknowledgement === "acknowledged";
  }
  if (hasTagFilters(query.textFilters)) {
    params["selectTags"] = ["tag", "value"];
  }
  if (eventidTill !== null) {
    params["eventid_till"] = eventidTill;
  }
  return params;
}

async function getTriggerHosts(connection: Connection, triggerIds: readonly string[], options: CallOptions): Promise<Map<string, Host[]>> {
  if (triggerIds.length === 0) {
    return new Map();
  }
  const result = await callApi(
    connection,
    "trigger.get",
    { output: ["triggerid"], selectHosts: ["hostid", "name"], triggerids: triggerIds, monitored: true, skipDependent: true },
    options,
  );
  return new Map(records(result).map((trigger) => [stringField(trigger, "triggerid"), records(trigger["hosts"]).map(toHost)]));
}

function toTag(record: JsonRecord): Tag {
  return { tag: stringField(record, "tag"), value: stringField(record, "value") };
}

function toHost(record: JsonRecord): Host {
  return { hostid: stringField(record, "hostid"), name: stringField(record, "name") };
}

function toProblem(record: JsonRecord, hosts: readonly Host[]): Problem {
  return {
    eventid: stringField(record, "eventid"),
    triggerid: stringField(record, "objectid"),
    name: stringField(record, "name"),
    severity: toSeverityLevel(record["severity"], 0),
    clock: numberField(record, "clock"),
    acknowledged: stringField(record, "acknowledged") === "1",
    suppressed: stringField(record, "suppressed") === "1",
    opdata: stringField(record, "opdata"),
    hosts,
  };
}

// Acknowledging
/** Actions of event.acknowledge, combined as bits. */
const acknowledgeAction = 2;
const addMessageAction = 4;

/** Acknowledges a problem like the update dialog of Zabbix, with the message if one was written. */
export async function acknowledgeProblem(connection: Connection, eventid: string, message: string, options: CallOptions = {}): Promise<void> {
  const text = message.trim();
  const params =
    text === "" ? { eventids: [eventid], action: acknowledgeAction } : { eventids: [eventid], action: acknowledgeAction | addMessageAction, message: text };
  await callApi(connection, "event.acknowledge", params, options);
}

// Frontend links
export function eventUrl(serverUrl: string, problem: Pick<Problem, "eventid" | "triggerid">): string {
  const params = new URLSearchParams({ triggerid: problem.triggerid, eventid: problem.eventid });
  return `${serverUrl}/tr_events.php?${params.toString()}`;
}

export function problemViewUrl(serverUrl: string): string {
  return `${serverUrl}/zabbix.php?action=problem.view`;
}

/** The problem view filtered by one host, the same link the host menu of Zabbix uses. */
export function hostProblemsUrl(serverUrl: string, hostid: string): string {
  const params = new URLSearchParams({ action: "problem.view", filter_set: "1", "hostids[]": hostid });
  return `${serverUrl}/zabbix.php?${params.toString()}`;
}
