// Machine acceptance RD-pc20: shared helpers (screens at deviceScaleFactor 1 – xvfb default).
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { dayFileFrom } from '../../../../src/shared/model/plan'
import { addDays } from '../../../../src/shared/time/zone'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc20')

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
export const tmp = (name: string) => mkdtempSync(join(tmpdir(), `rd-pc20-${name}-`))
export const blocksOf = (dir: string, date: string) => dayFileFrom(readJson(join(dir, paths.day(date))) ?? {}, date).blocks
export const startsOf = (dir: string, date: string) => Object.fromEntries(blocksOf(dir, date).map((b) => [b.id, b.startMin]))
export const mondayOf = (date: string): string => addDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7))

/** Events of today's logs (every computer) whose JSON line contains `needle`. */
export function logEvents(dataDir: string, day: string, needle: string): Json[] {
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
      .filter((l) => l.includes(needle))
      .map((l) => JSON.parse(l) as Json)
  )
}

export const hm = (h: number, m = 0) => h * 60 + m

export async function restPick(page: Page, dir: 'later' | 'earlier', min: number) {
  const why = await page.getByTestId('block-menu-rest').getAttribute('aria-description')
  if (why) throw new Error(`„Przesuń resztę dnia o…” wyłączona: ${why}`)
  await page.getByTestId('block-menu-rest').click()
  await page.getByTestId(`block-menu-rest-${dir}`).click()
  if ([5, 15, 30, 60].includes(min)) await page.getByTestId(`block-menu-rest-${dir}-${min}`).click()
  else {
    await page.getByTestId(`block-menu-rest-${dir}-own`).fill(String(min))
    await page.getByTestId(`block-menu-rest-${dir}-own`).press("Enter")
  }
}

import { defaultTemplates, firstComputerRecords } from '../../../../src/shared/model/defaults'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS, type RulesSettings } from '../../../../src/shared/model/settings'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { RULES_VERSION } from '../../../../src/shared/model/events'

export const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))

/** Like seedAwake, but the ordinary day's type fields given whole (bedtime, maximum) and any shared settings on top. */
export function seedWith(dir: string, blocks: ReadonlyArray<Record<string, unknown>>, zwykly: Partial<RulesSettings['dayTypes']['zwykly']>, extra: Partial<RulesSettings> = {}, at = Date.now()) {
  const today = logicalDayOf(at)
  const settings = { ...DEFAULT_SETTINGS, ...extra, dayTypes: { ...DEFAULT_SETTINGS.dayTypes, zwykly: { ...DEFAULT_SETTINGS.dayTypes.zwykly, ...zwykly } } }
  const records = firstComputerRecords(
    { settings, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} },
    at,
    'seed'
  )
  for (const r of records) write(dir, r.rel, r.value)
  write(dir, paths.day(today), { schema: 1, date: today, dayType: 'zwykly', wakeMin: 4 * 60, sessions: NO_SESSIONS, blocks })
  write(dir, paths.day(addDays(today, 1)), { schema: 1, date: addDays(today, 1), dayType: 'zwykly', wakeMin: 12 * 60, sessions: NO_SESSIONS })
  return { today }
}

/** Writes today's log of computer „seed” with the events given (as the timer writes them). */
export function seedLog(dir: string, day: string, events: ReadonlyArray<Record<string, unknown>>): void {
  mkdirSync(join(dir, paths.logDir(day)), { recursive: true })
  const lines = events.map((e, n) => {
    const t = (e.at as number) ?? Date.now()
    return JSON.stringify({ id: `seed-${n}`, c: 'seed', n, t, l: t, v: RULES_VERSION, day, ...e })
  })
  writeFileSync(join(dir, paths.log(day, 'seed')), lines.join('\n') + '\n')
}
export const startEv = (block: string, at: number, categoryId = 'inne', durationMin = 30, bg = false) => ({
  dom: 'timer',
  k: 'block.start',
  block,
  at,
  bg,
  planned: { categoryId, variantId: null, durationMin, tag: null, fixed: false },
  confirmUntil: null,
  how: 'click'
})
