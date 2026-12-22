// Machine acceptance RD-pc29: shared helpers (screens at deviceScaleFactor 1 – xvfb default).
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { expect, type Locator, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { dayFileFrom } from '../../../../src/shared/model/plan'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc29')

export async function shot(page: Page, name: string, fullPage = false): Promise<string> {
  mkdirSync(SHOTS, { recursive: true })
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path, fullPage })
  return path
}
export const tmp = (name: string) => mkdtempSync(join(tmpdir(), `rd-pc29-${name}-`))
export const readJson = <T = Record<string, unknown>>(file: string): T | null => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch {
    return null
  }
}
export function writeJson(dir: string, rel: string, value: unknown): void {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}
export const blocksOn = (dir: string, date: string) => {
  try {
    return dayFileFrom(JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')), date).blocks
  } catch {
    return []
  }
}
export const rawDay = (dir: string, date: string) => readJson<{ blocks?: Array<Record<string, unknown>> }>(join(dir, paths.day(date)))

/** The viewport y of an hour label ("10:00") of the hours column inside `scope`. */
export async function hourLabelY(scope: Locator, label: string, scroll = true): Promise<{ x: number; y: number }> {
  const hours = scope.getByTestId('timeline-hours')
  const lab = hours.getByText(label, { exact: true }).first()
  if (scroll) await lab.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const box = (await lab.boundingBox())!
  const hb = (await hours.boundingBox())!
  return { x: hb.x + hb.width / 2, y: box.y + box.height / 2 }
}

/** A click on an empty place of the axis (not the hours column) inside `scope`. */
export async function clickEmptyAxis(page: Page, scope: Locator): Promise<void> {
  const axis = scope.getByTestId('timeline-axis')
  await axis.scrollIntoViewIfNeeded()
  const box = (await axis.boundingBox())!
  const view = page.viewportSize()!
  const top = Math.max(box.y, 0) + 10
  const bottom = Math.min(box.y + box.height, view.height) - 10
  const x = box.x + box.width / 2
  const free = await page.evaluate(
    ({ x, top, bottom }) => {
      for (let y = top; y <= bottom; y += 8) {
        const el = document.elementFromPoint(x, y)
        if (el && el.closest('[data-testid="timeline-axis"]') && !el.closest('[data-testid^="block-"]') && !el.closest('[data-no-grid]')) return y
      }
      return null
    },
    { x, top, bottom }
  )
  expect(free, 'an empty place on the axis').not.toBeNull()
  await page.mouse.click(x, free!)
}
