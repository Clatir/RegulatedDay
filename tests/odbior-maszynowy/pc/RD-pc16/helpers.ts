// Machine acceptance RD-pc16: shared helpers (screens at deviceScaleFactor 1 – xvfb default).
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { dayFileFrom } from '../../../../src/shared/model/plan'
import { addDays } from '../../../../src/shared/time/zone'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc16')

export async function shot(page: Page, name: string): Promise<string> {
  mkdirSync(SHOTS, { recursive: true })
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path })
  return path
}

export type Json = Record<string, unknown>
export const readJson = (file: string): Json | null => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Json
  } catch {
    return null
  }
}
export const write = (dir: string, rel: string, value: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}
export const tmp = (name: string) => mkdtempSync(join(tmpdir(), `rd-pc16-${name}-`))
export const rawDay = (dir: string, date: string) => readJson(join(dir, paths.day(date))) ?? {}
export const blocksOf = (dir: string, date: string) => dayFileFrom(rawDay(dir, date), date).blocks
export const startsOf = (dir: string, date: string) => Object.fromEntries(blocksOf(dir, date).map((b) => [b.id, b.startMin]))
export const mondayOf = (date: string): string => addDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7))
export const hm = (h: number, m = 0) => h * 60 + m

/** Today's events (every computer) as parsed JSON lines. */
export function events(dataDir: string, day: string): Json[] {
  const dir = join(dataDir, 'log', day.slice(0, 4), day)
  let names: string[] = []
  try {
    names = readdirSync(dir).filter((n) => n.endsWith('.jsonl'))
  } catch {
    return []
  }
  return names.flatMap((n) =>
    readFileSync(join(dir, n), 'utf8')
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l) as Json)
  )
}

/** rd.json with the ritual's first day set (the ritual is due only from it). */
export function ritualFrom(dataDir: string, date: string): void {
  const f = join(dataDir, 'rd.json')
  writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), ritualFrom: date }, null, 2))
}
