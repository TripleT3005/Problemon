import type { BadgeCount } from "./settings.ts";
import { type SeverityLevel, severityLevels } from "./severity.ts";
import type { Problem } from "./zabbix.ts";

// Types
export interface ProblemSummary {
  readonly total: number;
  readonly unacknowledged: number;
  /** Number of problems per severity level, index 0 is "Not classified". */
  readonly bySeverity: readonly number[];
  readonly highestSeverity: SeverityLevel | null;
}

// Constants
const maxBadgeNumber = 999;

// Sorting
/** Most severe first, newest first within a severity. */
export function sortProblems(problems: readonly Problem[]): Problem[] {
  return [...problems].sort((left, right) => right.severity - left.severity || right.clock - left.clock || compareIds(right.eventid, left.eventid));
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
    unacknowledged: problems.filter((problem) => !problem.acknowledged).length,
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
/** Problems that were not there at the last check; without an earlier check nothing counts as new. */
export function newProblems(problems: readonly Problem[], knownEventIds: ReadonlySet<string> | null, minimumSeverity: SeverityLevel): Problem[] {
  if (knownEventIds === null) {
    return [];
  }
  return problems.filter((problem) => !knownEventIds.has(problem.eventid) && problem.severity >= minimumSeverity);
}

// Searching
export function matchesSearch(problem: Problem, search: string): boolean {
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const text = [problem.name, problem.opdata, ...problem.hosts.map((host) => host.name)].join(" ").toLocaleLowerCase();
  return words.every((word) => text.includes(word));
}

export function hostNames(problem: Problem): string {
  return problem.hosts.map((host) => host.name).join(", ");
}
