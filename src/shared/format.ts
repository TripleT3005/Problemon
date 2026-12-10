// Types
export type DurationUnit = "day" | "hour" | "minute" | "second";
export type FormatUnit = (unit: DurationUnit, count: number) => string;

// Constants
const units: readonly (readonly [DurationUnit, number])[] = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
  ["second", 1],
];
const shownUnits = 3;
const timeFormats = {
  time: { hour: "2-digit", minute: "2-digit", second: "2-digit" },
  dateAndTime: { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" },
  // What Date.toLocaleString shows without options.
  full: { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

// State
/** Creating a formatter takes far longer than using it, and the popup formats every row again on each key of the search. */
const formatters = new Map<string, Intl.DateTimeFormat>();

// Durations
/** Like the duration column of Zabbix: the three largest units starting at the first one that is not zero, for example "2d 4h 13m". */
export function formatDuration(totalSeconds: number, formatUnit: FormatUnit): string {
  let rest = Math.max(0, Math.floor(totalSeconds));
  const counts = units.map(([unit, seconds]) => {
    const count = Math.floor(rest / seconds);
    rest -= count * seconds;
    return [unit, count] as const;
  });
  const first = counts.findIndex(([, count]) => count > 0);
  if (first < 0) {
    return formatUnit("second", 0);
  }
  return counts
    .slice(first, first + shownUnits)
    .filter(([, count]) => count > 0)
    .map(([unit, count]) => formatUnit(unit, count))
    .join(" ");
}

// Times
/** Time of day for today, otherwise date and time, in the order the language uses. */
export function formatTime(epochSeconds: number, language: string, now: Date = new Date()): string {
  const date = new Date(epochSeconds * 1000);
  return formatter(language, date.toDateString() === now.toDateString() ? "time" : "dateAndTime").format(date);
}

/** Date and time with seconds, as the language shows them by default. */
export function formatFullTime(epochSeconds: number, language: string): string {
  return formatter(language, "full").format(new Date(epochSeconds * 1000));
}

function formatter(language: string, format: keyof typeof timeFormats): Intl.DateTimeFormat {
  const key = `${language} ${format}`;
  let result = formatters.get(key);
  if (result === undefined) {
    result = new Intl.DateTimeFormat(language, timeFormats[format]);
    formatters.set(key, result);
  }
  return result;
}
