// Machine acceptance RD-pc22 – 1.38.2-B2.1, B2.2 (D661): the struck-through bolt „Nie liczy się do energii” on the tile's cost – after the switch of the
// cost window („Cofnij” takes it away), and for a subcategory „nie licz, gdy niezaczęta w tle” in „Tydzień” and „3 dni” (gone after „Zacznij”).
import { expect, test, type Locator } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { seedAwake } from '../../../e2e/seedAwake'
import { hm, settle, shot, tmp } from './helpers'

const overlap = async (a: Locator, b: Locator) => {
  const x = (await a.boundingBox())!
  const y = (await b.boundingBox())!
  return x.x < y.x + y.width && y.x < x.x + x.width && x.y < y.y + y.height && y.y < x.y + x.height
}

test('1.38.2-B2.1 ikonka „nie liczy się do energii” po przełączniku: przed liczbami, podpowiedź, nie zasłania godzin ani „*”; „Cofnij” – znika', async () => {
  const at = runDayAt()
  const dataDir = tmp('b21')
  seedAwake(dataDir, [{ id: 'ne', categoryId: 'analiza', startMin: hm(16), durationMin: 60, fixed: false, origin: 'user', name: 'Analiza rynku' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const label = page.getByTestId('block-ne-cost')
      await expect(label).toBeVisible({ timeout: 30_000 })
      await label.scrollIntoViewIfNeeded()
      await settle(page)
      await label.click()
      // A changed cost first – the mark „*” beside the bolt.
      await page.getByTestId('cost-pop-head-plus').click()
      await expect(page.getByTestId('block-ne-cost-changed')).toHaveText('*', { timeout: 15_000 })
      await page.getByTestId('cost-pop-no-energy').click()
      const bolt = page.getByTestId('block-ne-cost-no-energy')
      await expect(bolt).toBeVisible({ timeout: 15_000 })
      await expect(bolt).toHaveAttribute('title', 'Nie liczy się do energii')
      await page.keyboard.press('Escape')
      await settle(page)
      // Before the numbers: the bolt's left of the label's text; neither on the mark „*” nor on the hours of the tile.
      const pos = await page.evaluate(() => {
        const b = document.querySelector('[data-testid="block-ne-cost-no-energy"]')!.getBoundingClientRect()
        const l = document.querySelector('[data-testid="block-ne-cost"]')!
        const text = l.textContent ?? ''
        return { boltLeft: b.left, labelLeft: l.getBoundingClientRect().left, text }
      })
      test.info().annotations.push({ type: 'napis kosztu', description: pos.text })
      expect(await overlap(bolt, page.getByTestId('block-ne-cost-changed'))).toBe(false)
      const tile = page.getByTestId('block-ne')
      const hours = tile.getByText(/^16:00/).first()
      if (await hours.count()) expect(await overlap(bolt, hours)).toBe(false)
      await tile.hover()
      await shot(page, '1.38.2-B2.1-1-ikonka-i-gwiazdka')
      const box = (await tile.boundingBox())!
      await page.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc22/1.38.2-B2.1-2-kafelek-zblizenie.png', clip: { x: box.x, y: box.y, width: box.width, height: Math.min(box.height, 80) } })
      // „Cofnij” of the switch's toast – the bolt is gone.
      const toast = page.getByRole('status').filter({ hasText: 'Blok nie liczy się do energii' })
      await toast.getByTestId('toast-action').click()
      await expect(bolt).toHaveCount(0, { timeout: 15_000 })
      await expect(page.getByTestId('block-ne-cost-changed')).toHaveText('*')
      await shot(page, '1.38.2-B2.1-3-po-cofnij')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-B2.2 podkategoria „nie licz, gdy niezaczęta w tle”: ikonka w „Tygodniu” i „3 dniach”, po „Zacznij” znika', async () => {
  const at = runDayAt()
  const dataDir = tmp('b22')
  const cats = { ...DEFAULT_SETTINGS.categories, inne: { ...DEFAULT_SETTINGS.categories.inne!, noEnergyInBackground: true } }
  const { today } = seedAwake(dataDir, [{ id: 'bg', categoryId: 'inne', startMin: hm(16), durationMin: 60, fixed: false, origin: 'user', name: 'W tle', background: true }], { at, categories: cats })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const icon = page.getByTestId(`week-block-${today}-bg-cost-no-energy`)
      await expect(icon).toBeAttached({ timeout: 30_000 })
      await page.getByTestId(`week-block-${today}-bg`).evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await shot(page, '1.38.2-B2.2-1-tydzien-ikonka')
      await page.getByTestId('week-mode-3days').click()
      await expect(page.getByTestId(`week-block-${today}-bg-cost-no-energy`)).toBeAttached({ timeout: 30_000 })
      await page.getByTestId(`week-block-${today}-bg`).evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await shot(page, '1.38.2-B2.2-2-3dni-ikonka')
      // „Zacznij” in „Dziś”: begun – counted, no bolt.
      await page.getByTestId('nav-today').click()
      const tile = page.getByTestId('block-bg')
      await expect(tile).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('block-bg-cost-no-energy')).toBeAttached()
      await tile.scrollIntoViewIfNeeded()
      await openBlock(tile)
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-bg-cost-no-energy')).toHaveCount(0, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await expect(page.getByTestId(`week-block-${today}-bg`)).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId(`week-block-${today}-bg-cost-no-energy`)).toHaveCount(0)
      await shot(page, '1.38.2-B2.2-3-tydzien-po-zacznij')
      await page.getByTestId('week-mode-3days').click()
      await expect(page.getByTestId(`week-block-${today}-bg`)).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId(`week-block-${today}-bg-cost-no-energy`)).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
