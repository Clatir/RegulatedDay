// Machine acceptance RD-pc28: folders at a pinned clock, screenshots at deviceScaleFactor 1, readers of day files and logs.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { defaultTemplates, firstComputerRecords } from '../../../../src/shared/model/defaults'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS, type RulesSettings } from '../../../../src/shared/model/settings'
import type { Template } from '../../../../src/shared/model/plan'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc28')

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
  return mkdtempSync(join(tmpdir(), `rd-pc28-${prefix}-`))
}

export function readJson(file: string): Record<string, unknown> | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
  } catch {
    return null
  }
}

/** The records of a first computer: settings (+ extra), default templates (+ extra), no people. */
export function seedRecords(dir: string, at: number, o: { settings?: Partial<RulesSettings>; templates?: Template[]; people?: Array<{ id: string; name: string; archived: boolean }> } = {}): void {
  const settings = { ...DEFAULT_SETTINGS, ...(o.settings ?? {}) }
  const records = firstComputerRecords(
    { settings, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: o.people ?? [], templates: [...defaultTemplates(), ...(o.templates ?? [])], lectures: [], days: {} },
    at,
    'seed'
  )
  for (const r of records) write(dir, r.rel, r.value)
}

export const dayPath = (dir: string, date: string) => join(dir, paths.day(date))
export const dayRaw = (dir: string, date: string) => readJson(dayPath(dir, date))

/** The events of a day's logs (every computer's file). */
export function logOf(dir: string, date: string): Array<Record<string, unknown>> {
  const d = join(dir, 'log', date.slice(0, 4), date)
  if (!existsSync(d)) return []
  return readdirSync(d)
    .filter((n) => n.endsWith('.jsonl'))
    .flatMap((n) =>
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
