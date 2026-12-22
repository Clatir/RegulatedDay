// Machine acceptance RD-pc14: shared helpers (screens at deviceScaleFactor 1 – xvfb default).
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { dayFileFrom } from '../../../../src/shared/model/plan'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords } from '../../../../src/shared/model/defaults'
import { addDays } from '../../../../src/shared/time/zone'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc14')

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
export const tmp = (name: string) => mkdtempSync(join(tmpdir(), `rd-pc14-${name}-`))
export const fileOf = (dir: string, date: string) => dayFileFrom(readJson(join(dir, paths.day(date))) ?? {}, date)
export const blocksOf = (dir: string, date: string) => fileOf(dir, date).blocks
export const planOf = (dir: string, date: string) => {
  const f = fileOf(dir, date)
  return f.blocks.filter((b) => !f.cancelled.includes(b.id)).map((b) => ({ id: b.id, startMin: b.startMin, durationMin: b.durationMin }))
}
export const mondayOf = (date: string): string => addDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7))
export const hm = (h: number, m = 0) => h * 60 + m
export const dotted = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`

/** The records of requests/ (tasks and requests) in the folder now. */
export const records = (dir: string): Json[] => {
  try {
    return readdirSync(join(dir, 'requests'))
      .filter((n) => n.endsWith('.json'))
      .map((n) => readJson(join(dir, 'requests', n)))
      .filter((r): r is Json => r != null)
  } catch {
    return []
  }
}
export const putRecord = (dir: string, raw: Json): void => {
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', `${raw.id as string}.json`), JSON.stringify(raw))
}

/** A folder like the wizard's (category-tree.spec), today with a block of its own at 10:00 in „Inne obowiązki”. */
export function seedTree(dir: string, today: string): void {
  const records = firstComputerRecords(
    { settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} },
    Date.now(),
    'seed'
  )
  for (const r of records) write(dir, r.rel, r.value)
  write(dir, paths.day(today), { schema: 1, date: today, blocks: [{ id: 'w1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, note: '' }] })
}
