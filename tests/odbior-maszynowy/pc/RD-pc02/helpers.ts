// Machine acceptance RD-pc02 – shared seeding (adapted from tests/e2e/screens.spec.ts `seed`).
import { mkdirSync, writeFileSync, readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Page } from '@playwright/test'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords } from '../../../../src/shared/model/defaults'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'

export const SHOTS = 'test-results/odbior-maszynowy/RD-pc02'

export async function shot(page: Page, name: string): Promise<string> {
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path })
  return path
}

export const PEOPLE = [
  { id: 'mama', name: 'Mama', archived: false },
  { id: 'ola', name: 'Ola', archived: false },
  { id: 'kuba', name: 'Kuba', archived: false },
  { id: 'ania', name: 'Ania', archived: false }
]

export interface Block {
  id: string
  categoryId: string
  startMin: number | null
  durationMin: number
  fixed: boolean
  anchor?: string
  origin?: string
}

/** A data folder like the wizard's: today an ordinary day without sessions with the given blocks; yesterday one block. */
export function seed(at: number, o: { blocks?: Block[]; people?: typeof PEOPLE; ritualFrom?: string; yesterdayBlocks?: Block[]; request?: boolean } = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc02-'))
  const today = logicalDayOf(at)
  const records = firstComputerRecords(
    { settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: o.people ?? PEOPLE, templates: defaultTemplates(), lectures: [], days: {} },
    at,
    'seed'
  )
  for (const r of records) {
    mkdirSync(dirname(join(dir, r.rel)), { recursive: true })
    writeFileSync(join(dir, r.rel), JSON.stringify(r.value, null, 2))
  }
  const day = {
    schema: 1,
    date: today,
    dayType: 'zwykly',
    sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])),
    blocks: o.blocks ?? [{ id: 'late', categoryId: 'inne', startMin: 27 * 60, durationMin: 30, fixed: false }]
  }
  mkdirSync(join(dir, 'days', today.slice(0, 4)), { recursive: true })
  writeFileSync(join(dir, 'days', today.slice(0, 4), `${today}.json`), JSON.stringify(day))
  const yesterday = addDays(today, -1)
  mkdirSync(join(dir, 'days', yesterday.slice(0, 4)), { recursive: true })
  writeFileSync(
    join(dir, 'days', yesterday.slice(0, 4), `${yesterday}.json`),
    JSON.stringify({ schema: 1, date: yesterday, blocks: o.yesterdayBlocks ?? [{ id: 'past', categoryId: 'inne', startMin: 10 * 60, durationMin: 30, fixed: false }] })
  )
  if (o.request !== false) {
    mkdirSync(join(dir, 'requests'), { recursive: true })
    writeFileSync(join(dir, 'requests', 'r1.json'), JSON.stringify({ schema: 1, id: 'r1', person: 'mama', estimateMin: 20, note: 'zakupy', createdAt: at, state: 'queued', day: null, block: null }))
  }
  if (o.ritualFrom) {
    const rdFile = join(dir, 'rd.json')
    writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: o.ritualFrom }, null, 2))
  }
  return dir
}
