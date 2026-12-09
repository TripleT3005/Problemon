import { isRecord } from "./json.ts";

// Messages
export const refreshMessage = { type: "refresh" } as const;

export function isRefreshMessage(value: unknown): boolean {
  return isRecord(value) && value["type"] === refreshMessage.type;
}
