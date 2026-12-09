import type { Problem } from "./zabbix.ts";

// Constants
/** The default of Zabbix for the blink period under Administration → General → Trigger displaying options. */
export const defaultBlinkSeconds = 120;
/** Zabbix accepts at most one day. */
const maxBlinkSeconds = 86_400;
const unitSeconds: Readonly<Record<string, number>> = { s: 1, m: 60, h: 3_600, d: 86_400, w: 604_800 };

// Blink period
/** Reads the blink period from settings.get, a number of seconds with an optional suffix such as "2m"; invalid values keep the default. */
export function parseBlinkPeriod(value: unknown): number {
  const match = typeof value === "string" ? /^(\d+)([smhdw]?)$/.exec(value.trim()) : null;
  if (match === null) {
    return defaultBlinkSeconds;
  }
  const seconds = Number(match[1]) * (unitSeconds[match[2] || "s"] ?? 1);
  return Math.min(seconds, maxBlinkSeconds);
}

// Blinking
/** Seconds a problem still blinks after its start, like in the frontend of Zabbix; 0 once the blink period is over. */
export function blinkSecondsLeft(problem: Pick<Problem, "clock">, nowSeconds: number, blinkSeconds: number): number {
  return Math.max(0, problem.clock + blinkSeconds - nowSeconds);
}
