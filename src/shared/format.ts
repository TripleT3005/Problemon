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
  const sameDay = date.toDateString() === now.toDateString();
  const options: Intl.DateTimeFormatOptions = sameDay
    ? { hour: "2-digit", minute: "2-digit", second: "2-digit" }
    : { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" };
  return new Intl.DateTimeFormat(language, options).format(date);
}
