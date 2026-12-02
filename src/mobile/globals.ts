/**
 * What the data folder of the computers takes from Node and the web view lacks (T4060, TEL3): the global `Buffer` (the package
 * `buffer`, as FI) – the phone's `node:fs` and `node:crypto` give bytes as `Buffer` – and the parts of `process` it reads:
 * `pid` (the name of a temporary file, the life marker of the folder) and `env` (no OneDrive folder of Windows here).
 * Imported first by the phone's start, before any module that uses them at load time.
 */
import { Buffer } from 'buffer'

type ProcessLike = { pid?: number; env?: Record<string, string | undefined>; platform?: string }
const g = globalThis as unknown as { Buffer?: unknown; process?: ProcessLike }

g.Buffer ??= Buffer
const proc: ProcessLike = (g.process ??= {})
proc.pid ??= 1
proc.env ??= {}
proc.platform ??= 'ios'

export {}
