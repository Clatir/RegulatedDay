// Machine acceptance RD-pc01 – shared helpers (seed of a day, screenshots).
import { mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Page } from '@playwright/test'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc01')
mkdirSync(SHOTS, { recursive: true })

export async function shot(page: Page, name: string): Promise<string> {
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path })
  return path
}

export function readJson<T = any>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T
}

/** „mm:ss” or „h:mm:ss” → seconds. */
export function secondsOf(text: string): number {
  const parts = text.trim().split(':').map(Number)
  return parts.reduce((a, b) => a * 60 + b, 0)
}
