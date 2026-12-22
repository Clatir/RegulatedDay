// Machine acceptance RD-pc09: shared helpers (folders like seedAwake's, screenshots at deviceScaleFactor 1).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { dayFileFrom } from '../../../../src/shared/model/plan'
import { addDays } from '../../../../src/shared/time/zone'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc09')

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
export const rawDay = (dir: string, date: string) => readJson(join(dir, paths.day(date))) ?? {}
export const blocksOf = (dir: string, date: string) => dayFileFrom(rawDay(dir, date), date).blocks
export const recordsIn = (dir: string, folder: string): Json[] =>
  existsSync(join(dir, folder))
    ? readdirSync(join(dir, folder))
        .filter((n) => n.endsWith('.json'))
        .map((n) => readJson(join(dir, folder, n)))
        .filter((r): r is Json => r != null)
    : []
export const mondayOf = (date: string): string => addDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7))
export const centreOf = async (page: Page, testId: string) => {
  const b = (await page.getByTestId(testId).boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
