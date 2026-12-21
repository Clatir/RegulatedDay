// Rewamp 6a, wymóg użytkownika (D1031): na iPhonie (390 px) godzina, zakres, liczba z jednostką i „pula + stan” nigdy nie łamią się między
// liniami (żaden element-całość `[data-whole]` / `.num` nie ma więcej niż jednego prostokąta) i żaden ekran nie przewija się w poziomie.
// Widoki: Dziś (plan poranny zwinięty, z blokiem „teraz” i pasami, jeśli dane je dają; osobno z energią włączoną – pasy B+ i dymek przebiegu), Tydzień (3 dni i tydzień), Sprawy, Ustawienia, „Telefon i synchronizacja”.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { brokenWholes, hasHorizontalScroll } from '../helpers/wholes'
import { closePhones, foldMorning, go, openPhone } from './przegladPhone'

test.use({ viewport: { width: 390, height: 844 } })
test.afterEach(closePhones)

/** Czeka na czcionkę (Inter) i dwie klatki – dopiero wtedy łamanie linii jest takie jak na ekranie. */
async function settled(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}

/** Obietnica zawijania na bieżącym ekranie: całości w jednym kawałku, strona nie szersza niż okno. */
async function keepsWholes(page: Page, what: string, min = 0): Promise<void> {
  await settled(page)
  // The check is not empty: the screen has the wholes it is about (`[data-whole]` and `.num`).
  expect(await page.locator('[data-whole], .num').count(), `${what}: elementy-całości`).toBeGreaterThanOrEqual(min)
  expect(await brokenWholes(page), `${what}: całości złamane między liniami`).toEqual([])
  expect(await hasHorizontalScroll(page), `${what}: przewijanie w poziomie`).toBe(false)
}

for (const density of ['dense', 'normal'] as const) {
  test(`Dziś (${density}): całości bez łamania, bez przewijania w bok`, async ({ page }) => {
    await openPhone(page, { hour: 10.5, density })
    await keepsWholes(page, 'Dziś – plan poranny')
    await foldMorning(page)
    await keepsWholes(page, 'Dziś – oś', 1)
    await page.getByTestId('phone-top-hide').click()
    await expect(page.getByTestId('phone-top-show')).toBeVisible()
    await keepsWholes(page, 'Dziś – góra schowana')
    await page.getByTestId('phone-top-show').click()
    await expect(page.getByTestId('phone-top-hide')).toBeVisible()
  })
}

// D1031, D1032: energia włączona – pasy B+ nad osią (2×2), pasy przy osi z literami „G E B C”, dymek przebiegu puli otwarty dotknięciem.
for (const density of ['dense', 'normal'] as const) {
  test(`Dziś z energią (${density}): pasy B+ i dymek przebiegu bez łamania całości, bez przewijania w bok`, async ({ page }) => {
    await openPhone(page, { hour: 10.5, density, lanes: true })
    await foldMorning(page)
    await expect(page.getByTestId('energy-bands')).toBeVisible()
    await expect(page.getByTestId('band-senses-head')).toBeVisible()
    await keepsWholes(page, 'Dziś z energią – pasy B+', 8)
    await page.getByTestId('band-senses').tap()
    await expect(page.getByTestId('band-tip')).toBeVisible()
    await expect(page.getByTestId('band-tip-rows')).toBeVisible()
    await keepsWholes(page, 'Dziś z energią – dymek „Bodźce”', 8)
    // A second tap closes it (the phone); the day stays as it was.
    await page.getByTestId('band-senses').tap()
    await expect(page.getByTestId('band-tip')).toHaveCount(0)
  })
}

test('Tydzień: „3 dni” i cały tydzień', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'week')
  await expect(page.getByTestId('week-modes')).toBeVisible()
  await keepsWholes(page, 'Tydzień – widok domyślny', 1)
  for (const mode of await page.locator('[data-testid^="week-mode-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.replace('week-mode-', '')))) {
    await page.getByTestId(`week-mode-${mode}`).click()
    await expect(page.getByTestId('week')).toHaveAttribute('data-mode', mode)
    await keepsWholes(page, `Tydzień – ${mode}`)
  }
})

test('Sprawy', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'requests')
  await keepsWholes(page, 'Sprawy')
})

test('Ustawienia i „Telefon i synchronizacja”', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'more')
  await keepsWholes(page, 'Więcej')
  await page.getByTestId('phone-more-settings').click()
  await expect(page.getByTestId('page-settings')).toBeVisible()
  await keepsWholes(page, 'Ustawienia')
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await expect(page.getByTestId('phone-settings')).toBeVisible()
  await keepsWholes(page, 'Telefon i synchronizacja')
})
