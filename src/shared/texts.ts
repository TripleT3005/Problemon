import { formatDuration } from "./format.ts";
import { t } from "./i18n.ts";
import { type SeverityStyle, severityStyle } from "./severity.ts";
import type { StateError } from "./storage.ts";

// Severities
export function severityName(styles: readonly SeverityStyle[], level: number): string {
  const custom = severityStyle(styles, level).customName;
  return custom === "" ? t(`severity.${level}`) : custom;
}

// Durations
export function durationText(seconds: number): string {
  return formatDuration(seconds, (unit, count) => t(`duration.${unit}`, { count }));
}

// Errors
export function errorText(error: StateError): string {
  return t(`error.${error.kind}`, { detail: error.detail });
}
