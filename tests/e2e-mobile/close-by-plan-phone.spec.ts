// D1097: telefon – wieczorem (22:00) pod zwiniętym paskiem „Teraz” stoi „N bloków bez zapisu” z „Według planu i zamknij dzień” i „Otwórz”; jedno dotknięcie
// potwierdza bloki i zamyka dzień („Dzień zamknięty · N według planu · Cofnij”), a obok „Niezrobione z „Dziś”: N · Wszystkie jutro (N)” (D1096).
// Karta rytuału: „Zamknij dzień · N według planu” i „Zamknij bez nich” mieszczą się na szerokość telefonu.
import { expect, test } from './page-errors'
import { paths } from '../../src/shared/data/paths'
import { placeLogical } from '../../src/shared/time/day'
import { addDays } from '../../src/shared/time/zone'
import { closePhones, go, openPhone } from './przegladPhone'

test.afterEach(closePhones)

const FOLDER = 'Dokumenty/Regulated Day'

test('zwykły dzień (coś ruszyło): „Jak minął dzień?” pod zwiniętym paskiem, „N według planu ▸” rozwija „Według planu i zamknij dzień” – zamknięcie bez oceny, z „Cofnij” na widoku (D1097)', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 22 })
  const item = Array.from(srv.drive.items.values()).find((i) => i.name === 'rd.json' && i.data)!
  const rd = JSON.parse(new TextDecoder().decode(item.data!)) as Record<string, unknown>
  srv.drive.put(`${FOLDER}/rd.json`, JSON.stringify({ ...rd, ritualFrom: today }, null, 2))
  // „Poranny przegląd poczty” ran 08:00–08:15 on a computer.
  const ran = [
    { k: 'block.start', block: 'r1', at: placeLogical(today, 8 * 60), bg: false, how: 'click', confirmUntil: null, planned: { categoryId: 'inne', variantId: null, durationMin: 15, fixed: true, costs: null } },
    { k: 'block.end', block: 'r1', at: placeLogical(today, 8 * 60 + 15), done: true, rule: null }
  ].map((e, i) => ({ ...e, id: `seed-${i}`, c: 'seed', n: i, l: e.at, t: e.at, day: today, dom: 'timer', v: 31 }))
  srv.drive.put(`${FOLDER}/${paths.log(today, 'seed')}`, ran.map((e) => JSON.stringify(e)).join('\n') + '\n')
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0')
  await go(page, 'today')

  const day = page.getByTestId('bar-phone-day')
  await expect(day).toContainText('Jak minął dzień?')
  const more = day.getByTestId('bar-act-dayFelt-byPlan')
  await expect(more).toHaveText(/^\d+ według planu ▸$/)
  const n = Number(/\d+/.exec((await more.textContent())!)![0])
  await more.tap()
  const row = day.getByTestId('bar-more-of-byPlan')
  await expect(row.locator('button')).toHaveText(['Według planu i zamknij dzień', 'Zamknij bez nich', 'Otwórz'])
  await page.screenshot({ path: 'test-results/mobile-close-by-plan/ocena.png' })
  for (const b of await row.locator('button').all()) {
    const box = (await b.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
  }
  await day.getByTestId('bar-act-dayFelt-plan').tap()
  await expect(day).toContainText(`Dzień zamknięty · ${n} według planu`)
  await expect(day.getByTestId('bar-act-dayClosed-undo')).toHaveText('Cofnij')
  // „Pokaż ▸” – the card unfolded on its sprawy.
  await day.getByTestId('bar-act-dayCases-open').tap()
  await expect(page.getByTestId('ritual')).toHaveAttribute('data-unfolded', 'on')
  await expect(page.getByTestId('ritual-cases-back')).toBeInViewport()
  await page.screenshot({ path: 'test-results/mobile-close-by-plan/sprawy.png' })
})

test('zwinięty pasek: „Według planu i zamknij dzień” jednym dotknięciem, potem sprawy na jutro; karta z dwoma przyciskami (D1096, D1097)', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 22 })
  const item = Array.from(srv.drive.items.values()).find((i) => i.name === 'rd.json' && i.data)!
  const rd = JSON.parse(new TextDecoder().decode(item.data!)) as Record<string, unknown>
  srv.drive.put(`${FOLDER}/rd.json`, JSON.stringify({ ...rd, ritualFrom: today }, null, 2))
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0')
  await go(page, 'today')

  // The card: the main button in a row of its own, the last and as wide as the card; „Zamknij bez nich” over it, nothing cut.
  const close = page.getByTestId('ritual-close')
  await expect(close).toHaveText(/^Zamknij dzień · \d+ według planu$/)
  const n = Number(/(\d+)/.exec((await close.textContent())!)![1])
  expect(n).toBeGreaterThan(4)
  await expect(page.getByTestId('ritual-rest')).toContainText('bez zapisu')
  const main = (await close.boundingBox())!
  const without = (await page.getByTestId('ritual-close-without').boundingBox())!
  expect(without.y + without.height).toBeLessThanOrEqual(main.y)
  expect(main.width).toBeGreaterThan(300)
  expect(main.x).toBeGreaterThanOrEqual(0)
  expect(without.x + without.width).toBeLessThanOrEqual(390)

  // Under the folded bar: its words in a row of their own, the answers under them.
  const day = page.getByTestId('bar-phone-day')
  await expect(day).toContainText('bez zapisu')
  await expect(page.getByTestId('bar-phone-open')).toBeVisible()
  const plan = day.getByTestId('bar-act-dayPlan-plan')
  await expect(plan).toHaveText('Według planu i zamknij dzień')
  await expect(day.getByTestId('bar-act-dayPlan-open')).toHaveText('Otwórz')
  await page.screenshot({ path: 'test-results/mobile-close-by-plan/linia.png' })
  await page.getByTestId('ritual-close').scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/mobile-close-by-plan/karta.png' })
  for (const b of [plan, day.getByTestId('bar-act-dayPlan-open')]) {
    // The place of a tap (the button with its `::after`), not only its look.
    const hit = await b.evaluate((e) => {
      const r = e.getBoundingClientRect()
      const at = (dy: number) => (document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2 + dy) as HTMLElement | null)?.closest('button') === e
      return [at(-21), at(0), at(21)]
    })
    expect(hit).toEqual([true, true, true])
  }
  await plan.tap()
  await expect(day).toContainText(`Dzień zamknięty · ${n} według planu`)
  await expect(day).toContainText('Niezrobione z „Dziś”:')
  await page.screenshot({ path: 'test-results/mobile-close-by-plan/zamkniety.png' })
  await day.getByTestId('bar-act-dayCases-tomorrow').tap()
  await expect(day).toContainText('na jutro')
  const moved = () =>
    srv.drive
      .files(FOLDER)
      .filter((f) => f.startsWith('requests/'))
      .filter((f) => (JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as { doDate?: string }).doDate === addDays(today, 1)).length
  await expect.poll(moved, { timeout: 30_000 }).toBe(3)
})
