// Machine acceptance RD-pc08: data folders like the wizard's with days of our own, a check-in in today's log, screenshots at deviceScaleFactor 1.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords } from '../../../../src/shared/model/defaults'
import { logicalDayOf, placeLogical } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc08')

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

export const dayRel = (date: string) => `days/${date.slice(0, 4)}/${date}.json`
export const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
export const plusDays = (date: string, n: number) => addDays(date, n)

/**
 * A folder like the wizard's at the instant `at` (the app's clock): today an ordinary day without sessions, wake 04:00, bedtime 03:59;
 * `days` – day files of our own (date → fields), `checkin` – a check-in at 07:00 of today in the log.
 */
export function seedFolder(prefix: string, at: number, o: { days?: Record<string, Record<string, unknown>>; checkin?: boolean; extra?: (dir: string) => void } = {}): { dir: string; today: string } {
  const dir = mkdtempSync(join(tmpdir(), `rd-pc08-${prefix}-`))
  const today = logicalDayOf(at)
  const zwykly = { ...DEFAULT_SETTINGS.dayTypes.zwykly, bedtimeMin: 27 * 60 + 59 }
  const settings = { ...DEFAULT_SETTINGS, dayTypes: { ...DEFAULT_SETTINGS.dayTypes, zwykly } }
  const records = firstComputerRecords({ settings, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} }, at, 'seed')
  for (const r of records) write(dir, r.rel, r.value)
  const days = { [today]: { dayType: 'zwykly', wakeMin: 4 * 60, sessions: NO_SESSIONS, blocks: [] }, ...(o.days ?? {}) }
  for (const [date, v] of Object.entries(days)) write(dir, dayRel(date), { schema: 1, date, ...v })
  if (o.checkin) {
    const t = placeLogical(today, 7 * 60)
    const line = { id: 'seed-checkin', c: 'seed', n: 0, t, l: t, v: 1, day: today, dom: 'energy', k: 'energy.checkin', at: t, answers: { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] } }
    mkdirSync(join(dir, 'log', today.slice(0, 4), today), { recursive: true })
    writeFileSync(join(dir, 'log', today.slice(0, 4), today, 'seed.jsonl'), JSON.stringify(line) + '\n')
  }
  o.extra?.(dir)
  return { dir, today }
}

export const readJson = <T = Record<string, unknown>>(dir: string, rel: string): T => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as T

export function blocksOf(dir: string, date: string): Array<Record<string, unknown> & { id: string }> {
  const b = readJson<{ blocks?: unknown }>(dir, dayRel(date)).blocks
  return (Array.isArray(b) ? b : Object.values((b ?? {}) as object)) as Array<Record<string, unknown> & { id: string }>
}

export const blk = (id: string, startMin: number, durationMin: number, categoryId: string, extra: Record<string, unknown> = {}) => ({ id, categoryId, startMin, durationMin, fixed: false, ...extra })
