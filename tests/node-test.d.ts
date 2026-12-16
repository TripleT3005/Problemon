// The parts of the Node.js modules the tests and scripts/package.ts use, so that no type package is needed.

declare module "node:test" {
  export function describe(name: string, fn: () => void): void;
  export function test(name: string, fn: () => void | Promise<void>): void;
}

declare module "node:assert/strict" {
  const assert: {
    equal(actual: unknown, expected: unknown, message?: string): void;
    notEqual(actual: unknown, expected: unknown, message?: string): void;
    deepEqual(actual: unknown, expected: unknown, message?: string): void;
    ok(value: unknown, message?: string): asserts value;
    match(value: string, pattern: RegExp, message?: string): void;
    doesNotMatch(value: string, pattern: RegExp, message?: string): void;
    rejects(promise: Promise<unknown>, expected?: (error: unknown) => boolean): Promise<void>;
  };
  export default assert;
}

declare module "node:fs" {
  export function readFileSync(path: string | URL, encoding: "utf8"): string;
  export function readdirSync(path: string | URL, options?: { readonly recursive: true }): string[];
  export function existsSync(path: string | URL): boolean;
  export function writeFileSync(path: string | URL, data: string): void;
  export function cpSync(source: string, destination: string, options?: { readonly recursive: true }): void;
  export function mkdirSync(path: string, options?: { readonly recursive: true }): void;
  export function mkdtempSync(prefix: string): string;
  export function rmSync(path: string, options?: { readonly recursive: true; readonly force: true }): void;
}

declare module "node:os" {
  export function tmpdir(): string;
}

declare module "node:path" {
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
}

declare module "node:url" {
  export function fileURLToPath(url: string | URL): string;
}

declare const process: {
  readonly argv: readonly string[];
  exitCode: number | undefined;
};
