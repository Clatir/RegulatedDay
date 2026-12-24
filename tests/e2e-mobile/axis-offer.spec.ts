// „Dziś” na telefonie (ZP-3, D952; ZP-4.4, D966): dotknięcie wolnego miejsca osi pokazuje „+ Blok HH:MM” przy tej godzinie, jego dotknięcie otwiera szkic
// (ten sam co „+ Blok” – „Dodaj” / „Odrzuć”); przewinięcie palcem nie robi ani przycisku, ani szkicu, a przycisk już widoczny chowa. Arkusz bloku: przyklejona
// stopka z czynnością główną („Start”), „Na jutro” i „Inny dzień…” (D1101), „⋯” w nagłówku – menu bloku jak po przytrzymaniu („Dodaj blok równolegle”, „Usuń” na końcu).
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { paths } from '../../src/shared/data/paths'
import { DEFAULT_SESSIONS } from '../../src/shared/model/settings'
import { addDays } from '../../src/shared/time/zone'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'

let srv: PhoneServer
let tomorrow = ''

const own = (id: string, startMin: number, durationMin = 60) => ({ id, categoryId: 'inne', name: id.toUpperCase(), startMin, durationMin, fixed: false, origin: 'user' })

async function prepare(page: Page): Promise<void> {
  srv = await startPhoneServer()
  // Today: a block late in the logical day (02:00 of the night after) – not begun, „Start” is its main action.
  const { today } = seedDrive(srv.drive, FOLDER, { today: [own('late', 26 * 60)] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  tomorrow = addDays(today, 1)
  srv.drive.put(
    `${FOLDER}/${paths.day(tomorrow)}`,
    JSON.stringify({ schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 8 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [own('a', 14 * 60)] })
  )
  await page.addInitScript((cfg) => void (window.__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
}

test.afterEach(async () => {
  await srv?.close()
})

async function connect(page: Page): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
}

/** „Dziś” of tomorrow with „A” (14:00) in the middle of the view. */
async function tomorrowAxis(page: Page): Promise<void> {
  await connect(page)
  await page.getByTestId('day-next').click()
  const a = page.getByTestId('block-a')
  await expect(a).toBeVisible()
  await a.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }))
}

/** Where minute `min` of the axis is on the screen: the middle of the axis' free part (its right half – no tile at that hour). */
async function pointAt(page: Page, min: number): Promise<{ x: number; y: number }> {
  const axis = page.getByTestId('timeline-axis')
  const box = (await axis.boundingBox())!
  const lo = Number(await axis.getAttribute('data-lo'))
  const ppm = Number(await axis.getAttribute('data-ppm'))
  return { x: box.x + box.width * 0.6, y: box.y + (min - lo) * ppm + 2 }
}

test('dotknięcie pustej osi: „+ Blok 13:00”, jego dotknięcie – szkic o 13:00 („Odrzuć” – nic w pliku); dotknięcie gdzie indziej i przewinięcie chowają przycisk', async ({ page }) => {
  await prepare(page)
  await tomorrowAxis(page)
  const offer = page.getByTestId('axis-offer')
  const draft = page.getByTestId('draft-tile')
  let p = await pointAt(page, 13 * 60)
  await page.touchscreen.tap(p.x, p.y)
  await expect(offer).toHaveText('+ Blok 13:00')
  await expect(draft).toHaveCount(0)
  // A tap at another hour moves it there (one button); a tap elsewhere (a tile – its sheet opens) hides it.
  p = await pointAt(page, 12 * 60)
  await page.touchscreen.tap(p.x, p.y)
  await expect(offer).toHaveText('+ Blok 12:00')
  await expect(offer).toHaveCount(1)
  await page.getByTestId('block-a').tap({ position: { x: 10, y: 10 } })
  await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
  await expect(offer).toHaveCount(0)
  await page.getByTestId('phone-sheet-close').tap()
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
  // A scroll of the day hides it too.
  p = await pointAt(page, 13 * 60)
  await page.touchscreen.tap(p.x, p.y)
  await expect(offer).toBeVisible()
  await page.getByTestId('day-scroll').evaluate((el) => el.scrollBy(0, 30))
  await expect(offer).toHaveCount(0)
  // The button opens the draft there – the phone's „+ Blok” (D845): „Dodaj” / „Odrzuć”.
  p = await pointAt(page, 13 * 60)
  await page.touchscreen.tap(p.x, p.y)
  await offer.tap()
  await expect(draft).toHaveAttribute('data-start', String(13 * 60))
  await expect(page.getByTestId('block-draft-add')).toBeVisible()
  await page.getByTestId('block-draft-discard').tap()
  await expect(draft).toHaveCount(0)
  const day = JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(tomorrow)}`)!) as { blocks: Array<{ id: string }> }
  expect(day.blocks.map((b) => b.id)).toEqual(['a'])
})

test('ruch palca po pustej osi przewija – bez przycisku i bez szkicu (D952)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'prawdziwy dotyk (CDP) – tylko Chromium')
  await prepare(page)
  await tomorrowAxis(page)
  const scroll = page.getByTestId('day-scroll')
  const before = await scroll.evaluate((el) => el.scrollTop)
  const p = await pointAt(page, 13 * 60)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 0 }] })
  for (let k = 1; k <= 10; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x, y: p.y - 15 * k, id: 0 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(before + 50)
  await expect(page.getByTestId('axis-offer')).toHaveCount(0)
  await expect(page.getByTestId('draft-tile')).toHaveCount(0)
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
})

test('arkusz bloku (D966, D1101): stopka – „Start”, „Na jutro” i „Inny dzień…”, „Usuń” w treści; „⋯” – menu bloku z „Dodaj blok równolegle” i „Usuń” na końcu', async ({ page }) => {
  await prepare(page)
  await connect(page)
  const tile = page.getByTestId('block-late')
  await expect(tile).toBeVisible()
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  const footer = sheet.getByTestId('phone-sheet-footer')
  await expect(footer.getByTestId('block-timer-start')).toHaveText('Start')
  await expect(footer.getByTestId('block-tomorrow')).toHaveText('Na jutro')
  await expect(footer.getByTestId('block-move')).toHaveText('Inny dzień…')
  // Once each: the footer's, not the panel's content too; „Usuń” stays in the content, away from „Start”.
  await expect(sheet.getByTestId('block-timer-start')).toHaveCount(1)
  await expect(sheet.getByTestId('block-move')).toHaveCount(1)
  await expect(footer.getByTestId('block-remove')).toHaveCount(0)
  await expect(sheet.getByTestId('phone-block-panel').getByTestId('block-remove')).toHaveCount(1)
  // The footer never covers the panel's content: the content ends above it (sub-pixel layout differs between runners – up to 2 px). Measured once the
  // sheet stands (its slide-in moves the two boxes on different frames – measured in flight, CI saw 2.5 px).
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
  const panel = (await sheet.getByTestId('phone-block-panel').boundingBox())!
  const foot = (await footer.boundingBox())!
  expect(panel.y + panel.height).toBeLessThanOrEqual(foot.y + 2)
  // „⋯” – the menu of the block as a sheet (the hold's).
  await sheet.getByTestId('phone-sheet-more').click()
  const menu = page.getByTestId('block-menu')
  await expect(menu).toBeVisible()
  const labels = await menu.evaluate((m) => [...m.children].map((e) => (e.getAttribute('role') === 'separator' ? '—' : (e.querySelector('span > span')?.textContent ?? e.textContent ?? '').trim())))
  expect(labels.slice(0, 3)).toEqual(['Start', 'Dodaj blok równolegle', '—'])
  expect(labels.slice(-2)).toEqual(['—', 'Usuń'])
  await expect(page.getByTestId('block-menu-park-note')).toBeVisible()
})

test('kolumna godzin na zajętej godzinie (D953 b, D963): „+ Blok 14:15” w „A” 14:00–15:00 – szkic od 14:15 obok „A”, „Dodaj” zapisuje go w grupie z odstępem', async ({ page }) => {
  await prepare(page)
  await tomorrowAxis(page)
  const hours = (await page.getByTestId('timeline-hours').boundingBox())!
  const p = await pointAt(page, 14 * 60 + 15)
  await page.touchscreen.tap(hours.x + hours.width / 2, p.y)
  const offer = page.getByTestId('axis-offer')
  await expect(offer).toHaveText('+ Blok 14:15')
  await offer.tap()
  await expect(page.getByTestId('draft-tile')).toHaveAttribute('data-start', String(14 * 60 + 15))
  await page.getByTestId('block-draft-add').tap()
  type Raw = { id: string; startMin: number; alongside?: string | null; besideOf?: string; besideMin?: number }
  const made = async () => (JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(tomorrow)}`) ?? '{}') as { blocks?: Raw[] }).blocks?.find((b) => b.id !== 'a') ?? null
  await expect.poll(made, { timeout: 30_000 }).not.toBeNull()
  const b = (await made())!
  expect([b.startMin, b.alongside, b.besideOf, b.besideMin]).toEqual([855, 'a', 'a', 15])
})

test('„Na jutro” w stopce bloku (D1101): jedno dotknięcie przenosi na jutro, „Cofnij” przywraca', async ({ page }) => {
  await prepare(page)
  await connect(page)
  const tile = page.getByTestId('block-late')
  await expect(tile).toBeVisible()
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  const today = addDays(tomorrow, -1)
  const ids = (date: string) => ((JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(date)}`) ?? '{}') as { blocks?: Array<{ id: string }> }).blocks ?? []).map((b) => b.id)
  await page.getByTestId('phone-sheet-footer').getByTestId('block-tomorrow').tap()
  const toast = page.getByRole('status').filter({ hasText: 'Przeniesiono: LATE' })
  await expect(toast).toBeVisible()
  await expect(tile).toHaveCount(0)
  await expect.poll(() => [ids(today).includes('late'), ids(tomorrow).includes('late')], { timeout: 30_000 }).toEqual([false, true])
  await toast.getByRole('button', { name: 'Cofnij' }).tap()
  await expect(tile).toBeVisible()
  await expect.poll(() => [ids(today).includes('late'), ids(tomorrow).includes('late')], { timeout: 30_000 }).toEqual([true, false])
})
