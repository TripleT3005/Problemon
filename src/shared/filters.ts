import { stringArray } from "./json.ts";

// Types
/** Patterns with * as a wildcard; a problem has to match one pattern of each list to show and none of each list to hide. */
export interface TextFilters {
  readonly includeHosts: readonly string[];
  readonly excludeHosts: readonly string[];
  readonly includeProblems: readonly string[];
  readonly excludeProblems: readonly string[];
  readonly includeTags: readonly string[];
  readonly excludeTags: readonly string[];
}

export interface Tag {
  readonly tag: string;
  readonly value: string;
}

export interface FilterSubject {
  readonly name: string;
  readonly hostNames: readonly string[];
  readonly tags: readonly Tag[];
}

type Matcher<T> = (value: T) => boolean;

// Constants
export const textFilterKeys = ["includeHosts", "excludeHosts", "includeProblems", "excludeProblems", "includeTags", "excludeTags"] as const;

/** Enough for any sensible list; the limits keep a pasted text from making every check slow. */
const maxPatterns = 100;
const maxPatternLength = 200;

// Patterns
/** The patterns trimmed, without empty ones and duplicates. */
export function normalizePatterns(value: unknown): string[] {
  const patterns = stringArray(value)
    .map((item) => item.trim())
    .filter((item) => item !== "" && item.length <= maxPatternLength);
  return [...new Set(patterns)].slice(0, maxPatterns);
}

/** One pattern per line, as typed into the settings. */
export function patternLines(text: string): string[] {
  return normalizePatterns(text.split(/\r?\n/));
}

/**
 * The whole text has to match; * stands for any text and upper and lower case are the same.
 * The parts between the stars are looked up one after another, each as early as possible, which takes linear time; a
 * regular expression with several stars can backtrack for minutes on a long text that does not match.
 */
export function wildcardMatcher(pattern: string): Matcher<string> {
  const parts = pattern.toLowerCase().split("*");
  const first = parts[0] ?? "";
  if (parts.length === 1) {
    return (value) => value.toLowerCase() === first;
  }
  const last = parts.at(-1) ?? "";
  const middle = parts.slice(1, -1).filter((part) => part !== "");
  return (value) => {
    const text = value.toLowerCase();
    const end = text.length - last.length;
    if (end < first.length || !text.startsWith(first) || !text.endsWith(last)) {
      return false;
    }
    let position = first.length;
    for (const part of middle) {
      const found = text.indexOf(part, position);
      if (found < 0 || found + part.length > end) {
        return false;
      }
      position = found + part.length;
    }
    return true;
  };
}

/** "name" matches a tag with any value, "name:value" also the value; Zabbix shows tags the same way. */
export function tagMatcher(pattern: string): Matcher<Tag> {
  const separator = pattern.indexOf(":");
  const name = wildcardMatcher(separator < 0 ? pattern : pattern.slice(0, separator).trim());
  const value = separator < 0 ? null : wildcardMatcher(pattern.slice(separator + 1).trim());
  return (tag) => name(tag.tag) && (value === null || value(tag.value));
}

// Filtering
export function hasTextFilters(filters: TextFilters): boolean {
  return textFilterKeys.some((key) => filters[key].length > 0);
}

export function hasTagFilters(filters: TextFilters): boolean {
  return filters.includeTags.length > 0 || filters.excludeTags.length > 0;
}

export function createTextFilter(filters: TextFilters): Matcher<FilterSubject> {
  const hosts = listFilter(filters.includeHosts, filters.excludeHosts, wildcardMatcher);
  const names = listFilter(filters.includeProblems, filters.excludeProblems, wildcardMatcher);
  const tags = listFilter(filters.includeTags, filters.excludeTags, tagMatcher);
  return (subject) => hosts(subject.hostNames) && names([subject.name]) && tags(subject.tags);
}

function listFilter<T>(include: readonly string[], exclude: readonly string[], create: (pattern: string) => Matcher<T>): Matcher<readonly T[]> {
  const shown = include.map(create);
  const hidden = exclude.map(create);
  return (values) =>
    (shown.length === 0 || values.some((value) => shown.some((matches) => matches(value)))) &&
    !values.some((value) => hidden.some((matches) => matches(value)));
}
