// D898, D899 on the phone: „Gęstość” – „Gęsta” (the default): the controls look small (buttons ≤ 32 px, fields 34 px) while a finger's area around a button
// stays ≥ 44 × 44 pt, the axis 44 px an hour, the strip of the pools 34 px, the day's controls in one row, the budget with „?” in the next; „Zwykła”: the
// sizes of 1.48.0 (buttons 44 px, 66 px an hour, 63 px). The choice is in „Więcej → Telefon i synchronizacja”, kept on the phone across a start.
// Run after `npm run build:mobile:e2e`; WebKit: RD_PHONE_BROWSER=webkit.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { LOGICAL_DAY_START_MIN } from '../../src/shared/time/day'
import { pinClock, runDayAt } from './clock'
import { LANES_PREFS } from './przegladPhone'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const KEY = 'rd.phone.density'

let srv: PhoneServer

const BLOCKS = {
  today: [
    { id: 'pcblock', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'shop', categoryId: 'inne', name: 'Zakupy', startMin: 20 * 60, durationMin: 45, fixed: false, origin: 'user' }
  ]
}

/** `at` – the page's clock (`pinClock`, ZT1) and the instant the folder is seeded at: 15:00 – in the morning the bar „Teraz” is taller by the line of the morning plan (D1108). */
async function open(page: Page, kept?: 'normal' | 'dense', blocks: typeof BLOCKS = BLOCKS, at: number = runDayAt()): Promise<void> {
  srv = await startPhoneServer()
  seedDrive(srv.drive, FOLDER, blocks, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' }, at)
  await pinClock(page, at)
  await page.addInitScript((cfg) => void ((window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  // D1032: the lanes beside the axis are off by default – this file measures them (the pools panel, the letters).
  await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [LANES_PREFS[0], LANES_PREFS[1]])
  if (kept) await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [KEY, kept])
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('block-shop')).toBeVisible()
  await expect(page.getByTestId('energy-track')).toBeAttached()
}

test.afterEach(async () => {
  await srv?.close()
})

interface Box {
  x: number
  y: number
  width: number
  height: number
}
const boxOf = async (page: Page, id: string): Promise<Box> => (await page.getByTestId(id).boundingBox())!
const attr = (page: Page) => page.evaluate(() => document.documentElement.dataset.density)
const ppm = (page: Page) => page.getByTestId('timeline-axis').evaluate((el) => Number((el as HTMLElement).dataset.ppm))
/** The element at (`x`, `y`) is the one of `id` or inside it – what a finger there taps. */
const under = (page: Page, x: number, y: number, id: string) => page.evaluate(([x, y, id]) => document.elementFromPoint(x, y)?.closest(`[data-testid="${id}"]`) != null, [x, y, id] as const)
const mid = (b: Box) => b.y + b.height / 2

async function chooseDensity(page: Page, label: 'Gęsta' | 'Zwykła'): Promise<void> {
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-density-pick').getByRole('radio', { name: label }).click()
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('block-shop')).toBeVisible()
}

test('domyślnie „Gęsta”: atrybut na <html>, oś 44 px na godzinę, pas pul 34 px; wybór „Zwykła” przywraca 66 px i 63 px i zostaje po ponownym starcie', async ({ page }) => {
  await open(page)
  expect(await attr(page)).toBe('dense')
  expect(await ppm(page)).toBeCloseTo(44 / 60, 4)
  expect((await boxOf(page, 'energy-track')).width).toBeCloseTo(34, 0)
  // A block of 45 min: 45 × 44/60 − 1 = 32 px (66 px an hour: 48.5 px).
  expect((await boxOf(page, 'block-shop')).height).toBeCloseTo(32, 0)
  // One hour on the axis is 44 px: the distance of two hour lines.
  const hours = await page.getByTestId('timeline-hours').locator('div').evaluateAll((els) => els.slice(0, 2).map((el) => el.getBoundingClientRect().top))
  expect(hours[1]! - hours[0]!).toBeCloseTo(44, 0)

  await chooseDensity(page, 'Zwykła')
  expect(await attr(page)).toBe('normal')
  expect(await ppm(page)).toBeCloseTo(1.1, 6)
  expect((await boxOf(page, 'energy-track')).width).toBeCloseTo(63, 0)
  expect((await boxOf(page, 'block-shop')).height).toBeCloseTo(48.5, 0)
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBe('normal')

  await page.reload()
  await expect(page.getByTestId('block-shop')).toBeVisible()
  expect(await attr(page)).toBe('normal')
  expect(await ppm(page)).toBeCloseTo(1.1, 6)
})

test('„Gęsta”: przyciski wyglądają na ≤ 32 px, pole 34 px, a pole dotyku przycisku to ≥ 44 × 44 (pseudoelement); „Zwykła” – 44 px', async ({ page }) => {
  await open(page)
  // The day opens scrolled to now: the controls' row is the first of the content (10 px of padding over it – the room of the button's reach).
  await page.getByTestId('day-scroll').evaluate((el) => void (el.scrollTop = 0))
  const add = await boxOf(page, 'day-add')
  expect(add.height).toBeLessThanOrEqual(32)
  expect(add.height).toBeGreaterThanOrEqual(28)
  const wake = await boxOf(page, 'day-wake')
  expect(wake.height).toBeGreaterThanOrEqual(30)
  expect(wake.height).toBeLessThanOrEqual(36)
  expect(await page.getByTestId('day-wake').evaluate((el) => getComputedStyle(el).fontSize)).toBe('16px')
  // The reach: over and under the button out to 44 pt – a finger there takes the button (7 px over and under a 30 px high one; 8 – the box's border counts).
  const cx = add.x + add.width / 2
  expect(await under(page, cx, add.y - 6, 'day-add')).toBe(true)
  expect(await under(page, cx, add.y + add.height + 6, 'day-add')).toBe(true)
  // Far from it – nothing of the button.
  expect(await under(page, cx, add.y - 12, 'day-add')).toBe(false)
  // The area is 44 pt high and at least 44 pt wide: a wide button reaches no further aside, a narrow one (the arrow ‹) does out to 44.
  const reach = (id: string) =>
    page.getByTestId(id).evaluate((el) => {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el, '::after')
      const out = (v: string) => Math.max(0, -parseFloat(v))
      return { width: r.width + out(s.left) + out(s.right), height: r.height + out(s.top) + out(s.bottom), content: s.content }
    })
  const wide = await reach('day-add')
  expect(wide.content).toBe('""')
  expect(wide.height).toBeGreaterThanOrEqual(43.5)
  expect(wide.width).toBeGreaterThanOrEqual(43.5)
  // The day's row: the area is the row's 39 px high (D904), 44 wide.
  const arrow = await reach('day-prev')
  expect(arrow.height).toBeGreaterThanOrEqual(38.5)
  expect(arrow.width).toBeGreaterThanOrEqual(43.5)

  await chooseDensity(page, 'Zwykła')
  await page.getByTestId('day-scroll').evaluate((el) => void (el.scrollTop = 0))
  expect((await boxOf(page, 'day-add')).height).toBeGreaterThanOrEqual(43.5)
  expect((await boxOf(page, 'day-wake')).height).toBeGreaterThanOrEqual(43.5)
  expect(await page.getByTestId('day-add').evaluate((el) => getComputedStyle(el, '::after').content)).toBe('none')
})

test('„Gęsta”: typ dnia, pobudka i „+ Blok” w jednym wierszu; budżet w drugim (litery pul G E B C zamiast „?”); „Zwykła” – wiersze jak w 1.48.0 (budżet nad przyciskami)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await open(page)
  await page.getByTestId('day-scroll').evaluate((el) => void (el.scrollTop = 0))
  const row = await Promise.all(['day-type', 'day-wake', 'day-add'].map((id) => boxOf(page, id)))
  expect(Math.max(...row.map(mid)) - Math.min(...row.map(mid)), 'type, wake and „+ Blok” on one line').toBeLessThanOrEqual(3)
  expect((await boxOf(page, 'day-add')).x).toBeGreaterThan(row[1]!.x + row[1]!.width)
  const summary = await boxOf(page, 'day-summary')
  // D978: the budget's line in short words in one row (30 px) – the „?” of the legend is the letters G E B C over the lanes, below that row, in the pools' column.
  expect(summary.height).toBeLessThanOrEqual(36)
  await expect(page.getByTestId('energy-legend-help')).toHaveCount(0)
  const letters = await boxOf(page, 'energy-legend-toggle')
  expect(letters.y, 'the letters over the lanes, under the budget row').toBeGreaterThanOrEqual(summary.y + summary.height - 0.5)
  expect(letters.x).toBeGreaterThan(summary.x + summary.width / 2)
  const dense = await boxOf(page, 'day-controls')
  const gap = await page.getByTestId('day-column').evaluate((el) => getComputedStyle(el).rowGap)
  expect(gap).toBe('8px')

  await chooseDensity(page, 'Zwykła')
  await page.getByTestId('day-scroll').evaluate((el) => void (el.scrollTop = 0))
  const letters2 = await boxOf(page, 'energy-legend-toggle')
  const summary2 = await boxOf(page, 'day-summary')
  expect(letters2.y, 'normal: the letters under the budget line').toBeGreaterThanOrEqual(summary2.y + summary2.height - 0.5)
  expect(await page.getByTestId('day-column').evaluate((el) => getComputedStyle(el).rowGap)).toBe('12px')
  expect((await boxOf(page, 'day-controls')).height).toBeGreaterThanOrEqual(dense.height)
})

test('„Gęsta”: uchwyt pul ma pole dotyku ≥ 44 × 44 i działa; pas 34 px', async ({ page }) => {
  await open(page)
  const hit = await page.getByTestId('pools-hide').evaluate((el) => {
    const r = el.querySelector('span[aria-hidden="true"]')!.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height }
  })
  expect(hit.width).toBeGreaterThanOrEqual(43.5)
  expect(hit.height).toBeGreaterThanOrEqual(43.5)
  const panel = await boxOf(page, 'pools-panel')
  expect(panel.width).toBeCloseTo(34, 0)
  // The area starts at the strip's left edge and ends in the page's own right padding (16 px) – never over the axis' tiles.
  expect(hit.x).toBeGreaterThanOrEqual(panel.x - 1.5)
  expect(hit.x + hit.width).toBeLessThanOrEqual(panel.x + panel.width + 16 + 0.5)
  await page.getByTestId('pools-hide').click()
  await expect(page.getByTestId('energy-track')).toHaveCount(0)
  await expect(page.getByTestId('pools-show')).toBeVisible()
})

test('„Gęsta”: przyciski „Segmented” (Rozmiar tekstu, Gęstość) mają pole dotyku 44 px – brzeg pola tuż nad i pod przyciskiem trafia w przycisk (pudełko grupy nie ucina)', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  const radio = page.getByTestId('phone-density-pick').getByRole('radio', { name: 'Zwykła' })
  await radio.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const b = (await radio.boundingBox())!
  expect(b.height, 'the radio is 44 px high').toBeGreaterThanOrEqual(43.5)
  const cx = b.x + b.width / 2
  const hit = (y: number) => page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('[role="radio"]')?.textContent, [cx, y] as const)
  // 5 px inside the 44 px box on each side: a 30 px button whose reach the group's box clips would miss the point.
  expect(await hit(b.y + 5)).toBe('Zwykła')
  expect(await hit(b.y + b.height - 5)).toBe('Zwykła')
})

test('„Gęsta”, notki dnia puste: „+ Blok” stoi przy prawej krawędzi wiersza (nie zwija się pod typ dnia i pobudkę)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await open(page)
  await page.getByTestId('day-scroll').evaluate((el) => void (el.scrollTop = 0))
  expect(await page.getByTestId('day-head-notes').evaluate((el) => el.childElementCount === 0 || el.getBoundingClientRect().width === 0).catch(() => true)).toBe(true)
  const add = await boxOf(page, 'day-add')
  const row = await boxOf(page, 'day-controls')
  expect(add.x + add.width, '„+ Blok” at the right edge of the row').toBeGreaterThanOrEqual(row.x + row.width - 1)
})

test('„Gęsta”: „Potwierdź (N)” i „▸” – pola dotyku sąsiadów się nie nakładają (brzeg „Potwierdź” trafia w „Potwierdź”), odstęp ≥ 8 px', async ({ page }) => {
  // The block to confirm stands at the very start of the logical day (04:00, 5 min); the page's clock at 15:00 (ZT1) – past at any hour of the run
  // (T5222: at 05:00 it was not past yet from 04:00 to 05:15, and the test failed in a run of that hour).
  await page.setViewportSize({ width: 390, height: 780 })
  await open(page, undefined, { today: [...BLOCKS.today, { id: 'early', categoryId: 'inne', name: 'Poranek', startMin: LOGICAL_DAY_START_MIN, durationMin: 5, fixed: false, origin: 'user' }] }, runDayAt())
  await expect(page.getByTestId('confirm-past')).toBeVisible()
  await page.getByTestId('confirm-past').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const ok = await boxOf(page, 'confirm-past')
  const more = await boxOf(page, 'confirm-past-more')
  expect(more.x - (ok.x + ok.width), 'the gap of the pair').toBeGreaterThanOrEqual(7.5)
  const y = mid(ok)
  // The last pixel of „Potwierdź (N)” and the first of „▸” – each takes its own.
  expect(await under(page, ok.x + ok.width - 1, y, 'confirm-past')).toBe(true)
  expect(await under(page, more.x + 1, y, 'confirm-past-more')).toBe(true)
  // Between them the reach of „▸” (6 px aside a 32 px button) stays inside the gap.
  expect(await under(page, ok.x + ok.width + 1, y, 'confirm-past')).toBe(false)
})

const hs = (page: Page, id: string) => page.getByTestId(id).evaluate((el) => getComputedStyle(el).fontSize)
const after = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((el) => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el, '::after')
    const out = (v: string) => Math.max(0, -parseFloat(v))
    return { content: s.content, width: r.width + out(s.left) + out(s.right), height: r.height + out(s.top) + out(s.bottom) }
  })

test('„Gęsta” po scaleniu z górą (D898, D904): pasek „Teraz” 40 px (+ linia), wiersz daty 40 px, menu 56 px, przyciski paska 30 px, ikony wiersza 32 px; pole dotyku ≥ 44 poziomo, w pionie nie poza wiersz', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await open(page)
  await expect(page.getByTestId('phone-sync')).toBeVisible()
  // The bar's row: 40 px and its line (1 px) – the day's row has the line in its 40 px.
  expect((await boxOf(page, 'phone-header')).height, 'the bar „Teraz”').toBeCloseTo(41, 0)
  expect((await boxOf(page, 'day-head')).height, 'the day’s row').toBeCloseTo(40, 0)
  expect((await boxOf(page, 'phone-nav-panel')).height, 'the menu').toBeCloseTo(56, 0)
  // Looking small: the bar's buttons 30 px, the icons of the row 32 × 32.
  expect((await boxOf(page, 'bar-phone-open')).height).toBeCloseTo(30, 0)
  expect((await boxOf(page, 'phone-sync')).height).toBeCloseTo(30, 0)
  for (const id of ['day-prev', 'day-next', 'day-menu', 'phone-top-hide']) {
    const b = await boxOf(page, id)
    expect(b.width, `${id} width`).toBeCloseTo(32, 0)
    expect(b.height, `${id} height`).toBeCloseTo(32, 0)
  }
  // The area of ‹ › ⋯: 44 wide, no higher than the row's 39 px (its line apart) – over the bar above and the day below it is none (T4498, T4901).
  for (const id of ['day-prev', 'day-next', 'day-menu']) {
    const a = await after(page, id)
    expect(a.content, id).toBe('""')
    expect(a.width, `${id} area width`).toBeGreaterThanOrEqual(43.5)
    expect(a.height, `${id} area height`).toBeLessThanOrEqual(39.5)
  }
  // The icon of the top has its own area (A: a span 44 × 39) – the general reach does not double it.
  expect((await after(page, 'phone-top-hide')).content).toBe('none')
  const hit = await page.getByTestId('phone-top-hide').evaluate((el) => {
    const r = el.querySelector('span[aria-hidden="true"]')!.getBoundingClientRect()
    return { width: r.width, height: r.height }
  })
  expect(hit.width).toBeGreaterThanOrEqual(43.5)
  expect(hit.height).toBeGreaterThanOrEqual(38.5)
  // D1006: the line's reach is its own pseudo-element – 13 px over its strip (never under it, over the menu's places).
  expect((await after(page, 'phone-nav-hide')).content).toBe('""')
})

/** Who takes each pixel of the day's row (`ids` in the row's order) – each button's pixels one run, its own box its own, the reach of ‹ and „⋯” where the row says. */
async function scanRow(page: Page, ids: string[]): Promise<void> {
  const row = await boxOf(page, 'day-head')
  const y = row.y + 20
  // Who takes each pixel of the row's line.
  const owners = await page.evaluate(
    ([x0, x1, y, ids]) => {
      const out: Array<string | null> = []
      for (let x = x0!; x < x1!; x += 1) out.push((ids as string[]).find((id) => document.elementFromPoint(x, y as number)?.closest(`[data-testid="${id}"]`)) ?? null)
      return out
    },
    [Math.floor(row.x), Math.ceil(row.x + row.width), y, ids] as const
  )
  // In the order of the row, none twice apart: a button's pixels are one run (a later one's area lying over an earlier one's would split it).
  const runs = owners.reduce<string[]>((acc, o, i) => (o && o !== owners[i - 1] ? [...acc, o] : acc), [])
  expect(runs).toEqual(ids)
  // Its own box is its own (the icon's – except the 1 px its neighbour's reach takes, within the inner 4 px).
  for (const id of ids) {
    const b = await boxOf(page, id)
    const inner = id === 'day-title' ? 8 : 2
    const from = Math.ceil(b.x + inner) - Math.floor(row.x)
    const to = Math.floor(b.x + b.width - inner) - Math.floor(row.x)
    expect(owners.slice(from, to).every((o) => o === id), `${id} owns its box`).toBe(true)
  }
  // 44 pt aside each: ‹ from its left reaches 6 px left of its box, „⋯” – 6 right.
  const prev = await boxOf(page, 'day-prev')
  expect(owners[Math.floor(prev.x - 5) - Math.floor(row.x)]).toBe('day-prev')
  // ‹ and › 4 px in the date's padding (their reach lies over it): the date's text is untouched.
  expect(owners[Math.floor(prev.x + prev.width + 4) - Math.floor(row.x)], '‹ reaches 6 px right').toBe('day-prev')
  const next = await boxOf(page, 'day-next')
  expect(owners[Math.ceil(next.x - 4) - Math.floor(row.x)], '› reaches 6 px left').toBe('day-next')
  const menu = await boxOf(page, 'day-menu')
  expect(owners[Math.ceil(menu.x + menu.width + 4) - Math.floor(row.x)]).toBe('day-menu')
}

test('„Gęsta”: w wierszu daty ‹ data › ikona ⋯ – każdy przycisk bierze swój obszar, nikt nie kradnie dotyku sąsiadowi (elementFromPoint po wierszu)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await open(page)
  const ids = ['day-prev', 'day-title', 'day-next', 'phone-top-hide', 'day-menu']
  await scanRow(page, ids)
  // The z-index of ‹ › stays in the row (its own stacking context).
  expect(await page.getByTestId('day-head').evaluate((el) => getComputedStyle(el).isolation)).toBe('isolate')
  // The vertical area too (3 px over and under the 32 px – the row's 39): the date's button cuts its words inside, so it does not clip its own area.
  for (const id of ['day-title', 'day-prev']) {
    const b = await boxOf(page, id)
    expect(await under(page, b.x + b.width / 2, b.y - 3, id), `${id} over`).toBe(true)
    expect(await under(page, b.x + b.width / 2, b.y + b.height + 3, id), `${id} under`).toBe(true)
  }
})

test('„Gęsta”: dzień otwarty z „Tydzień” – „← Tydzień” i „‹” nie zabierają sobie dotyku (odstęp ≥ zasięg, T4942)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await open(page)
  await page.getByTestId('phone-nav-week').click()
  await page.locator('button[data-testid^="week-day-20"]').first().click()
  await expect(page.getByTestId('day-back')).toBeVisible()
  const back = await boxOf(page, 'day-back')
  const prev = await boxOf(page, 'day-prev')
  expect(prev.x - (back.x + back.width), 'the gap of „← Tydzień” and „‹”').toBeGreaterThanOrEqual(7.5)
  await scanRow(page, ['day-back', 'day-prev', 'day-title', 'day-next', 'phone-top-hide', 'day-menu'])
})

test('„Zwykła” po scaleniu z górą (D899): pasek „Teraz”, wiersz daty i dolne menu mają wymiary 1.48.0 – przyciski 44 px, wiersz ≥ 52 px, miejsca menu ≥ 52 px, ikony 22, podpisy 11, „+” 48 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await open(page, 'normal')
  await expect(page.getByTestId('phone-sync')).toBeVisible()
  // The bar: its buttons 44 px (the line's, the sync's).
  expect((await boxOf(page, 'bar-phone-open')).height).toBeGreaterThanOrEqual(43.5)
  expect((await boxOf(page, 'phone-sync')).height).toBeGreaterThanOrEqual(43.5)
  expect((await boxOf(page, 'phone-header')).height).toBeGreaterThanOrEqual(44 + 12)
  // The day's row: 52 px at least, the buttons 44 × 44 – the icon of the top a 44 px button, its area its own box.
  expect((await boxOf(page, 'day-head')).height).toBeGreaterThanOrEqual(51.5)
  for (const id of ['day-prev', 'day-next', 'day-menu', 'phone-top-hide']) {
    const b = await boxOf(page, id)
    expect(b.width, `${id} width`).toBeGreaterThanOrEqual(43.5)
    expect(b.height, `${id} height`).toBeGreaterThanOrEqual(43.5)
    expect((await after(page, id)).content, `${id}: no reach of „Gęsta”`).toBe('none')
  }
  const hit = await page.getByTestId('phone-top-hide').evaluate((el) => {
    const b = el.getBoundingClientRect()
    const r = el.querySelector('span[aria-hidden="true"]')!.getBoundingClientRect()
    return { dx: r.width - b.width, dy: r.height - b.height }
  })
  expect(Math.abs(hit.dx) + Math.abs(hit.dy), 'the icon’s area is its box').toBeLessThanOrEqual(1)
  // The menu: places ≥ 52 px, icons 22, labels 11 – „+ Dodaj” too, one of six equal places (D951); the line's strip and the button of the menu away as in D898.
  expect((await boxOf(page, 'phone-nav')).height).toBeGreaterThanOrEqual(51.5)
  for (const id of ['phone-nav-today', 'phone-nav-week', 'phone-nav-quick', 'phone-nav-requests', 'phone-nav-search', 'phone-nav-more']) {
    const b = await boxOf(page, id)
    expect(b.height, `${id} height`).toBeGreaterThanOrEqual(51.5)
    expect(b.width, `${id} width`).toBeGreaterThanOrEqual(43.5)
    expect(await hs(page, id), `${id} label`).toBe('11px')
    const svg = await page.getByTestId(id).locator('svg').boundingBox()
    expect(svg!.width).toBeCloseTo(22, 0)
    expect(svg!.height).toBeCloseTo(22, 0)
  }
  expect((await boxOf(page, 'phone-nav-grip')).height).toBeCloseTo(7, 0)
})

test('„Gęsta”: przyciski paska „Teraz” (linia, stan synchronizacji) mają pole dotyku do wysokości paska (40 px, T4945) – brzeg pola trafia w przycisk, poza paskiem nie', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await open(page)
  await expect(page.getByTestId('phone-sync')).toBeVisible()
  const header = await boxOf(page, 'phone-header')
  for (const id of ['bar-phone-open', 'phone-sync']) {
    const b = await boxOf(page, id)
    const x = b.x + b.width / 2
    const a = await after(page, id)
    expect(a.height, `${id}: the area is the bar's own height`).toBeGreaterThanOrEqual(39.5)
    expect(a.height, id).toBeLessThanOrEqual(40.5)
    // 4 px over and under the button (inside the area of 5): the button's.
    expect(await under(page, x, b.y - 4, id), `${id} over`).toBe(true)
    expect(await under(page, x, b.y + b.height + 4, id), `${id} under`).toBe(true)
    // Under the bar's line (the row of the day) it is not the button's.
    expect(await under(page, x, header.y + header.height + 3, id), `${id} under the bar`).toBe(false)
  }
})
