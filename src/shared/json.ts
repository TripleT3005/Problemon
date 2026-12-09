// Types
export type JsonRecord = Readonly<Record<string, unknown>>;

// Guards
export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function records(value: unknown): JsonRecord[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

// Fields
export function stringField(record: JsonRecord, key: string): string {
  const value = record[key];
  if (typeof value === "string") {
    return value;
  }
  return typeof value === "number" ? String(value) : "";
}

export function numberField(record: JsonRecord, key: string): number {
  const value = Number(record[key]);
  return Number.isFinite(value) ? value : 0;
}

export function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}
