/**
 * SNT6.3: „Rytuał” asked for from another screen – Ctrl K → „Rytuał” and the bar's „Rytuał” (`openMain` → `openRitual`) – opens „Dziś” with the
 * ritual's card at the top of the day's view (D318). The view is mounted anew then and the morning plan and the card grow after the scroll; before,
 * the browser's scroll anchoring (back once the axis stopped following the content) kept the strip under the card in place and the card ended
 * over the view (top −31 px). The app's clock at 23:00 (ZT1) – a day without work has its ritual once the plan's last block ended (D1037) – of the last
 * Monday: the morning plan's „Strona B tygodnia” (D322, Mondays only) is what grows over the card after the scroll, whatever day the run is on.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { logicalDayOf, placeLogical } from '../../src/shared/time/day'
import { addDays, weekday } from '../../src/shared/time/zone'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

/** The ritual card's top less the top of the day's scrolled view (0 – the card at the top) once the view stopped growing. */
async function cardOffset(page: Page): Promise<number> {
  await expect(page.getByTestId('ritual-close-bar')).toHaveCount(1, { timeout: 15_000 })
  await expect(page.getByTestId('side-b')).toHaveCount(1, { timeout: 15_000 })
  return page.evaluate(
    () =>
      new Promise<number>((done) => {
        // Two frames after the last change of the view's height – what the browser does with the scroll then is final.
        const box = document.querySelector<HTMLElement>('[data-testid="day-scroll"]')!
        let last = -1
        let still = 0
        const tick = () => {
          const h = box.scrollHeight
          still = h === last ? still + 1 : 0
          last = h
          if (still < 2) return void requestAnimationFrame(tick)
          done(document.querySelector('[data-testid="ritual"]')!.getBoundingClientRect().top - box.getBoundingClientRect().top)
        }
        requestAnimationFrame(tick)
      })
  )
}

test('„Rytuał” z innego ekranu (Ctrl K, przycisk paska): karta rytuału u góry „Dziś” (SNT6.3)', async () => {
  const run = logicalDayOf(Date.now())
  const now = placeLogical(addDays(run, -((weekday(run) + 6) % 7)), 23 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-ritual-open-'))
  const { today } = seedAwake(dataDir, [{ id: 'z1', categoryId: 'sprawy', variantId: 'przy-komputerze', startMin: 20 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Zakupy' }], { at: now })
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: today }, null, 2))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('ritual')).toHaveCount(1, { timeout: 30_000 })
      // Ctrl K from „Kalendarz”.
      await page.getByTestId('nav-calendar').click()
      await expect(page.getByTestId('page-calendar')).toBeVisible()
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('rytual')
      await expect(page.locator('[data-testid="search-hit"]').filter({ hasText: 'Rytuał' }).first()).toBeVisible()
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('page-today')).toBeVisible()
      expect(Math.abs(await cardOffset(page))).toBeLessThan(2)
      // The bar's „Rytuał” from „Tydzień”.
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('page-week')).toBeVisible()
      await page.evaluate(() => window.rd.widgetAction('openMain', 'ritual'))
      await expect(page.getByTestId('page-today')).toBeVisible()
      expect(Math.abs(await cardOffset(page))).toBeLessThan(2)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
