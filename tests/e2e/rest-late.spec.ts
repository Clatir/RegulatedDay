/**
 * D1115 in the app: a block begun 20 min late runs into the next one – „Nachodzi na „Obiad” · Przesuń resztę o 20 min” stands on the bar of the main window and on the
 * desktop bar as in „Dziś” (one number), never beside „trwa dłużej niż plan”; a click on the desktop bar moves the rest of the day as the button of „Dziś” does, the
 * line after it takes it back whole.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { placeLogical } from '../../src/shared/time/day'
import { runDayAt } from '../helpers/testClock'
import { launch, viewPage, withMainLog } from './app'
import { seedAwake } from './seedAwake'

const SHOTS = 'test-results/rest-late'
const block = (id: string, name: string, startMin: number, durationMin: number, more: object = {}) => ({ id, categoryId: 'inne', name, startMin, durationMin, fixed: false, origin: 'user', ...more })

/** „Pisanie” 14:00–15:00 begun at 14:20 on another computer, the app's clock at 14:30. */
function seed(dataDir: string, longName = false): { today: string; dayFile: string; at: number } {
  const at = runDayAt(14 * 60 + 30)
  const { today, dayFile } = seedAwake(
    dataDir,
    [
      block('pi', 'Pisanie', 14 * 60, 60),
      block('ob', longName ? 'Obiad z rodziną u babci na drugim końcu miasta' : 'Obiad', 15 * 60, 30, { categoryId: 'posilek' }),
      block('de', 'Dentysta', 15 * 60 + 45, 30, { fixed: true })
    ],
    { at }
  )
  const start = placeLogical(today, 14 * 60 + 20)
  const log = join(dataDir, paths.log(today, 'seed'))
  mkdirSync(dirname(log), { recursive: true })
  writeFileSync(log, `${JSON.stringify({ id: 'seed-0', c: 'seed', n: 0, l: start, t: start, day: today, dom: 'timer', v: 31, k: 'block.start', block: 'pi', at: start, bg: false, how: 'click', confirmUntil: null, planned: { categoryId: 'inne', variantId: null, durationMin: 60, fixed: false, costs: null } })}\n`)
  return { today, dayFile, at }
}
const starts = (dayFile: string) => Object.fromEntries((JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string; startMin: number }> }).blocks.map((b) => [b.id, b.startMin]))

const lineOf = (bar: Page | ReturnType<Page['getByTestId']>, text: string) => bar.locator('[data-testid^="bar-line-"]').filter({ hasText: text })

test('„Nachodzi na „Obiad” · Przesuń resztę o 20 min” na pasku okna i pulpitu; klik na pasku pulpitu, jedno „Cofnij”', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-rest-late-'))
  const { dayFile, at } = seed(dataDir)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const main = page.getByTestId('bar-main')
      const desktop = await viewPage(app, 'bar')
      for (const bar of [main, desktop]) {
        await expect(lineOf(bar, 'Nachodzi na „Obiad”')).toBeVisible({ timeout: 30_000 })
        await expect(lineOf(bar, 'Nachodzi na „Obiad”').getByRole('button')).toHaveText('Przesuń resztę o 20 min')
        await expect(bar.getByText('trwa dłużej niż plan')).toHaveCount(0)
      }
      // The same words and the same number in „Dziś”.
      await expect(page.getByTestId('overrun-line')).toContainText('Nachodzi na „Obiad”')
      await expect(page.getByTestId('overrun-line-act')).toContainText('20 min')
      const before = starts(dayFile)
      expect(before).toEqual({ pi: 840, ob: 900, de: 945 })

      await lineOf(desktop, 'Nachodzi na „Obiad”').getByRole('button').click()
      for (const bar of [main, desktop]) {
        await expect(lineOf(bar, 'Przesunięto 2 bloki')).toBeVisible({ timeout: 15_000 })
        await expect(lineOf(bar, 'Nachodzi na')).toHaveCount(0)
      }
      await expect(page.getByTestId('overrun-line')).toHaveCount(0)
      expect(starts(dayFile)).toEqual({ pi: 840, ob: 920, de: 965 })

      await lineOf(desktop, 'Przesunięto 2 bloki').getByRole('button', { name: 'Cofnij' }).click()
      await expect(lineOf(desktop, 'Nachodzi na „Obiad”')).toBeVisible({ timeout: 15_000 })
      await expect(lineOf(desktop, 'Przesunięto')).toHaveCount(0)
      expect(starts(dayFile)).toEqual(before)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

for (const theme of ['light', 'dark'] as const)
  test(`długa nazwa na pasku pulpitu i okna: linia i przycisk całe (${theme})`, async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-rest-late-'))
    const { at } = seed(dataDir, true)
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
        await page.evaluate((t) => window.rd.setPrefs({ theme: t }), theme)
        const desktop = await viewPage(app, 'bar')
        for (const p of [page, desktop]) {
          await expect(lineOf(p, 'Nachodzi na')).toBeVisible({ timeout: 30_000 })
          await expect(p.locator('html')).toHaveAttribute('data-theme', theme)
          // Nothing of the line is cut: its words and its button whole, inside the window.
          const cut = await lineOf(p, 'Nachodzi na').evaluate((el) => {
            const out = [el, ...el.querySelectorAll<HTMLElement>('span, button')].filter((x) => x.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5 || ((x as HTMLElement).scrollWidth > (x as HTMLElement).clientWidth + 1 && getComputedStyle(x).display !== 'inline'))
            return out.map((x) => x.textContent)
          })
          expect(cut).toEqual([])
        }
        await page.screenshot({ path: `${SHOTS}/okno-${theme}.png` })
        await desktop.screenshot({ path: `${SHOTS}/pulpit-${theme}.png` })
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  })
