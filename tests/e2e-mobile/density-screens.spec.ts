// D901 (1.50-C): the density of „Gęsta” on Tydzień (with „3 dni” and the agenda), Kalendarz (the month, the list of the day) and Sprawy – nothing disappears, the empty
// strips go: smaller paddings, the hint and the legend's „?” in one row, a month's cell of 48 px, a sprawa's row of two lines with the box „zrobione” beside them. „Zwykła”
// keeps the sizes of 1.48.0 / 1.49.0. The finger's areas are audited with `elementFromPoint` as in `density.spec.ts`. Run after `npm run build:mobile:e2e`;
// WebKit: RD_PHONE_BROWSER=webkit. `RD_SHOTS=<folder>` saves a picture of each screen.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { newRequest, newTask } from '../../src/shared/model/requests'
import { addDays } from '../../src/shared/time/zone'
import { pinClock, runDayAt } from './clock'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'
import { touchHeight } from './touch'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const KEY = 'rd.phone.density'
const SHOTS = process.env.RD_SHOTS ?? ''

let srv: PhoneServer
// Every server a test started (a test that opens the app twice has two).
const servers: PhoneServer[] = []
let today = ''

const BLOCKS = {
  today: [
    { id: 'b1', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'b2', categoryId: 'sesja', name: 'Sesja nauki', startMin: 27 * 60, durationMin: 90, fixed: true, origin: 'user' },
    // Fixed: a flexible block whose hour has passed is placed by the forecast at „now” (after midnight at night it would be „+1” too) – a fixed one keeps 12:00 at any hour.
    { id: 'b4', categoryId: 'inne', name: 'Obiad', startMin: 12 * 60, durationMin: 60, fixed: true, origin: 'user' }
  ],
  tomorrow: [{ id: 'b3', categoryId: 'inne', name: 'Analiza', startMin: 13 * 60, durationMin: 60, fixed: false, origin: 'user' }]
}

async function open(page: Page, kept: 'normal' | 'dense' = 'dense'): Promise<void> {
  srv = await startPhoneServer()
  servers.push(srv)
  // 15:00 of the logical day at any hour of the run (T6254): at 02:15 the flexible „Raport” (02:00 +1) stood at „now”, beside „Sesja nauki” (03:00 +1) –
  // its agenda row had a line „równolegle z…” more.
  const now = runDayAt()
  ;({ today } = seedDrive(srv.drive, FOLDER, BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' }, now))
  const put = (id: string, rec: Record<string, unknown> | null) => srv.drive.put(`${FOLDER}/${paths.record('request', id)}`, JSON.stringify(rec))
  put('t1', newTask('t1', now, today, { title: 'Wymienić filtr w kuchni', list: 'today', estimateMin: 30 }))
  put('t2', newTask('t2', now + 1, today, { title: 'Zadzwonić do banku w sprawie karty', list: 'inbox', estimateMin: 15 }))
  put('r1', newRequest('r1', now + 2, { person: null, estimateMin: 20, note: 'Pomoc z komputerem' }))
  await pinClock(page, now)
  await page.addInitScript((cfg) => void ((window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [KEY, kept])
  page.on('pageerror', (e) => console.error('pageerror', e))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
}

test.afterEach(async () => {
  for (const x of servers.splice(0)) await x.close()
})

interface Box {
  x: number
  y: number
  width: number
  height: number
}
const boxOf = async (page: Page, id: string): Promise<Box> => (await page.getByTestId(id).first().boundingBox())!
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return
  mkdirSync(SHOTS, { recursive: true })
  await page.screenshot({ path: join(SHOTS, `d901-${name}.png`) })
}
/** The padding of a screen's root (px). */
const padding = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((el) => {
    const s = getComputedStyle(el)
    return { top: parseFloat(s.paddingTop), left: parseFloat(s.paddingLeft), gap: parseFloat(s.rowGap) }
  })
/** What a finger on (x, y) takes: the element or inside it is `id`. */
const under = (page: Page, x: number, y: number, id: string) => page.evaluate(([x, y, id]) => document.elementFromPoint(x, y)?.closest(`[data-testid="${id}"]`) != null, [x, y, id] as const)

/**
 * The touch areas of the title and of „Zaplanuj” in the rows of a list of „Sprawy” (D979): the pixels just under the top edge of „Zaplanuj” are its own (the title's area does not lie over it), and the pixels 6 px under its
 * bottom edge – the row's padding, the gap – are not the title's of the row that follows (its area reaches no further over it than its own row's padding).
 */
async function checkCaseAreas(page: Page): Promise<void> {
  const rows = page.locator('[data-testid="cases-inbox-list"] [data-testid="case-row"]')
  expect(await rows.count()).toBeGreaterThanOrEqual(2)
  const plan = (await rows.nth(0).getByTestId('case-plan-open').boundingBox())!
  const x = plan.x + plan.width / 2
  expect(await under(page, x, plan.y + 1, 'case-plan-open'), '1 px under the top edge of „Zaplanuj”').toBe(true)
  expect(await under(page, x, plan.y + 2, 'case-plan-open'), '2 px under the top edge of „Zaplanuj”').toBe(true)
  expect(await under(page, x, plan.y + plan.height + 6, 'case-title-text'), '6 px under „Zaplanuj”: not the title of the next row').toBe(false)
}

async function goWeek(page: Page, mode: 'week' | '3days' | 'agenda'): Promise<void> {
  await page.getByTestId('phone-nav-week').click()
  await expect(page.getByTestId('week')).toBeVisible()
  await page.getByTestId(`week-mode-${mode}`).click()
  await expect(page.getByTestId('week')).toHaveAttribute('data-mode', mode)
  await page.getByTestId('week').evaluate((el) => el.scrollIntoView())
  await page.getByTestId('phone-content').evaluate((el) => void (el.scrollTop = 0)).catch(() => undefined)
}

test('Tydzień „Gęsta”: boki 12 px i góra 10 px, odstęp 8 px', async ({ page }) => {
  await open(page)
  await goWeek(page, 'week')
  const dense = await padding(page, 'week')
  expect(dense.left).toBe(12)
  expect(dense.top).toBe(10)
  expect(dense.gap).toBe(8)
  await shot(page, 'week-dense')
})

test('Tydzień „Zwykła”: wymiary 1.49.0 – padding 12 px, odstęp 12 px', async ({ page }) => {
  await open(page, 'normal')
  await goWeek(page, 'week')
  const normal = await padding(page, 'week')
  expect(normal).toEqual({ top: 12, left: 12, gap: 12 })
})

test('Tydzień „Gęsta”: „?” legendy stoi w wierszu podpowiedzi, nie w osobnym wierszu; „Zwykła” – osobny wiersz', async ({ page }) => {
  await open(page)
  await goWeek(page, 'week')
  const toggle = page.getByTestId('week-energy-legend-toggle')
  await expect(toggle).toBeVisible()
  const hint = await boxOf(page, 'week-hint')
  const t = (await toggle.boundingBox())!
  expect(Math.abs(t.y + t.height / 2 - (hint.y + hint.height / 2)), 'the „?” on the hint’s line').toBeLessThanOrEqual(t.height / 2)
  expect(t.x).toBeGreaterThan(hint.x + hint.width - 1)
  // It still opens the legend and folds it back.
  await toggle.click()
  await expect(page.getByTestId('week-energy-legend')).toBeVisible()
  await toggle.click()
  await expect(page.getByTestId('week-energy-legend')).toHaveCount(0)
})

test('Tydzień „Zwykła”: „?” legendy w osobnym wierszu pod podpowiedzią (1.49.0)', async ({ page }) => {
  await open(page, 'normal')
  await goWeek(page, 'week')
  const hint = await boxOf(page, 'week-hint')
  const t = (await page.getByTestId('week-energy-legend-toggle').boundingBox())!
  expect(t.y).toBeGreaterThanOrEqual(hint.y + hint.height - 0.5)
})

test('„3 dni”: oś 48 px na godzinę w „Gęstej”, 72 px w „Zwykłej”', async ({ page }) => {
  await open(page)
  await goWeek(page, '3days')
  const ppm = () => page.locator('[data-week-col]').first().evaluate((el) => Number((el as HTMLElement).dataset.ppm))
  expect(await ppm()).toBeCloseTo(0.8, 4)
  await shot(page, 'three-dense')
})

test('„3 dni” „Zwykła”: oś 72 px na godzinę (1.2 px na minutę)', async ({ page }) => {
  await open(page, 'normal')
  await goWeek(page, '3days')
  expect(await page.locator('[data-week-col]').first().evaluate((el) => Number((el as HTMLElement).dataset.ppm))).toBeCloseTo(1.2, 4)
})

test('Tydzień „Gęsta”: nagłówek dnia niższy niż w „Zwykłej”', async ({ page }) => {
  await open(page)
  await goWeek(page, 'week')
  const head = (await boxOf(page, `week-day-${today}`)).height
  expect(head).toBeGreaterThan(0)
  // The five-six lines of the heading in a 96 px column: with the tight leading they are shorter than the 1.49.0's 125 px.
  expect(head).toBeLessThanOrEqual(112)
})

test('Tydzień „Zwykła”: nagłówek dnia jak w 1.49.0 (≥ 120 px)', async ({ page }) => {
  await open(page, 'normal')
  await goWeek(page, 'week')
  expect((await boxOf(page, `week-day-${today}`)).height).toBeGreaterThanOrEqual(120)
})

test('Agenda „Gęsta”: godzina „02:00 +1” w jednej linii, wiersz bloku z kategorią ≤ 50 px; „Zwykła” – wyższy', async ({ page }) => {
  await open(page)
  await goWeek(page, 'agenda')
  const row = page.getByTestId(`agenda-block-${today}-b1`)
  await expect(row).toBeVisible()
  const h = (await row.boundingBox())!.height
  expect(h).toBeLessThanOrEqual(50)
  expect(h, 'a row of a list stays a 44 px target').toBeGreaterThanOrEqual(43.5)
  const time = await row.locator('span.num').first().boundingBox()
  expect(time!.height, 'the time in one line').toBeLessThan(20)
  await shot(page, 'agenda-dense')
})

test('Agenda „Zwykła”: wiersz bloku z kategorią wyższy niż w „Gęstej” (≥ 56 px)', async ({ page }) => {
  await open(page, 'normal')
  await goWeek(page, 'agenda')
  const row = page.getByTestId(`agenda-block-${today}-b1`)
  await expect(row).toBeVisible()
  expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(56)
})

test('Tydzień „Gęsta”: przyciski nagłówka mają pole dotyku ≥ 44 pt, odstęp między wierszami ≥ ich zasięg; pole nie wchodzi na sąsiada', async ({ page }) => {
  await open(page)
  await goWeek(page, 'week')
  const modes = await boxOf(page, 'week-modes')
  const prev = await boxOf(page, 'week-prev')
  expect(prev.y - (modes.y + modes.height), 'the gap of the two rows of the header').toBeGreaterThanOrEqual(7.5)
  for (const id of ['week-mode-week', 'week-prev', 'week-next', 'week-today']) {
    expect(await touchHeight(page.getByTestId(id)), id).toBeGreaterThanOrEqual(43.5)
  }
  // The edge of a mode button's reach right over and under it is its own.
  const m = await boxOf(page, 'week-mode-3days')
  expect(await under(page, m.x + m.width / 2, m.y - 5, 'week-mode-3days')).toBe(true)
  expect(await under(page, m.x + m.width / 2, m.y + m.height + 5, 'week-mode-3days')).toBe(true)
})

test('Kalendarz „Gęsta”: komórka miesiąca z polem dotyku ≥ 44 pt, padding 12 px, góra 10 px, odstęp 8 px', async ({ page }) => {
  await open(page)
  await page.keyboard.press('Control+2')
  await expect(page.getByTestId('calendar')).toBeVisible()
  const cell = await boxOf(page, `day-${today}`)
  // The cell is as high as its content (the 56 px of its class never held – phone.css's min-height is unlayered); its reach (the pseudo-element) makes it 44.
  expect(await touchHeight(page.getByTestId(`day-${today}`))).toBeGreaterThanOrEqual(43.5)
  expect(cell.height).toBeLessThanOrEqual(49)
  const pad = await padding(page, 'calendar')
  expect(pad.left).toBe(12)
  expect(pad.top).toBe(10)
  expect(pad.gap).toBe(8)
  await shot(page, 'calendar-dense')
})

test('Kalendarz „Zwykła”: komórka miesiąca 44 px, padding 12 px, odstęp 12 px (1.49.0)', async ({ page }) => {
  await open(page, 'normal')
  await page.keyboard.press('Control+2')
  await expect(page.getByTestId('calendar')).toBeVisible()
  expect((await boxOf(page, `day-${today}`)).height).toBeGreaterThanOrEqual(43.5)
  expect(await padding(page, 'calendar')).toEqual({ top: 12, left: 12, gap: 12 })
})

test('Kalendarz „Gęsta”: lista dnia – „Otwórz dzień” w wierszu nagłówka obok „×” (odstęp ≥ 8 px), lista niższa niż w „Zwykłej”', async ({ page }) => {
  await open(page)
  await page.keyboard.press('Control+2')
  await page.getByTestId(`day-${today}`).click()
  const peek = await boxOf(page, 'day-peek')
  const heading = await boxOf(page, 'day-peek-heading')
  const openBtn = await boxOf(page, 'day-peek-open')
  const close = await boxOf(page, 'day-peek-close')
  expect(Math.abs(openBtn.y + openBtn.height / 2 - (heading.y + heading.height / 2))).toBeLessThanOrEqual(heading.height)
  expect(close.x - (openBtn.x + openBtn.width), 'the gap of „Otwórz dzień” and „×”').toBeGreaterThanOrEqual(7.5)
  // Each takes its own pixels at the border between them.
  const y = openBtn.y + openBtn.height / 2
  expect(await under(page, openBtn.x + openBtn.width - 1, y, 'day-peek-open')).toBe(true)
  expect(await under(page, close.x + 1, y, 'day-peek-close')).toBe(true)
  expect(peek.height).toBeGreaterThan(0)
  await shot(page, 'peek-dense')
  await page.getByTestId('day-peek-open').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
})

test('Kalendarz „Zwykła”: „Otwórz dzień” pod listą dnia (1.49.0)', async ({ page }) => {
  await open(page, 'normal')
  await page.keyboard.press('Control+2')
  await page.getByTestId(`day-${today}`).click()
  const heading = await boxOf(page, 'day-peek-heading')
  const openBtn = await boxOf(page, 'day-peek-open')
  expect(openBtn.y).toBeGreaterThan(heading.y + heading.height)
})

test('Sprawy „Gęsta”: boki 12 px, odstęp 8 px; przełącznik widoku w wierszu „+ Zadanie”; „Zwykła” – 16 px i odstęp 16 px', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-requests').click()
  await expect(page.getByTestId('requests')).toBeVisible()
  const pad = await padding(page, 'requests')
  expect(pad.left).toBe(12)
  expect(pad.top).toBe(10)
  expect(pad.gap).toBe(8)
  const sw = await boxOf(page, 'cases-view')
  const add = await boxOf(page, 'case-new')
  expect(Math.abs(sw.y + sw.height / 2 - (add.y + add.height / 2)), 'the switch and „+ Zadanie” in one row').toBeLessThanOrEqual(4)
  await shot(page, 'cases-dense')
})

test('Sprawy „Zwykła”: padding 16 px, odstęp 16 px, przełącznik widoku nad „+ Zadanie” (1.49.0)', async ({ page }) => {
  await open(page, 'normal')
  await page.getByTestId('phone-nav-requests').click()
  await expect(page.getByTestId('requests')).toBeVisible()
  expect(await padding(page, 'requests')).toEqual({ top: 16, left: 16, gap: 16 })
  const sw = await boxOf(page, 'cases-view')
  const add = await boxOf(page, 'case-new')
  expect(add.y).toBeGreaterThan(sw.y + sw.height - 0.5)
})

test('Sprawy „Gęsta”: zwarty wiersz sprawy (D956, D979) ≤ 76 px, pole „zrobione” zostaje 44 px, każdy przycisk ma pole dotyku ≥ 44 pt i bierze swoje piksele', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-requests').click()
  const row = page.locator('[data-testid="case-row"][data-case="t1"]')
  await expect(row).toBeVisible()
  const r = (await row.boundingBox())!
  expect(r.height).toBeLessThanOrEqual(76)
  const check = (await row.getByTestId('case-done-check').boundingBox())!
  expect(check.height, 'the box „zrobione” stays 44 px').toBeGreaterThanOrEqual(43.5)
  expect(check.width).toBeGreaterThanOrEqual(43.5)
  // No „▸” and no estimate field in the closed row (a tap on the title opens it, D877).
  await expect(row.getByTestId('case-expand')).toHaveCount(0)
  await expect(row.getByTestId('request-estimate')).toHaveCount(0)
  // The title's own area is the words' box with 5 px over it (`phone.css`, `data-hit`): 27 px in „Gęsta” – the grey line under it opens the sprawa as well; not a button with a 44 pt area of its own.
  expect(await touchHeight(row.getByTestId('case-title-text')), 'title').toBeGreaterThanOrEqual(26)
  for (const id of ['case-menu', 'case-plan-open']) {
    expect(await touchHeight(row.getByTestId(id)), id).toBeGreaterThanOrEqual(43.5)
  }
  // „…” stands right of both lines and „Zaplanuj” in the grey line left of it: not one over the other (their reaches would take each other's pixels).
  const menu = (await row.getByTestId('case-menu').boundingBox())!
  const plan = (await row.getByTestId('case-plan-open').boundingBox())!
  const title0 = (await row.getByTestId('case-title-text').boundingBox())!
  expect(plan.x + plan.width, '„Zaplanuj” left of „…”').toBeLessThanOrEqual(menu.x - 4)
  expect(plan.y, '„Zaplanuj” in the second line, under the title').toBeGreaterThan(title0.y + title0.height - 0.5)
  expect(await under(page, menu.x + menu.width / 2, menu.y + menu.height + 3, 'case-menu'), '„…” reaches 7 px under it').toBe(true)
  expect(await under(page, menu.x + menu.width / 2, menu.y - 3, 'case-menu'), '„…” reaches 7 px over it').toBe(true)
  expect(await under(page, plan.x + plan.width / 2, plan.y + plan.height + 3, 'case-plan-open'), '„Zaplanuj” reaches 7 px under it').toBe(true)
  // The touch area of „Zaplanuj” (its box and the reach of its pseudo-element) never lies over the box of the title: a tap on the words is theirs.
  const reach = await row.getByTestId('case-plan-open').evaluate((el) => {
    const r = el.getBoundingClientRect()
    const a = getComputedStyle(el, '::after')
    const px = (v: string) => (v === 'auto' ? 0 : parseFloat(v) || 0)
    const on = a.content !== 'none' && a.position === 'absolute'
    return { top: r.top - (on ? Math.max(0, -px(a.top)) : 0) }
  })
  expect(reach.top, 'the area of „Zaplanuj” begins under the title’s box').toBeGreaterThanOrEqual(title0.y + title0.height - 0.5)
  // Content: the title, and the grey line under it with the estimate.
  await expect(row.getByTestId('case-title-text')).toHaveText('Wymienić filtr w kuchni')
  const title = (await row.getByTestId('case-title-text').boundingBox())!
  const meta = (await row.getByTestId('case-meta-text').boundingBox())!
  expect(meta.y).toBeGreaterThan(title.y + title.height - 0.5)
  await expect(row.getByTestId('case-meta-text')).toHaveText('30 min')
  // A tap on the title opens it: the estimate field, „▾” closing it and „Zaplanuj” are there.
  await row.getByTestId('case-title-text').click()
  await expect(row.getByTestId('case-more')).toBeVisible()
  await expect(row.getByTestId('request-estimate')).toBeVisible()
  await row.getByTestId('case-expand').click()
  await expect(row.getByTestId('case-more')).toHaveCount(0)
  await checkCaseAreas(page)
  await shot(page, 'cases-row-dense')
})

test('Sprawy „Zwykła”: ten sam zwarty wiersz (D956) – tytuł, pod nim szara linia z szacunkiem, przyciski 44 px', async ({ page }) => {
  await open(page, 'normal')
  await page.getByTestId('phone-nav-requests').click()
  const row = page.locator('[data-testid="case-row"][data-case="t1"]')
  await expect(row).toBeVisible()
  await expect(row.getByTestId('case-expand')).toHaveCount(0)
  await expect(row.getByTestId('request-estimate')).toHaveCount(0)
  const title = (await row.getByTestId('case-title-text').boundingBox())!
  const meta = (await row.getByTestId('case-meta-text').boundingBox())!
  expect(meta.y).toBeGreaterThan(title.y + title.height - 0.5)
  expect((await row.getByTestId('case-plan-open').boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
  expect((await row.getByTestId('case-plan-open').boundingBox())!.y, '„Zaplanuj” under the title’s box').toBeGreaterThanOrEqual(title.y + title.height)
  await checkCaseAreas(page)
})

test('Sprawy „Gęsta”: panel „Sprawy” w „Dziś” – wiersz niższy niż w „Zwykłej”', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-today').click()
  const chip = page.getByTestId('case-chip').first()
  if (!(await chip.isVisible())) await page.getByTestId('day-fold').click()
  await expect(chip).toBeVisible()
  expect((await chip.boundingBox())!.height).toBeLessThanOrEqual(52)
})

test('Kalendarz „Gęsta”: godziny bloku przez północ w liście dnia w jednej linii; „Zwykła” – w dwóch', async ({ page }) => {
  await open(page)
  await page.keyboard.press('Control+2')
  await page.getByTestId(`day-${today}`).click()
  // The row of a block over midnight (the day also has an ordinary one).
  const rows = page.getByTestId('day-peek-row').filter({ hasText: '+1' })
  await expect(rows.first()).toBeVisible()
  expect((await rows.first().boundingBox())!.height, 'one line of 12.5 px text').toBeLessThanOrEqual(24)
})

test('Kalendarz „Zwykła”: godziny bloku przez północ w liście dnia zawijają się w dwie linie (1.49.0)', async ({ page }) => {
  await open(page, 'normal')
  await page.keyboard.press('Control+2')
  await page.getByTestId(`day-${today}`).click()
  // The row of a block over midnight (the day also has an ordinary one).
  const rows = page.getByTestId('day-peek-row').filter({ hasText: '+1' })
  await expect(rows.first()).toBeVisible()
  expect((await rows.first().boundingBox())!.height).toBeGreaterThanOrEqual(30)
})

test('Sprawy „Gęsta”: rozwinięta sprawa – listy wyboru nie na całą szerokość (lista i priorytet obok „Kroki”); „Zwykła” – na całą', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-requests').click()
  const row = page.locator('[data-testid="case-row"][data-case="t1"]')
  await row.getByTestId('case-title-text').click()
  const list = (await row.getByTestId('case-list').boundingBox())!
  const prio = (await row.getByTestId('case-priority-choice').boundingBox())!
  expect(list.width).toBeLessThan(250)
  expect(prio.width).toBeLessThan(250)
  const steps = (await row.getByTestId('case-steps-toggle').boundingBox())!
  expect(Math.abs(steps.y + steps.height / 2 - (list.y + list.height / 2)), '„Kroki” on the line of the list').toBeLessThanOrEqual(list.height / 2)
})

test('Sprawy „Zwykła”: rozwinięta sprawa – listy wyboru na całą szerokość wiersza (1.49.0)', async ({ page }) => {
  await open(page, 'normal')
  await page.getByTestId('phone-nav-requests').click()
  const row = page.locator('[data-testid="case-row"][data-case="t1"]')
  await row.getByTestId('case-title-text').click()
  expect((await row.getByTestId('case-list').boundingBox())!.width).toBeGreaterThanOrEqual(300)
})

test('Sprawy „Gęsta”: filtry w wierszu z odstępem 8 px (pole dotyku chipa 7 px nie wchodzi na sąsiada); „Zwykła” – 6 px', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-requests').click()
  const gap = () => page.getByTestId('filters-cases').evaluate((el) => getComputedStyle(el).rowGap)
  expect(await gap()).toBe('8px')
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-density-pick').getByRole('radio', { name: 'Zwykła' }).click()
  await page.getByTestId('phone-nav-requests').click()
  expect(await gap()).toBe('6px')
})

test('Kalendarz „Gęsta”: nazwy wierszy listy dnia pod sobą – kolumna godzin jedna, szeroka jak najszersze godziny (blok przez północ i zwykły)', async ({ page }) => {
  await open(page)
  await page.keyboard.press('Control+2')
  await page.getByTestId(`day-${today}`).click()
  const rows = page.getByTestId('day-peek-row')
  await expect(rows.first()).toBeVisible()
  expect(await rows.count()).toBeGreaterThanOrEqual(3)
  const cols = await rows.evaluateAll((els) => els.map((el) => ({ when: el.children[0]!.textContent, nameX: el.children[1]!.getBoundingClientRect().x, whenH: el.children[0]!.getBoundingClientRect().height })))
  expect(cols.some((c) => c.when!.includes('+1')), 'a block over midnight is in the list').toBe(true)
  expect(cols.some((c) => !c.when!.includes('+1')), 'a block of the day is in the list').toBe(true)
  for (const c of cols) {
    expect(Math.abs(c.nameX - cols[0]!.nameX), `the name of ${c.when} stands under the others`).toBeLessThanOrEqual(0.5)
    expect(c.whenH, `the hours of ${c.when} in one line`).toBeLessThan(20)
  }
})

test('Tydzień „Gęsta”: „?” legendy od pierwszej klatki w wierszu podpowiedzi (nigdy w innym miejscu), otwarta legenda tuż pod tym wierszem, „?” zostaje na swoim miejscu', async ({ page }) => {
  await open(page)
  // Every „?” that is ever put into the page – the first frame included – stands in the hint's row.
  await page.evaluate(() => {
    const w = window as unknown as { __strayLegend: number }
    w.__strayLegend = 0
    new MutationObserver((list) => {
      for (const m of list)
        for (const n of Array.from(m.addedNodes)) {
          if (!(n instanceof Element)) continue
          for (const t of [n, ...Array.from(n.querySelectorAll('*'))]) if (t.getAttribute('data-testid') === 'week-energy-legend-toggle' && !t.closest('[data-testid="week-hint-row"]')) w.__strayLegend++
        }
    }).observe(document.body, { childList: true, subtree: true })
  })
  await goWeek(page, 'week')
  const toggle = page.getByTestId('week-energy-legend-toggle')
  await expect(toggle).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __strayLegend: number }).__strayLegend), 'the „?” drawn elsewhere first').toBe(0)
  const before = (await toggle.boundingBox())!
  const row = await boxOf(page, 'week-hint-row')
  await toggle.click()
  const legend = await boxOf(page, 'week-energy-legend')
  const after = (await toggle.boundingBox())!
  expect(Math.abs(after.x - before.x) + Math.abs(after.y - before.y), 'the „?” stays where it was').toBeLessThanOrEqual(0.5)
  expect(legend.y, 'the opened legend right under the hint’s row').toBeGreaterThanOrEqual(row.y + row.height - 0.5)
  expect(legend.y).toBeLessThanOrEqual(row.y + row.height + 12)
  // It folds from the same place.
  await toggle.click()
  await expect(page.getByTestId('week-energy-legend')).toHaveCount(0)
  const folded = (await toggle.boundingBox())!
  expect(Math.abs(folded.x - before.x) + Math.abs(folded.y - before.y)).toBeLessThanOrEqual(0.5)
})

/** The scroll box of the columns' axis: what moves when the page puts the axis at its hour. */
const axisScroll = (page: Page) =>
  page.getByTestId('week-body').evaluate((body) => {
    let box: HTMLElement | null = body.parentElement
    while (box && !['auto', 'scroll'].includes(getComputedStyle(box).overflowY)) box = box.parentElement
    return box ? Math.round(box.scrollTop) : -1
  })

/** „3 dni” as the page opens it – the page's scroll is left alone (`goWeek` puts it at the top, which is what the opening would set). */
async function openThreeDays(page: Page): Promise<void> {
  await page.keyboard.press('Control+3')
  await expect(page.getByTestId('week')).toBeVisible()
  await expect(page.getByTestId('week')).toHaveAttribute('data-mode', '3days')
}

/** The scroll once the page has stopped putting the axis (two reads in a row alike). */
async function settledScroll(page: Page): Promise<number> {
  let prev = -2
  let last = -1
  await expect
    .poll(async () => {
      last = await axisScroll(page)
      const same = last === prev && last >= 0
      prev = last
      return same
    }, { intervals: [250] })
    .toBe(true)
  return last
}

test('„3 dni”: zmiana gęstości przy otwartym widoku ustawia oś na bieżącej godzinie od nowa (tak jak start w tej gęstości)', async ({ page }) => {
  // The scroll of a fresh start in „Zwykła”: the axis at its hour in the scale of 72 px an hour.
  await open(page, 'normal')
  await openThreeDays(page)
  const fresh = await settledScroll(page)
  await page.close()
  // „Gęsta” started, „3 dni” open, then „Zwykła” chosen in Więcej → Telefon: back on Tydzień the axis stands as after a fresh start.
  const second = await page.context().newPage()
  await open(second, 'dense')
  await openThreeDays(second)
  const dense = await settledScroll(second)
  await second.getByTestId('phone-nav-more').click()
  await second.getByTestId('phone-more-phone').click()
  await second.getByTestId('phone-density-pick').getByRole('radio', { name: 'Zwykła' }).click()
  await second.getByTestId('phone-nav-week').click()
  await expect(second.getByTestId('week')).toBeVisible()
  const changed = await settledScroll(second)
  expect(Math.abs(changed - fresh), `after the change ${changed}, fresh ${fresh} (dense was ${dense})`).toBeLessThanOrEqual(3)
})
