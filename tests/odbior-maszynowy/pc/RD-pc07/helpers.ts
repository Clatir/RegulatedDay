// Machine acceptance RD-pc07: a folder like the wizard's plus records of our own; screenshots at deviceScaleFactor 1.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords } from '../../../../src/shared/model/defaults'
import type { Template } from '../../../../src/shared/model/plan'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc07')

/** Tue 22.12.2026 12:00 Polish time – a plain working day; tomorrow Wed 23.12. */
export const NOW = Date.parse('2026-12-22T11:00:00Z')
export const TODAY = '2026-12-22'
export const TOMORROW = '2026-12-23'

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

/** A folder like the wizard's (templates – default or given), with day files of our own. */
export function seedFolder(prefix: string, o: { days?: Record<string, Record<string, unknown>>; templates?: (t: Template[]) => Template[] } = {}): string {
  const dir = mkdtempSync(join(tmpdir(), `rd-pc07-${prefix}-`))
  const templates = o.templates ? o.templates(defaultTemplates()) : defaultTemplates()
  const records = firstComputerRecords(
    { settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates, lectures: [], days: {} },
    NOW,
    'seed'
  )
  for (const r of records) write(dir, r.rel, r.value)
  for (const [date, v] of Object.entries(o.days ?? {})) write(dir, dayRel(date), { schema: 1, date, ...v })
  return dir
}

export const readJson = <T = Record<string, unknown>>(dir: string, rel: string): T => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as T

/** The attachment records of the data folder. */
export function attachmentRecords(dir: string): Array<{ id: string; name: string; owner: Record<string, unknown>; removedAt: number | null; file?: { fileName: string } }> {
  try {
    return readdirSync(join(dir, 'attachments'))
      .filter((n) => n.endsWith('.json'))
      .map((n) => JSON.parse(readFileSync(join(dir, 'attachments', n), 'utf8')))
  } catch {
    return []
  }
}
