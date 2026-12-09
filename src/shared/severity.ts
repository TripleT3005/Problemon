import { isRecord, stringField } from "./json.ts";

// Types
export type SeverityLevel = 0 | 1 | 2 | 3 | 4 | 5;

export interface SeverityStyle {
  /** Name set on the Zabbix server, empty while it is the Zabbix default and the translated name applies. */
  readonly customName: string;
  readonly color: string;
  readonly textColor: string;
}

// Constants
export const severityLevels: readonly SeverityLevel[] = [0, 1, 2, 3, 4, 5];
export const highestSeverity: SeverityLevel = 5;

const defaultNames = ["Not classified", "Information", "Warning", "Average", "High", "Disaster"];
const defaultColors = ["#97AAB3", "#7499FF", "#FFC859", "#FFA059", "#E97659", "#E45959"];
// Text colours the Zabbix frontend uses on its default severity colours (.na-bg … .disaster-bg).
const defaultTextColors = ["#2A353A", "#00268E", "#734D00", "#733100", "#52190B", "#4B0C0C"];

export const defaultSeverityStyles: readonly SeverityStyle[] = severityLevels.map((level) => ({
  customName: "",
  color: defaultColors[level] ?? "#97AAB3",
  textColor: defaultTextColors[level] ?? "#000000",
}));

// Levels
export function isSeverityLevel(value: unknown): value is SeverityLevel {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= highestSeverity;
}

export function toSeverityLevel(value: unknown, fallback: SeverityLevel): SeverityLevel {
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return isSeverityLevel(number) ? number : fallback;
}

export function severityStyle(styles: readonly SeverityStyle[], level: number): SeverityStyle {
  return styles[level] ?? defaultSeverityStyles[level] ?? (defaultSeverityStyles[0] as SeverityStyle);
}

// Server settings
/** Reads the severity names and colours from a settings.get result; missing or invalid values keep the Zabbix defaults. */
export function parseSeveritySettings(result: unknown): SeverityStyle[] {
  const record = isRecord(result) ? result : {};
  return severityLevels.map((level) => {
    const fallback = severityStyle(defaultSeverityStyles, level);
    const name = stringField(record, `severity_name_${level}`).trim();
    const color = normalizeColor(stringField(record, `severity_color_${level}`)) ?? fallback.color;
    const isDefaultColor = color === fallback.color;
    return {
      customName: name === defaultNames[level] ? "" : name,
      color,
      textColor: isDefaultColor ? fallback.textColor : contrastTextColor(color),
    };
  });
}

export function parseStoredSeverityStyles(value: unknown): SeverityStyle[] {
  if (!Array.isArray(value) || value.length !== severityLevels.length) {
    return [...defaultSeverityStyles];
  }
  return severityLevels.map((level) => {
    const stored: unknown = value[level];
    const fallback = severityStyle(defaultSeverityStyles, level);
    if (!isRecord(stored)) {
      return fallback;
    }
    return {
      customName: stringField(stored, "customName"),
      color: normalizeColor(stringField(stored, "color")) ?? fallback.color,
      textColor: normalizeColor(stringField(stored, "textColor")) ?? fallback.textColor,
    };
  });
}

// Colours
export function normalizeColor(value: string): string | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  return match?.[1] ? `#${match[1].toUpperCase()}` : null;
}

/** Black or white, whichever contrasts more with the background (WCAG relative luminance). */
export function contrastTextColor(background: string): string {
  const hex = normalizeColor(background) ?? "#FFFFFF";
  const channels = [1, 3, 5].map((start) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const [red = 0, green = 0, blue = 0] = channels;
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  const contrastWithBlack = (luminance + 0.05) / 0.05;
  const contrastWithWhite = 1.05 / (luminance + 0.05);
  return contrastWithBlack >= contrastWithWhite ? "#000000" : "#FFFFFF";
}
