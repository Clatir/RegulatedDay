// Machine acceptance RD-pc15: shared helpers (screens at deviceScaleFactor 1 – xvfb default).
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { dayFileFrom } from '../../../../src/shared/model/plan'
import { addDays } from '../../../../src/shared/time/zone'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc15')

export async function shot(page: Page, name: string): Promise<string> {
  mkdirSync(SHOTS, { recursive: true })
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path })
  return path
}

type Json = Record<string, unknown>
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
export const tmp = (name: string) => mkdtempSync(join(tmpdir(), `rd-pc15-${name}-`))
export const fileOf = (dir: string, date: string) => dayFileFrom(readJson(join(dir, paths.day(date))) ?? {}, date)
/** The blocks of a day's file still in the plan, with their hours. */
export const planOf = (dir: string, date: string) => {
  const f = fileOf(dir, date)
  return f.blocks.filter((b) => !f.cancelled.includes(b.id)).map((b) => ({ id: b.id, startMin: b.startMin }))
}
export const mondayOf = (date: string): string => addDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7))
export const block = (id: string, startMin: number, durationMin: number, name: string, extra: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, name, ...extra })
export const dotted = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`

/** Events of a day's logs (every computer) whose JSON line contains `needle`. */
export function logEvents(dataDir: string, day: string, needle = ''): Json[] {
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
      .filter((l) => l.trim() && l.includes(needle))
      .map((l) => JSON.parse(l) as Json)
  )
}

/** A Polish wall-clock instant (CET, winter – UTC+1) as ms. */
export const plAt = (iso: string, hh: number, mm = 0) => Date.parse(`${iso}T${String(hh - 1).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`)

/** Keys outside any text field. */
export async function key(page: Page, k: string) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press(k)
}
