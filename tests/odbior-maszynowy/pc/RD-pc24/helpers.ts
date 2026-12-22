// Machine acceptance RD-pc24: shared helpers (screens at deviceScaleFactor 1 – xvfb default).
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { Page } from '@playwright/test'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc24')

export async function shot(page: Page, name: string): Promise<string> {
  mkdirSync(SHOTS, { recursive: true })
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path })
  return path
}
export const tmp = (name: string) => mkdtempSync(join(tmpdir(), `rd-pc24-${name}-`))
export const readJson = (file: string): Record<string, unknown> | null => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
  } catch {
    return null
  }
}
export const settle = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))

/** A fingerprint of the energy drawing in „Dziś”: band markers (left %) and the lanes' paths. */
export async function energyPrint(page: Page): Promise<string> {
  return page.evaluate(() => {
    const marks = [...document.querySelectorAll<HTMLElement>('[data-testid^="band-"][style]')].map((e) => `${e.dataset.testid}:${e.style.left || e.style.width}`)
    const lanes = [...document.querySelectorAll('[data-testid^="energy-bar-full-"]')].map((e) => `${e.getAttribute('data-testid')}:${e.getAttribute('d')}`)
    const heads = [...document.querySelectorAll<HTMLElement>('[data-testid$="-head"]')].filter((e) => e.dataset.testid!.startsWith('band-')).map((e) => e.textContent)
    return JSON.stringify({ marks, heads, lanes })
  })
}
