// D1114: telefon – przeszłość poprawiana na osi: pierwsze dotknięcie minionego bloku pokazuje duże uchwyty i pasek „Nie odbył się · Coś innego ▸ · Gotowe”,
// drugie otwiera jego arkusz (pola „Zaczął się · Skończył się”); luka „co tu było?” otwiera arkusz z gotowymi odpowiedziami; każda zmiana z „Cofnij”.
// Na 390 i 320 px i z tekstem 130 % nic nie jest ucięte, a pola dotyku mają ≥ 44 pt. Zegar: 11:05 dnia logicznego (ZT1).
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { paths } from '../../src/shared/data/paths'
import { undoneIds } from '../../src/shared/engine/facts'
import { placeLogical } from '../../src/shared/time/day'
import { pinClock, runDayAt } from './clock'
import { foldMorning, go } from './przegladPhone'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = 'test-results/mobile-przeszlosc'

let srv: PhoneServer
let today = ''
test.afterEach(async () => {
  await srv?.close()
})

const own = (id: string, categoryId: string, name: string, startMin: number, durationMin: number) => ({ id, categoryId, name, startMin, durationMin, fixed: false, origin: 'user' })
const blocks = () => (JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(today)}`)!) as { blocks: Array<{ id: string; categoryId: string; startMin: number; durationMin: number }> }).blocks
/** What a block ran now by the logs on the drive: the subcategory and the name its start carries. */
function ranAs(block: string): string[] {
  const dir = `${paths.logDir(today)}/`
  const events = srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith(dir) && f.endsWith('.jsonl'))
    .flatMap((f) => srv.drive.read(`${FOLDER}/${f}`)!.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as { id: string; k: string; block?: string; planned?: { categoryId: string; name?: string } }))
  const off = undoneIds(events as never)
  return events.filter((e) => e.k === 'block.start' && e.block === block && !off.has(e.id)).map((e) => `${e.planned!.categoryId}/${e.planned!.name ?? ''}`)
}

/** The phone at 11:05: „Analiza” ran 9:00–10:30 by the log of another computer, „Nauka” (11:15) is to come. */
async function open(page: Page): Promise<void> {
  const now = runDayAt(11 * 60 + 5)
  await pinClock(page, now)
  srv = await startPhoneServer()
  today = seedDrive(srv.drive, FOLDER, { today: [own('an', 'analiza', 'Analiza', 9 * 60, 90), own('na', 'nauka', 'Nauka', 11 * 60 + 15, 45)] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' }, now).today
  const ev = (n: number, min: number, extra: Record<string, unknown>) => {
    const at = placeLogical(today, min)
    return JSON.stringify({ id: `seed-${n}`, c: 'seed', n, t: at, l: at, v: 1, day: today, dom: 'timer', at, block: 'an', ...extra })
  }
  const planned = { categoryId: 'analiza', variantId: null, durationMin: 90, fixed: false }
  srv.drive.put(
    `${FOLDER}/${paths.log(today, 'seed')}`,
    [ev(0, 9 * 60, { k: 'block.start', bg: false, planned, confirmUntil: null, how: 'click' }), ev(1, 10 * 60 + 30, { k: 'block.end', done: true, rule: null, fin: true })].join('\n') + '\n'
  )
  await page.addInitScript((cfg) => void (window.__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
  await foldMorning(page)
  await center(page.getByTestId('block-an'))
}
const center = (l: Locator): Promise<void> => l.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }))

/** A finger drags `l` by `dy` pixels (real touch events). */
async function swipe(page: Page, l: Locator, dy: number, hold?: () => Promise<void>): Promise<void> {
  const r = (await l.boundingBox())!
  const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] })
  for (let k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + (dy * k) / 8, id: 0 }] })
  await hold?.()
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

/** The words of a button whole, a finger's 44 px of it free, nothing past the screen. */
async function tapped(l: Locator): Promise<void> {
  const hit = await l.evaluate((e) => {
    const r = e.getBoundingClientRect()
    const at = (dy: number) => e.contains((document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2 + dy) as HTMLElement | null)?.closest('button') ?? null)
    const words = document.createRange()
    words.selectNodeContents(e)
    return { at: [at(-21), at(0), at(21)], cut: words.getBoundingClientRect().width > r.width, inside: r.x >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight }
  })
  expect(hit).toEqual({ at: [true, true, true], cut: false, inside: true })
}
async function textSize(page: Page, label: string): Promise<void> {
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: label }).click()
  await go(page, 'today')
}

test('miniony blok (D1114): dotknięcie pokazuje uchwyty i pasek, palec poprawia koniec, „Cofnij” cofa; drugie dotknięcie otwiera arkusz z polami', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'prawdziwy dotyk (CDP) – tylko Chromium')
  await open(page)
  const tile = page.getByTestId('block-an')
  const bar = page.getByTestId('past-bar')
  const line = page.getByTestId('group-line-today')
  await tile.tap()
  await expect(bar).toContainText('Analiza')
  await expect(bar).toContainText('09:00–10:30')
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
  const end = page.getByTestId('block-an-handle-end')
  for (const h of [page.getByTestId('block-an-handle-top'), end]) expect((await h.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await page.screenshot({ path: `${SHOTS}/blok-390.png` })
  const ppm = Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
  const top = await page.getByTestId('day-scroll').evaluate((el) => el.scrollTop)
  await swipe(page, end, 10 * ppm, async () => {
    await expect(page.getByTestId('edge-hint')).toContainText('Analiza 09:00–10:40')
    // The axis does not scroll under the finger.
    expect(await page.getByTestId('day-scroll').evaluate((el) => el.scrollTop)).toBe(top)
    await page.screenshot({ path: `${SHOTS}/blok-palec.png` })
  })
  await expect(line).toContainText('Analiza 09:00–10:40')
  await expect(bar).toContainText('09:00–10:40')
  await expect(bar).toContainText('plan 09:00–10:30')
  for (const id of ['past-bar-off', 'past-bar-else', 'past-bar-done']) await tapped(page.getByTestId(id))
  await page.setViewportSize({ width: 320, height: 693 })
  await center(tile)
  for (const id of ['past-bar-off', 'past-bar-else', 'past-bar-done']) await tapped(page.getByTestId(id))
  await page.screenshot({ path: `${SHOTS}/blok-320.png` })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId('group-line-today-undo').tap()
  await expect(bar).not.toContainText('plan')
  await expect(bar).toContainText('09:00–10:30')

  // „Nie odbył się”: the block is off, its bar goes with it; „Cofnij” brings back what it ran.
  await page.getByTestId('past-bar-off').tap()
  await expect(line).toContainText('Analiza – nie odbył się')
  await expect(bar).toHaveCount(0)
  await page.getByTestId('group-line-today-undo').tap()
  await expect(tile.getByTestId('block-finished')).toBeVisible()

  // „Gotowe” puts the handles away; a second tap of the block picked opens its sheet.
  await center(tile)
  await tile.tap()
  await page.getByTestId('past-bar-done').tap()
  await expect(bar).toHaveCount(0)
  await expect(end).toHaveCount(0)
  await tile.tap()
  await expect(bar).toBeVisible()
  await tile.tap()
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  await expect(bar).toHaveCount(0)
  await expect(page.getByTestId('block-past-start')).toHaveValue('09:00')
  await page.screenshot({ path: `${SHOTS}/arkusz-390.png` })
  await page.getByTestId('block-past-start').fill('9:20')
  await page.getByTestId('block-past-start').press('Enter')
  await expect(page.getByTestId('block-past-start')).toHaveValue('09:20')
  expect(blocks().find((b) => b.id === 'an')).toMatchObject({ startMin: 540, durationMin: 90 })
})

test('luka „co tu było?” (D1114): dotknięcie otwiera arkusz, odpowiedź dopisuje odbyty blok; tekst 130 % i 320 px mieszczą odpowiedzi', async ({ page }) => {
  await open(page)
  const gap = page.getByTestId('gap-630')
  const card = page.getByTestId('gap-card')
  const answers = ['gap-pick-posilek', 'gap-free', 'gap-other']
  const look = async (shot: string) => {
    await center(gap)
    await expect(gap).toHaveText('10:30–11:05 · co tu było?')
    await gap.tap()
    await expect(card).toBeVisible()
    for (const id of answers) await tapped(page.getByTestId(id))
    await page.screenshot({ path: `${SHOTS}/luka-${shot}.png` })
    await page.getByTestId('gap-other').tap()
    await expect(page.getByTestId('gap-all')).toBeVisible()
    await page.screenshot({ path: `${SHOTS}/luka-wszystkie-${shot}.png` })
    await page.getByTestId('gap-sheet').tap({ position: { x: 100, y: 60 } })
    await expect(card).toHaveCount(0)
  }
  await look('390')
  await page.setViewportSize({ width: 320, height: 693 })
  await look('320')
  await page.setViewportSize({ width: 390, height: 844 })
  await textSize(page, '130 %')
  await look('130')
  await page.getByTestId('block-an').tap()
  for (const id of ['past-bar-off', 'past-bar-else', 'past-bar-done']) await tapped(page.getByTestId(id))
  await page.screenshot({ path: `${SHOTS}/blok-130.png` })
  await page.getByTestId('past-bar-done').tap()
  await textSize(page, '100 %')
  await center(gap)
  await gap.tap()
  await page.getByTestId('gap-pick-posilek').tap()
  await expect(page.getByTestId('group-line-today')).toContainText('Posiłek 10:30–11:05')
  await expect(gap).toHaveCount(0)
  await expect.poll(() => blocks().find((b) => b.categoryId === 'posilek') ?? null, { timeout: 30_000 }).toMatchObject({ startMin: 630, durationMin: 35 })
  await page.getByTestId('group-line-today-undo').tap()
  await expect(gap).toBeVisible()
  await expect.poll(() => blocks().map((b) => b.id), { timeout: 30_000 }).toEqual(['an', 'na'])

  // „Usuń” of its sheet: gone with what it ran, the gap asks again; „Cofnij” of the message brings both back.
  await center(gap)
  await gap.tap()
  await page.getByTestId('gap-pick-posilek').tap()
  await expect(gap).toHaveCount(0)
  await expect.poll(() => blocks().length, { timeout: 30_000 }).toBe(3)
  const meal = page.getByTestId(`block-${blocks().find((b) => b.categoryId === 'posilek')!.id}`)
  await center(meal)
  await meal.tap()
  await meal.tap()
  await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
  await page.getByTestId('block-remove').tap()
  await expect(gap).toBeVisible()
  await expect(meal).toHaveCount(0)
  await expect.poll(() => blocks().map((b) => b.id), { timeout: 30_000 }).toEqual(['an', 'na'])
  await page.getByRole('status').filter({ hasText: 'Usunięty: Posiłek' }).getByTestId('toast-action').tap()
  await expect(meal.getByTestId('block-finished')).toBeVisible()
  await expect(gap).toHaveCount(0)
})

test('pola dopisanego bloku w arkuszu (T6667): podkategoria i nazwa zmieniają też to, co przebiegło; linia z „Cofnij” oddaje jedno i drugie', async ({ page }) => {
  await open(page)
  const gap = page.getByTestId('gap-630')
  const line = page.getByTestId('group-line-today')
  await center(gap)
  await gap.tap()
  await page.getByTestId('gap-pick-posilek').tap()
  await expect(gap).toHaveCount(0)
  await expect.poll(() => blocks().length, { timeout: 30_000 }).toBe(3)
  const id = blocks().find((b) => b.categoryId === 'posilek')!.id
  await expect.poll(() => ranAs(id), { timeout: 30_000 }).toEqual(['posilek/'])
  const tile = page.getByTestId(`block-${id}`)
  await center(tile)
  await tile.tap()
  await tile.tap()
  await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
  await page.getByTestId('block-name').fill('Lekarz')
  await page.getByTestId('block-name').press('Enter')
  await expect.poll(() => ranAs(id), { timeout: 30_000 }).toEqual(['posilek/Lekarz'])
  await page.getByTestId('block-category').selectOption('inne')
  await expect(line).toContainText('Lekarz 10:30–11:05')
  await page.screenshot({ path: `${SHOTS}/pola-390.png` })
  await expect.poll(() => ranAs(id), { timeout: 30_000 }).toEqual(['inne/Lekarz'])
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
  await page.getByTestId('group-line-today-undo').tap()
  await expect.poll(() => ranAs(id), { timeout: 30_000 }).toEqual(['posilek/Lekarz'])
  await expect.poll(() => blocks().find((b) => b.id === id)!.categoryId, { timeout: 30_000 }).toBe('posilek')
  await expect(tile.getByTestId('block-finished')).toBeVisible()
})
