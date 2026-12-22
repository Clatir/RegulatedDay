// Machine acceptance RD-pc04 – shared helpers of the batch's scripts.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'
import { paths } from '../../../../src/shared/data/paths'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc04')
mkdirSync(SHOTS, { recursive: true })

export async function shot(page: Page, name: string): Promise<string> {
  const file = join(SHOTS, `${name}.png`)
  await page.screenshot({ path: file })
  return file
}

export const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))

export function newDataDir(tag: string): string {
  return mkdtempSync(join(tmpdir(), `rd-pc04-${tag}-`))
}

export function writeJson(dir: string, rel: string, value: unknown): void {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}

export function readJson<T = Record<string, unknown>>(dir: string, rel: string): T {
  return JSON.parse(readFileSync(join(dir, rel), 'utf8')) as T
}

export function dayRel(date: string): string {
  return paths.day(date)
}
