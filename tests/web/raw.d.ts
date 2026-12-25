// The web tests run in Node but the project is typed without its types: only what a test reads source files with (and, `day-refresh`, the temporary
// folder of the real hub).
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string
  export function readdirSync(path: string): string[]
  export function writeFileSync(path: string, text: string): void
  export function statSync(path: string): { isDirectory(): boolean }
  export function mkdirSync(path: string, o?: { recursive?: boolean }): void
  export function mkdtempSync(prefix: string): string
  export function cpSync(from: string, to: string, o?: { recursive?: boolean }): void
  export function rmSync(path: string, o?: { recursive?: boolean; force?: boolean }): void
}
declare module 'node:os' {
  export function tmpdir(): string
}
declare module 'node:path' {
  export function join(...parts: string[]): string
  export function dirname(path: string): string
}
