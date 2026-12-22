// Helpers of batch RD-pc03 (machine acceptance): a seeded data folder like tests/e2e/screens.spec.ts `seed`, screenshots.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Page } from '@playwright/test'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords } from '../../../../src/shared/model/defaults'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'

export const SHOTS = 'test-results/odbior-maszynowy/RD-pc03'

export async function shot(page: Page, name: string): Promise<string> {
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path })
  return path
}

export const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))

export function writeJson(dir: string, rel: string, value: unknown): void {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}

/** A folder like screens.spec `seed`: today ordinary, a late block at 03:00; yesterday one block; a queued request of „Mama”. */
export function seed(dir: string, at: number, o: { sessions?: boolean; blocks?: unknown[] } = {}): string {
  const today = logicalDayOf(at)
  const records = firstComputerRecords(
    { settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [{ id: 'mama', name: 'Mama', archived: false }], templates: defaultTemplates(), lectures: [], days: {} },
    at,
    'seed'
  )
  for (const r of records) writeJson(dir, r.rel, r.value)
  writeJson(dir, `days/${today.slice(0, 4)}/${today}.json`, {
    schema: 1,
    date: today,
    dayType: 'zwykly',
    ...(o.sessions === false ? { sessions: NO_SESSIONS } : {}),
    blocks: o.blocks ?? [{ id: 'late', categoryId: 'inne', startMin: 27 * 60, durationMin: 30, fixed: false }]
  })
  const yesterday = addDays(today, -1)
  writeJson(dir, `days/${yesterday.slice(0, 4)}/${yesterday}.json`, { schema: 1, date: yesterday, blocks: [{ id: 'past', categoryId: 'inne', startMin: 10 * 60, durationMin: 30, fixed: false }] })
  writeJson(dir, 'requests/r1.json', { schema: 1, id: 'r1', person: 'mama', estimateMin: 20, note: 'zakupy', createdAt: at, state: 'queued', day: null, block: null })
  return today
}

export const tmp = (p: string): string => mkdtempSync(join(tmpdir(), p))
