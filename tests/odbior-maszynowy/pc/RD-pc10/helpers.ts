// Machine acceptance RD-pc10: a folder like seedAwake's at a pinned clock, plus day files of our own; screenshots at deviceScaleFactor 1.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { dayFileFrom } from '../../../../src/shared/model/plan'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc10')

/** Tue 17.11.2026 12:00 Polish time – a plain working day; next week Mon 23.11 – Sun 29.11. */
export const NOW = Date.parse('2026-11-17T11:00:00Z')
export const TODAY = '2026-11-17'
export const TOMORROW = '2026-11-18'

export async function shot(page: Page, name: string): Promise<string> {
  mkdirSync(SHOTS, { recursive: true })
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path })
  return path
}

export function write(dir: string, rel: string, value: unknown): void {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}

export const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))

export function tmp(prefix: string): string {
  return mkdtempSync(join(tmpdir(), `rd-pc10-${prefix}-`))
}

export function readJson(file: string): Record<string, unknown> | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
  } catch {
    return null
  }
}

export const fileOf = (dir: string, date: string) => dayFileFrom(readJson(join(dir, paths.day(date))) ?? {}, date)
/** Blocks still in the plan (not cancelled). */
export const planned = (dir: string, date: string) => {
  const f = fileOf(dir, date)
  return f.blocks.filter((b) => !f.cancelled.includes(b.id))
}

export function plainDay(dir: string, date: string, blocks: ReadonlyArray<Record<string, unknown>>, extra: Record<string, unknown> = {}): void {
  write(dir, paths.day(date), { schema: 1, date, dayType: 'zwykly', sessions: NO_SESSIONS, blocks, ...extra })
}

export const blk = (id: string, h: number, m = 0, durationMin = 60, extra: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin: h * 60 + m, durationMin, fixed: false, name: id.toUpperCase(), ...extra })

/** The events of a day's logs (every computer's file). */
export function logOf(dir: string, date: string): Array<Record<string, unknown>> {
  const d = join(dir, 'log', date.slice(0, 4), date)
  let names: string[] = []
  try {
    names = readdirSync(d).filter((n) => n.endsWith('.jsonl'))
  } catch {
    return []
  }
  return names.flatMap((n) =>
    readFileSync(join(d, n), 'utf8')
      .split('\n')
      .filter((l) => l.trim())
      .flatMap((l) => {
        try {
          return [JSON.parse(l) as Record<string, unknown>]
        } catch {
          return []
        }
      })
  )
}
