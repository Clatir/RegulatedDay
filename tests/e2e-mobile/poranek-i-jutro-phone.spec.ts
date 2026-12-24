// D1113: telefon – „Wstałem teraz” przy polu „pobudka” (i w „⋯” rozwiniętego paska): jedno dotknięcie przesuwa poranek, wynik z „Cofnij” w dymku i w wierszu
// pod zwiniętą linią. D1112: jutro w trzech wierszach karty rytuału – typ i pobudka zmieniane na miejscu, z „Cofnij”; na 390 i 320 px i z tekstem 130 %
// nic nie jest ucięte, a pola dotyku mają ≥ 44 pt.
import { expect, test } from './page-errors'
import type { Locator, Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { placeLogical } from '../../src/shared/time/day'
import { addDays } from '../../src/shared/time/zone'
import { closePhones, go, openPhone } from './przegladPhone'

test.afterEach(closePhones)

const FOLDER = 'Dokumenty/Regulated Day'
const SHOTS = 'test-results/mobile-poranek-jutro'
type Srv = Awaited<ReturnType<typeof openPhone>>['srv']
const dayOf = (srv: Srv, date: string) => JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(date)}`)!) as { wakeMin?: number; dayType?: string; asked?: Record<string, string>; blocks: Array<{ id: string; startMin: number }> }

/**
 * The place of a tap of the element: 44 px high around its middle, and nothing of it past the screen. Scrolled and measured until it holds: right after
 * „Dziś” opens its cards still grow above the element (WebKit keeps no scroll anchor) and the page puts itself at its place (`followAxis`) – a single
 * scroll of the test may be moved before the measure.
 */
async function tapped(page: Page, l: Locator): Promise<void> {
  await expect(async () => {
    // In the middle: the card's bar of closing sticks at the foot of the screen.
    await l.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const hit = await l.evaluate((e) => {
      const r = e.getBoundingClientRect()
      const el = e.closest('button, label') ?? e
      const at = (dy: number) => el.contains((document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2 + dy) as HTMLElement | null)?.closest('button, label') ?? null)
      // The words themselves (a button's reach, its `::after`, is wider than a narrow button); a field scrolls its text.
      const words = document.createRange()
      words.selectNodeContents(e)
      const cut = e instanceof HTMLInputElement ? e.scrollWidth > e.clientWidth + 1 : words.getBoundingClientRect().width > r.width
      return { at: [at(-21), at(0), at(21)], left: r.x, right: r.right, width: window.innerWidth, cut }
    })
    expect(hit).toMatchObject({ at: [true, true, true], cut: false })
    expect(hit.left).toBeGreaterThanOrEqual(0)
    expect(hit.right).toBeLessThanOrEqual(hit.width)
  }).toPass({ timeout: 10_000 })
}
async function textSize(page: Page, label: string): Promise<void> {
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: label }).click()
  await go(page, 'today')
}
/** Three screens: 390 px, 320 px, 390 px with the text at 130 %. */
async function screens(page: Page, name: string, check: () => Promise<void>): Promise<void> {
  await check()
  await page.screenshot({ path: `${SHOTS}/${name}-390.png` })
  await page.setViewportSize({ width: 320, height: 693 })
  await check()
  await page.screenshot({ path: `${SHOTS}/${name}-320.png` })
  await page.setViewportSize({ width: 390, height: 844 })
  await textSize(page, '130 %')
  await check()
  await page.screenshot({ path: `${SHOTS}/${name}-130.png` })
  await textSize(page, '100 %')
}

const early = (id: string, name: string, startMin: number) => ({ id, categoryId: 'inne', name, startMin, durationMin: 20, fixed: false, origin: 'user', note: '' })

test('„Wstałem teraz” przy pobudce: jedno dotknięcie, „Cofnij” w wierszu pod zwiniętą linią oddaje wszystko (D1113)', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 9.5, extraToday: [early('w1', 'Rozciąganie', 7 * 60 + 10), early('w2', 'Podlewanie kwiatów', 7 * 60 + 30)] })
  const was = dayOf(srv, today)
  const button = page.getByTestId('day-woke-now')
  await expect(button).toHaveText('Wstałem teraz')
  // One row with the type, the wake and „+ Blok” (D898): the button takes the place of the word „pobudka”, so the axis loses nothing in the morning.
  const top = (id: string) => page.getByTestId(id).evaluate((e) => { const r = e.getBoundingClientRect(); return Math.round(r.top + r.height / 2) })
  for (const id of ['day-type', 'day-wake', 'day-add']) expect(Math.abs((await top(id)) - (await top('day-woke-now'))), id).toBeLessThanOrEqual(1)
  await screens(page, 'wstalem', () => tapped(page, button))
  await button.tap()
  const moved = 'Przesunięto 2 bloki o'
  await expect(page.getByTestId('bar-phone-row').or(page.getByRole('status')).filter({ hasText: moved }).first()).toBeVisible()
  const by = 9 * 60 + 30 - (was.wakeMin ?? 0)
  await expect.poll(() => dayOf(srv, today).blocks.filter((b) => b.id.startsWith('w')).map((b) => b.startMin), { timeout: 30_000 }).toEqual([7 * 60 + 10 + by, 7 * 60 + 30 + by])
  // The fixed ones and all after them stay.
  expect(dayOf(srv, today).blocks.filter((b) => !b.id.startsWith('w')).map((b) => b.startMin)).toEqual(was.blocks.filter((b) => !b.id.startsWith('w')).map((b) => b.startMin))
  await expect(button).toHaveCount(0)
  await page.screenshot({ path: `${SHOTS}/wstalem-po.png` })
  await page.getByRole('button', { name: 'Cofnij', exact: true }).first().tap()
  await expect.poll(() => dayOf(srv, today).blocks.map((b) => b.startMin), { timeout: 30_000 }).toEqual(was.blocks.map((b) => b.startMin))
  expect(dayOf(srv, today).wakeMin).toBe(was.wakeMin)
  await expect(button).toBeVisible()

  // The same in „⋯” of the unfolded bar; its result in the row under the folded line.
  await page.getByTestId('bar-phone-open').tap()
  await page.getByTestId('bar-group-more').first().tap()
  const inBar = page.getByTestId('bar-woke-now')
  await tapped(page, inBar)
  await page.screenshot({ path: `${SHOTS}/wstalem-pasek.png` })
  await inBar.tap()
  await expect.poll(() => dayOf(srv, today).asked?.lateWake, { timeout: 30_000 }).toBe('now')
  await page.screenshot({ path: `${SHOTS}/wstalem-pasek-po.png` })
  await page.getByRole('button', { name: 'Cofnij', exact: true }).first().tap()
  await expect.poll(() => dayOf(srv, today).asked?.lateWake, { timeout: 30_000 }).toBeUndefined()
  expect(dayOf(srv, today).blocks.map((b) => b.startMin)).toEqual(was.blocks.map((b) => b.startMin))
})

test('blok zaczęty we śnie po pierwszym stałym też wraca do planu; słowa przycisku i wynik mieszczą się na 320 px (D1113)', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 9.5, extraToday: [early('w1', 'Rozciąganie', 7 * 60 + 10), { ...early('f0', 'Dostawa', 7 * 60 + 40), fixed: true }, { ...early('w2', 'Śniadanie', 8 * 60), categoryId: 'posilek' }] })
  // The breakfast behind the first fixed block begun and ended by the leader of the computer while you slept (its real events).
  const at = placeLogical(today, 8 * 60)
  const by = (n: number, t: number, more: Record<string, unknown>) => JSON.stringify({ id: `seed-${n}`, c: 'seed', n, t, l: t, v: 31, day: today, dom: 'timer', block: 'w2', at: t, ...more })
  const planned = { name: 'Śniadanie', task: null, routine: null, requests: [], categoryId: 'posilek', variantId: null, durationMin: 20, fixed: false, costs: null, routineCosts: null, bgCostPct: null }
  const log = [by(0, at, { k: 'block.start', autoRule: 'awayStart', bg: false, planned, confirmUntil: null, how: 'auto' }), by(1, at + 20 * 60_000, { k: 'block.end', autoRule: 'awayChain', rule: 'awayChain', done: null, fin: true })]
  srv.drive.put(`${FOLDER}/${paths.log(today, 'seed')}`, `${log.join('\n')}\n`)
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0')
  await go(page, 'today')
  await page.setViewportSize({ width: 320, height: 693 })
  await page.getByTestId('bar-phone-open').tap()
  await page.getByTestId('bar-group-more').first().tap()
  const hint = page.getByTestId('bar-woke-now-hint')
  await expect(hint).toHaveText(/^Pobudka \d\d:\d\d, poranne bloki \d+ min później, 1 blok wraca do planu; stałe zostają$/)
  const whole = (l: Locator) => l.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= window.innerWidth)
  await hint.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  expect(await whole(hint)).toBe(true)
  await page.screenshot({ path: `${SHOTS}/wraca-pasek-320.png` })
  await page.getByTestId('bar-woke-now').tap()
  // The line of the result in the unfolded bar and – after „Zwiń” – in the row under the folded one: all its words and „Cofnij” on the screen.
  const line = page.getByTestId(`bar-line-wokeNow:${today}`)
  const said = async (shot: string) => {
    await expect(line).toContainText(/Przesunięto 1 blok o \d+ min · 1 blok wraca do planu/, { timeout: 30_000 })
    expect(await whole(line)).toBe(true)
    await tapped(page, line.getByRole('button', { name: 'Cofnij', exact: true }))
    await page.screenshot({ path: `${SHOTS}/${shot}.png` })
  }
  await said('wraca-rozwiniety-320')
  await page.getByTestId('bar-phone-close').tap()
  await expect(page.getByTestId('bar-phone-row')).toContainText('1 blok wraca do planu')
  await said('wraca-wiersz-320')
  await expect.poll(() => dayOf(srv, today).asked?.lateWake, { timeout: 30_000 }).toBe('now')
  expect(dayOf(srv, today).blocks.find((b) => b.id === 'w2')!.startMin).toBe(8 * 60)
})

test('rytuał: jutro w trzech wierszach, pobudka i typ na miejscu z „Cofnij”; 390, 320 px i 130 % (D1112)', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 22 })
  const item = Array.from(srv.drive.items.values()).find((i) => i.name === 'rd.json' && i.data)!
  const rd = JSON.parse(new TextDecoder().decode(item.data!)) as Record<string, unknown>
  srv.drive.put(`${FOLDER}/rd.json`, JSON.stringify({ ...rd, ritualFrom: today }, null, 2))
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0')
  await go(page, 'today')

  const tomorrow = addDays(today, 1)
  const was = dayOf(srv, tomorrow)
  const line = page.getByTestId('ritual-tomorrow-line')
  await expect(line).toContainText(/^Jutro (pn|wt|śr|cz|pt|sb|nd) \d\d\.\d\d(\.\d{4})? · \d+ blok/)
  await expect(line).toContainText(/pierwszy stały blok \d\d:\d\d/)
  const [type, wake] = [page.getByTestId('ritual-tomorrow-type'), page.getByTestId('ritual-tomorrow-wake')]
  await screens(page, 'jutro', async () => {
    await expect(line).toBeVisible()
    for (const l of [page.getByTestId('ritual-tomorrow'), type, wake]) await tapped(page, l)
    // The type and the wake stand in one row; nothing wider than the card.
    const [a, b] = [(await type.boundingBox())!, (await wake.boundingBox())!]
    expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2))).toBeLessThan(6)
    expect(await line.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true)
  })
  const hour = (was.wakeMin ?? 7 * 60) - 60
  await wake.tap()
  await wake.fill(`${Math.floor(hour / 60)}${String(hour % 60).padStart(2, '0')}`)
  await wake.press('Enter')
  await expect.poll(() => dayOf(srv, tomorrow).wakeMin, { timeout: 30_000 }).toBe(hour)
  await expect(page.getByText(/^Pobudka jutro \d\d:\d\d/)).toBeVisible()
  await page.getByRole('button', { name: 'Cofnij', exact: true }).first().tap()
  await expect.poll(() => dayOf(srv, tomorrow).wakeMin, { timeout: 30_000 }).toBe(was.wakeMin)
  await type.tap()
  const sheet = page.getByTestId('ritual-tomorrow-types')
  await expect(sheet.getByRole('menuitem').or(sheet.getByRole('menuitemcheckbox'))).toHaveCount(6)
  await page.screenshot({ path: `${SHOTS}/jutro-typ.png`, animations: 'disabled' })
  await page.getByTestId('ritual-tomorrow-type-regeneracyjny').tap()
  await expect(type).toContainText('Regeneracyjny')
  await expect.poll(() => dayOf(srv, tomorrow).dayType, { timeout: 30_000 }).toBe('regeneracyjny')
  await page.getByRole('button', { name: 'Cofnij', exact: true }).first().tap()
  await expect.poll(() => dayOf(srv, tomorrow).dayType, { timeout: 30_000 }).toBe(was.dayType)
  await page.getByTestId('ritual-tomorrow').tap()
  await expect(page.getByTestId('block-j1')).toBeVisible()
})

test('karta „Wstałeś później?” na telefonie: lista i „Zastosuj · Nie” na 390, 320 px i 130 %, jedno „Cofnij” (D1113)', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 7.1, seed: 'empty' })
  // The card compares with the template's hours (the day's snapshot): the blocks stand in the ordinary template.
  const tplRel = `${FOLDER}/templates/zwykly.json`
  const tpl = JSON.parse(srv.drive.read(tplRel)!) as { versions: Record<string, { blocks: unknown[] }> }
  const mk = (id: string, categoryId: string, name: string, startMin: number, durationMin: number, fixed = false) => ({ id, categoryId, name, startMin, durationMin, fixed, origin: 'template', note: '' })
  for (const v of Object.values(tpl.versions)) v.blocks = [mk('r', 'rutyny', 'Poranna', 7 * 60 + 20, 20), mk('s', 'posilek', 'Śniadanie', 8 * 60, 20), mk('f', 'inne', 'Stały', 10 * 60, 60, true)]
  srv.drive.put(tplRel, JSON.stringify(tpl, null, 2))
  const day = JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(today)}`)!) as Record<string, unknown>
  srv.drive.put(`${FOLDER}/${paths.day(today)}`, JSON.stringify({ ...day, wakeMin: 6 * 60 }, null, 2))
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0')
  await go(page, 'today')
  await page.locator('[data-testid^="block-"]').filter({ hasText: 'Poranna' }).first().tap()
  await page.getByTestId('block-start').tap()
  await page.getByTestId('block-start').fill('750')
  await page.getByTestId('block-start').press('Enter')
  await page.getByTestId('phone-block-sheet').getByRole('button', { name: 'Zamknij', exact: true }).tap()
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
  const card = page.getByTestId('late-wake')
  await expect(card).toContainText('Wstałeś później? Poranna stoi o 07:50, 30 min później niż w planie.')
  await expect(card.locator('li')).toHaveText(['Śniadanie: 08:00 → 08:30'])
  await expect(page.getByTestId('day-woke-now')).toHaveCount(0)
  await screens(page, 'karta', async () => {
    for (const id of ['late-wake-apply', 'late-wake-no']) await tapped(page, page.getByTestId(id))
    // Both answers in one row, wherever it wraps.
    const [yes, no] = [(await page.getByTestId('late-wake-apply').boundingBox())!, (await page.getByTestId('late-wake-no').boundingBox())!]
    expect(Math.abs(yes.y - no.y)).toBeLessThan(2)
    expect(await card.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true)
  })
  const hours = () => dayOf(srv, today).blocks.map((b) => b.startMin)
  await expect.poll(hours, { timeout: 30_000 }).toEqual([7 * 60 + 50])
  await page.getByTestId('late-wake-apply').tap()
  await expect(card).toHaveCount(0)
  await expect.poll(hours, { timeout: 30_000 }).toEqual([7 * 60 + 50, 8 * 60 + 30])
  await page.getByRole('button', { name: 'Cofnij', exact: true }).first().tap()
  await expect.poll(hours, { timeout: 30_000 }).toEqual([7 * 60 + 50])
  await expect(card).toBeVisible()
})
