import type { BadgeCount, ProblemOrder } from "./settings.ts";
import { type SeverityLevel, severityLevels } from "./severity.ts";
import type { Problem } from "./zabbix.ts";

// Types
export interface ProblemSummary {
  readonly total: number;
  /** Number of problems per severity level, index 0 is "Not classified". */
  readonly bySeverity: readonly number[];
  readonly highestSeverity: SeverityLevel | null;
}

// Constants
const maxBadgeNumber = 999;
/** One for all comparisons, because creating it takes much longer than comparing. */
const hostCollator = new Intl.Collator(undefined, { numeric: true });

// Sorting
type Comparison = (left: Problem, right: Problem) => number;

const byNewest: Comparison = (left, right) => right.clock - left.clock || compareIds(right.eventid, left.eventid);

const comparisons: Readonly<Record<ProblemOrder, Comparison>> = {
  newest: byNewest,
  oldest: (left, right) => byNewest(right, left),
  severity: (left, right) => right.severity - left.severity || byNewest(left, right),
  host: (left, right) => hostCollator.compare(hostNames(left), hostNames(right)) || byNewest(left, right),
};

/** Problems with the same severity or host are sorted from the newest to the oldest. */
export function sortProblems(problems: readonly Problem[], order: ProblemOrder): Problem[] {
  return [...problems].sort(comparisons[order]);
}

function compareIds(left: string, right: string): number {
  return left.length - right.length || left.localeCompare(right);
}

// Summary
export function summarize(problems: readonly Problem[]): ProblemSummary {
  const bySeverity = severityLevels.map((level) => problems.filter((problem) => problem.severity === level).length);
  const highest = [...severityLevels].reverse().find((level) => (bySeverity[level] ?? 0) > 0) ?? null;
  return {
    total: problems.length,
    bySeverity,
    highestSeverity: highest,
  };
}

export function badgeProblems(problems: readonly Problem[], badgeCount: BadgeCount, minimumSeverity: SeverityLevel): Problem[] {
  return problems.filter((problem) => problem.severity >= minimumSeverity && (badgeCount === "all" || !problem.acknowledged));
}

export function badgeText(count: number): string {
  if (count <= 0) {
    return "";
  }
  return count > maxBadgeNumber ? `${maxBadgeNumber}+` : String(count);
}

// Changes
/**
 * Problems that were not there at the last check; without an earlier check nothing counts as new. A list that had
 * reached the limit left out older problems, so those that move up into it are not new either.
 */
export function newProblems(problems: readonly Problem[], knownEventIds: readonly string[] | null, limit: number): Problem[] {
  if (knownEventIds === null) {
    return [];
  }
  const known = new Set(knownEventIds);
  const oldestKnownId = knownEventIds.length >= limit ? [...knownEventIds].sort(compareIds)[0] : undefined;
  return problems.filter((problem) => !known.has(problem.eventid) && (oldestKnownId === undefined || compareIds(problem.eventid, oldestKnownId) > 0));
}

// Searching
/** Operational data that the list does not show is not searched either, as nobody could see why a problem matches. */
export function matchesSearch(problem: Problem, search: string, withOperationalData: boolean): boolean {
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const text = [problem.name, ...(withOperationalData ? [problem.opdata] : []), ...problem.hosts.map((host) => host.name)].join(" ").toLocaleLowerCase();
  return words.every((word) => text.includes(word));
}

export function hostNames(problem: Problem): string {
  return problem.hosts.map((host) => host.name).join(", ");
}
