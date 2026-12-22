// Telefon, paczka E (D956, D957, D979, D980): miejsce na ekranach „Sprawy” i „Tydzień · 3 dni”. Dane „rich”, „teraz” 9:30, iPhone 13 (390×844, bezpieczne obszary 47/34), „Gęsta”.
// Pomiary z tolerancją kilku pikseli: w „Sprawach” w widoku listy (bez przewijania) co najmniej 7 całych wierszy, nagłówek dnia „3 dni” ≤ 80 px,
// niski kafelek ma nazwę (nie liczby kosztu), wysoki – koszt. Uruchom po `npm run build:mobile:e2e`; WebKit: RD_PHONE_BROWSER=webkit.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { closePhones, go, openPhone } from './przegladPhone'

test.afterEach(closePhones)

const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

test('Sprawy „Gęsta”: w widoku listy, bez przewijania, mieści się co najmniej 7 całych wierszy spraw', async ({ page }) => {
  await openPhone(page, { hour: 9.5 })
  await go(page, 'requests')
  await settle(page)
  const m = await page.evaluate(() => {
    const nav = document.querySelector('[data-testid="phone-nav-panel"]')!.getBoundingClientRect()
    const content = document.querySelector('[data-testid="phone-content"]')!.getBoundingClientRect()
    const rows = [...document.querySelectorAll('[data-testid="case-row"]')].map((e) => e.getBoundingClientRect()).filter((b) => b.height > 0)
    const whole = rows.filter((b) => b.top >= content.top - 1 && b.bottom <= nav.top + 1)
    return { whole: whole.length, first: Math.round(rows[0]?.top ?? -1), heights: whole.map((b) => Math.round(b.height)), slack: Math.round(nav.top - (whole.at(-1)?.bottom ?? 0)) }
  })
  console.log('Sprawy:', JSON.stringify(m))
  expect(m.whole, `całych wierszy: ${m.whole}, wysokości ${m.heights.join(', ')}`).toBeGreaterThanOrEqual(7)
})

test('„3 dni” „Gęsta”: nagłówek dnia ≤ 80 px, dwie linie, bez regeneracji w nagłówku', async ({ page }) => {
  const { today } = await openPhone(page, { hour: 9.5 })
  await go(page, 'week')
  await settle(page)
  const heights = await page.locator('[data-testid^="week-day-"]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)))
  console.log('Nagłówki:', JSON.stringify(heights))
  expect(heights.length).toBe(3)
  for (const h of heights) expect(h).toBeLessThanOrEqual(80)
  await expect(page.getByTestId(`week-regen-${today}`)).toHaveCount(0)
})

test('„3 dni” „Gęsta”: kafelek 30-minutowego bloku ma nazwę, nie liczby kosztu; wyższy kafelek zostaje z kosztem', async ({ page }) => {
  const { today } = await openPhone(page, { hour: 9.5 })
  await go(page, 'week')
  await settle(page)
  const low = page.getByTestId(`week-block-${today}-r8`)
  const m = await low.evaluate((el) => {
    const name = el.querySelector<HTMLElement>('[data-tile-name]')!
    const cost = el.querySelector<HTMLElement>('[data-cost-of]')
    return { text: name.textContent ?? '', visible: name.scrollWidth <= name.clientWidth + 1, nameWidth: Math.round(name.getBoundingClientRect().width), cost: cost ? cost.getBoundingClientRect().width : 0, tile: Math.round(el.getBoundingClientRect().height) }
  })
  console.log('Niski kafelek:', JSON.stringify(m))
  expect(m.text).toMatch(/^\p{L}/u)
  expect(m.text).toContain('Spacer')
  expect(m.visible, 'nazwa „Spacer” w całości, nie ucięta liczbami kosztu').toBe(true)
  expect(m.cost, 'niski kafelek bez liczb kosztu').toBe(0)
  const tall = page.getByTestId(`week-block-${today}-r9`)
  // D996: the numbers that do not fit the tile (92 px) are the four bars of the pools – the cost stays on a tall tile, as the same label.
  const cost = tall.getByTestId(`week-block-${today}-r9-cost`)
  await expect(cost, 'wysoki kafelek (120 min) zostaje z kosztem').toHaveCount(1)
  expect((await cost.boundingBox())!.width).toBeGreaterThan(20)
})
