// Machine acceptance RD-pc11: a data folder like the wizard's (seedAwake at a pinned clock), files of our own; screenshots at deviceScaleFactor 1.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc11')

/** Tue 12.01.2027 12:00 Polish time – a plain working day (no holiday near); tomorrow Wed 13.01. */
export const NOW = Date.parse('2027-01-12T11:00:00Z')
export const TODAY = '2027-01-12'
export const TOMORROW = '2027-01-13'
export const at = (date: string, hh: number, mm = 0) => Date.parse(`${date}T${String(hh - 1).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`)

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

export const readJson = <T = Record<string, unknown>>(dir: string, rel: string): T => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as T

export const tmp = (prefix: string) => mkdtempSync(join(tmpdir(), `rd-pc11-${prefix}-`))

export type Costs = { head: number; emotions: number; senses: number; body: number }
export const c = (head: number, emotions: number, senses: number, body: number): Costs => ({ head, emotions, senses, body })

export const dayFile = (dir: string, date: string) => readJson<{ blocks: Array<{ id: string; startMin: number; durationMin: number; costs?: Costs | null; categoryId: string; name?: string }> }>(dir, paths.day(date))
export const dayBlock = (dir: string, date: string, id: string) => dayFile(dir, date).blocks.find((b) => b.id === id)
