// Errors
/** The message of a caught error; anything can be thrown, not only an Error. */
export function errorDetail(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
