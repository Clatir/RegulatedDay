// Rewamp 6a (D1030, D1034): zrzuty telefonu w obu trybach systemu – do porównania z makietą. Poza CI, tylko z RD_ZRZUTY=<folder>
// (pliki `<folder>/<ekran>-<jasny|ciemny>.png`). Dane zmyślone z `przegladPhone.ts`.
import type { Page } from '@playwright/test'
import { test, expect } from './page-errors'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { closePhones, foldMorning, go, openPhone } from './przegladPhone'

const OUT = process.env.RD_ZRZUTY ?? ''
test.skip(!OUT, 'zrzuty 6a – tylko z RD_ZRZUTY')
test.use({ deviceScaleFactor: 2 })
test.afterEach(closePhones)

const MODES = [
  ['jasny', 'light'],
  ['ciemny', 'dark']
] as const

async function snap(page: Page, name: string, mode: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  mkdirSync(OUT, { recursive: true })
  await page.screenshot({ path: join(OUT, `${name}-${mode}.png`) })
}

for (const [mode, scheme] of MODES) {
  test.describe(`tryb ${mode}`, () => {
    test.use({ colorScheme: scheme })

    test('Dziś, Tydzień, Sprawy, Więcej, ustawienia telefonu', async ({ page }) => {
      await openPhone(page, { hour: 10.5 })
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme)
      await snap(page, '0-plan-poranny', mode)
      await foldMorning(page)
      await snap(page, '1-dzis', mode)
      await go(page, 'week')
      await snap(page, '2-tydzien', mode)
      await go(page, 'requests')
      await snap(page, '3-sprawy', mode)
      await go(page, 'more')
      await snap(page, '4-wiecej', mode)
      await page.getByTestId('phone-more-settings').click()
      await expect(page.getByTestId('page-settings')).toBeVisible()
      await snap(page, '5-ustawienia', mode)
      await go(page, 'more')
      await page.getByTestId('phone-more-phone').click()
      await expect(page.getByTestId('phone-settings')).toBeVisible()
      await snap(page, '6-telefon', mode)
    })
  })
}
