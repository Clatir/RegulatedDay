// Przegląd intuicyjności, telefon: spec dymny pomocnika `przegladPhone.ts` (grupa zrzutów „tel-podstawa”).
import { expect, test } from '@playwright/test'
import { PRZEGLAD, shot } from '../e2e/przegladShot'
import { bands, closePhones, foldMorning, go, openPhone } from './przegladPhone'

test.skip(!PRZEGLAD, 'przegląd intuicyjności – tylko z RD_PRZEGLAD')
test.afterEach(closePhones)

test('podstawa: Dziś, Sprawy, Tydzień na bogatych danych', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  const navPad = await page.getByTestId('phone-nav-panel').evaluate((el) => getComputedStyle(el).paddingBottom)
  expect(navPad).toBe('34px')
  await shot(page, 'tel-podstawa', '01-dzis', 'Ekran „Dziś” w „Gęstej”, bogate dane, „teraz” 10:30, bezpieczne obszary 47/34.', { navPaddingBottom: navPad, ...(await bands(page)) })
  await foldMorning(page)
  await shot(page, 'tel-podstawa', '02-dzis-plan-zwiniety', 'Ekran „Dziś” po zwinięciu planu porannego („▸” w jego nagłówku).', await bands(page))
  await go(page, 'requests')
  await shot(page, 'tel-podstawa', '03-sprawy', 'Ekran „Sprawy” po dotknięciu „Sprawy” w dolnym menu.', await bands(page))
  await go(page, 'week')
  await shot(page, 'tel-podstawa', '04-tydzien', 'Ekran „Tydzień” po dotknięciu „Tydzień” w dolnym menu.', await bands(page))
})
