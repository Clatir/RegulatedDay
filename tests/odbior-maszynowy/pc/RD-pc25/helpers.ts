// Machine acceptance RD-pc25: shared helpers (screens at deviceScaleFactor 1 – xvfb default).
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { Page } from '@playwright/test'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc25')

export async function shot(page: Page, name: string): Promise<string> {
  mkdirSync(SHOTS, { recursive: true })
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path })
  return path
}
export const tmp = (name: string) => mkdtempSync(join(tmpdir(), `rd-pc25-${name}-`))
export const readJson = (file: string): Record<string, unknown> | null => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
  } catch {
    return null
  }
}
export const settle = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Where `selector` stands in its scrolled box: px from the visible top of the box, the box's scrollTop and height. */
export async function inBox(page: Page, selector: string): Promise<{ y: number; cy: number; scrollTop: number; viewH: number; reserved: number } | null> {
  return page.evaluate((sel) => {
    const el = document.querySelector<HTMLElement>(sel)
    if (!el) return null
    let box: HTMLElement | null = null
    for (let p = el.parentElement; p; p = p.parentElement) {
      const y = getComputedStyle(p).overflowY
      if (y === 'auto' || y === 'scroll') {
        box = p
        break
      }
    }
    if (!box) return null
    const r = el.getBoundingClientRect()
    const top = box.getBoundingClientRect().top
    return { y: Math.round(r.top - top), cy: Math.round(r.top + r.height / 2 - top), scrollTop: Math.round(box.scrollTop), viewH: box.clientHeight, reserved: parseFloat(box.style.getPropertyValue('--sticky-head')) || 0 }
  }, selector)
}

/** Walks the morning plan's steps (Strona B, goals, check-in) until its „Zatwierdź” in the header, and clicks it. */
export async function approveMorning(page: Page): Promise<void> {
  for (let i = 0; i < 10; i++) {
    if (await page.getByTestId('morning-approve').isVisible().catch(() => false)) {
      await page.getByTestId('morning-approve').click()
      return
    }
    for (const id of ['side-b-done', 'goals-skip', 'checkin-unfold', 'checkin-skip']) {
      const l = page.getByTestId(id)
      if (await l.isVisible().catch(() => false)) {
        await l.click()
        break
      }
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('Brak „Zatwierdź” planu porannego.')
}
