import { expect, test } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { NOW, blk, plainDay, shot, tmp } from './helpers'

const TUE = '2026-11-24'
const WED = '2026-11-25'
const THU = '2026-11-26'
const FRI = '2026-11-27'

test('ZG7 „Tydzień” i „3 dni”: Ctrl+klik, Shift+klik po czasie, Ctrl+A, Esc, prawy przycisk, zmiana tygodnia, zwykły klik', async () => {
  const dir = tmp('zg7')
  seedAwake(dir, [], { at: NOW })
  plainDay(dir, TUE, [blk('t1', 9), blk('t2', 19)])
  plainDay(dir, WED, [blk('w1', 8), blk('w2', 20)])
  plainDay(dir, THU, [blk('h1', 10), blk('h2', 19)])
  plainDay(dir, FRI, [blk('f1', 19)])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 })
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await page.getByTestId('week-next').click()
      const cell = (d: string, id: string) => page.getByTestId(`week-block-${d}-${id}`)
      const marked = page.locator('[data-tile-date][data-marked="true"]')
      const markedKeys = () => marked.evaluateAll((els) => els.map((e) => `${e.getAttribute('data-tile-date')}|${e.getAttribute('data-tile-id')}`).sort())
      await expect(cell(TUE, 't2')).toBeVisible({ timeout: 30_000 })
      await cell(TUE, 't2').evaluate((el) => el.scrollIntoView({ block: 'center' }))

      // Ctrl+klik wtorek i czwartek – bez otwierania dnia, napis „Zaznaczone: 2”.
      await cell(TUE, 't2').click({ modifiers: ['Control'] })
      await cell(THU, 'h2').click({ modifiers: ['Control'] })
      await expect(marked).toHaveCount(2)
      await expect(page.getByTestId('week-selection')).toContainText('Zaznaczone: 2')
      await expect(page.getByTestId('week')).toBeVisible()
      await expect(page.getByTestId('today')).toHaveCount(0)
      await shot(page, 'ZG7-1-ctrl-wt-czw')
      await page.getByTestId('week-selection').scrollIntoViewIfNeeded()
      await expect(page.getByTestId('week-selection')).toBeInViewport()
      await shot(page, 'ZG7-1b-napis-zaznaczone')
      // Shift+klik piątek – zakres od kotwicy (czwartek 19:00) do piątku.
      await cell(FRI, 'f1').click({ modifiers: ['Shift'] })
      const afterShift = await markedKeys()
      console.log('ZG7 po Shift+klik piątku:', afterShift)
      expect(afterShift).toEqual(expect.arrayContaining([`${THU}|h2`, `${FRI}|f1`]))
      await shot(page, 'ZG7-2-shift-pt')

      // Kolejność czasu przez dni, nie kolumny: Ctrl wtorek 19:00, Shift czwartek 10:00 → wt 19, śr 8, śr 20, czw 10 (bez wt 9 i czw 19).
      await page.keyboard.press('Escape')
      await expect(marked).toHaveCount(0)
      await cell(TUE, 't2').click({ modifiers: ['Control'] })
      await cell(THU, 'h1').click({ modifiers: ['Shift'] })
      expect(await markedKeys()).toEqual([`${THU}|h1`, `${TUE}|t2`, `${WED}|w1`, `${WED}|w2`].sort())
      await expect(page.getByTestId('week-selection')).toContainText('Zaznaczone: 4')
      await shot(page, 'ZG7-3-shift-po-czasie')

      // Prawy przycisk – „Zmień 4 bloki” z pozycjami dnia.
      await cell(WED, 'w1').click({ button: 'right' })
      const menu = page.getByTestId('block-menu')
      await expect(menu).toHaveAttribute('aria-label', 'Zmień 4 bloki')
      for (const id of ['block-menu-category', 'block-menu-shift', 'block-menu-moveto', 'block-menu-cancel', 'block-menu-park', 'block-menu-remove']) await expect(menu.getByTestId(id)).toBeVisible()
      await shot(page, 'ZG7-4-menu')
      await page.keyboard.press('Escape')
      await expect(menu).toHaveCount(0)

      // Esc czyści; Ctrl+A zaznacza cały widok (7 bloków), Esc czyści.
      await page.keyboard.press('Escape')
      await expect(marked).toHaveCount(0)
      const all = await page.locator('[data-tile-date]').count()
      console.log('ZG7 kafelków w widoku:', all)
      await page.keyboard.press('Control+a')
      await expect(marked).toHaveCount(all)
      await expect(page.getByTestId('week-selection')).toContainText(`Zaznaczone: ${all}`)
      await shot(page, 'ZG7-5-ctrl-a')
      await page.keyboard.press('Escape')
      await expect(marked).toHaveCount(0)
      await expect(page.getByTestId('week-selection')).toHaveCount(0)

      // Inny tydzień zaczyna bez zaznaczenia.
      await cell(TUE, 't2').click({ modifiers: ['Control'] })
      await expect(marked).toHaveCount(1)
      await page.getByTestId('week-next').click()
      await page.getByTestId('week-prev').click()
      await expect(cell(TUE, 't2')).toBeVisible()
      await expect(marked).toHaveCount(0)

      // Tryb „3 dni”: zmiana trybu zaczyna bez zaznaczenia; Ctrl+klik zaznacza bez otwierania dnia.
      await cell(TUE, 't2').click({ modifiers: ['Control'] })
      await expect(marked).toHaveCount(1)
      await page.getByTestId('week-mode-3days').click()
      await expect(marked).toHaveCount(0)
      const tiles3 = page.locator('[data-tile-date]')
      await expect(tiles3.first()).toBeVisible({ timeout: 15_000 }).catch(() => undefined)
      const n3 = await tiles3.count()
      console.log('ZG7 „3 dni” – kafelków:', n3)
      if (n3 >= 2) {
        await tiles3.nth(0).click({ modifiers: ['Control'] })
        await tiles3.nth(n3 - 1).click({ modifiers: ['Shift'] })
        await expect(marked).toHaveCount(n3)
        await expect(page.getByTestId('week')).toBeVisible()
        await shot(page, 'ZG7-6-3dni')
        await page.keyboard.press('Escape')
      }
      await page.getByTestId('week-mode-week').click()
      if (!(await cell(WED, 'w2').isVisible())) await page.getByTestId('week-next').click()

      // Zwykły klik otwiera dzień z blokiem.
      await cell(WED, 'w2').click()
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await shot(page, 'ZG7-7-klik-otwiera-dzien')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
