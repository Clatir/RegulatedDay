// Machine acceptance RD-pc06: a folder like the wizard's plus days of our own; screenshots at deviceScaleFactor 1.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords } from '../../../../src/shared/model/defaults'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc06')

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

/** A folder like the wizard's (default templates, categories), with day files of our own. */
export function seedFolder(prefix: string, days: Record<string, Record<string, unknown>> = {}, opts: { people?: Array<{ id: string; name: string; archived?: boolean }> } = {}): string {
  const dir = mkdtempSync(join(tmpdir(), `rd-pc06-${prefix}-`))
  const records = firstComputerRecords(
    { settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: (opts.people ?? []) as never, templates: defaultTemplates(), lectures: [], days: {} },
    Date.now(),
    'seed'
  )
  for (const r of records) write(dir, r.rel, r.value)
  for (const [date, v] of Object.entries(days)) write(dir, dayRel(date), { schema: 1, date, ...v })
  return dir
}

export const readJson = <T = Record<string, unknown>>(dir: string, rel: string): T => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as T

export function blocksOf(dir: string, date: string): Array<Record<string, unknown> & { id: string }> {
  const b = readJson<{ blocks?: unknown }>(dir, dayRel(date)).blocks
  return (Array.isArray(b) ? b : Object.values((b ?? {}) as object)) as Array<Record<string, unknown> & { id: string }>
}
