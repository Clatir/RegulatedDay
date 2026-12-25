// D1117: telefon – po zwykłym przeciągnięciu bloku palcem dymek (a gdy blok leży na innym – linia z „Rozsuń”) ma „Resztę też o ±N min”: dotknięcie przesuwa
// resztę dnia o tyle samo, jedno „Cofnij” cofa jedno i drugie. Shiftu na telefonie nie ma. Na 390 i 320 px i z tekstem 130 % przyciski są całe i mają pole
// dotyku ≥ 44 pt, a linia jest widoczna także przy przewiniętej osi. Zegar: 11:05 dnia logicznego (ZT1).
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { paths } from '../../src/shared/data/paths'
import { pinClock, runDayAt } from './clock'
import { foldMorning, go } from './przegladPhone'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = 'test-results/mobile-reszta-dnia'

let srv: PhoneServer
let today = ''
test.afterEach(async () => {
  await srv?.close()
})

const own = (id: string, name: string, startMin: number, durationMin: number) => ({ id, categoryId: 'inne', name, startMin, durationMin, fixed: false, origin: 'user' })
const BEFORE = { a: 780, b: 840, c: 930 }
const starts = () => Object.fromEntries((JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(today)}`)!) as { blocks: Array<{ id: string; startMin: number }> }).blocks.map((b) => [b.id, b.startMin]))
const moved = (by: number) => Object.fromEntries(Object.entries(BEFORE).map(([id, at]) => [id, at + by]))

async function open(page: Page): Promise<void> {
  const now = runDayAt(11 * 60 + 5)
  await pinClock(page, now)
  srv = await startPhoneServer()
  today = seedDrive(srv.drive, FOLDER, { today: [own('a', 'Nauka', 780, 30), own('b', 'Projekt', 840, 60), own('c', 'Raport', 930, 60)] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' }, now).today
  await page.addInitScript((cfg) => void (window.__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
  await foldMorning(page)
}

/** A finger holds block `id` till it is grabbed, then drags it down by `minutes` (real touches). */
async function drag(page: Page, id: string, minutes: number): Promise<void> {
  const tile = page.getByTestId(`block-${id}`)
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const ppm = Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
  const r = (await tile.boundingBox())!
  const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at == null ? [] : [{ x, y: at, id: 0 }] })
  await send('touchStart', y)
  await expect(tile).toHaveAttribute('data-held', 'true')
  for (let k = 1; k <= 8; k++) await send('touchMove', y + (minutes * ppm * k) / 8)
  await send('touchEnd')
}

/** The words of a button whole, a finger's 44 px of it free, nothing past the screen. */
async function tapped(l: Locator): Promise<void> {
  await expect(l).toBeVisible()
  const hit = await l.evaluate((e) => {
    const r = e.getBoundingClientRect()
    const at = (dy: number) => e.contains((document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2 + dy) as HTMLElement | null)?.closest('button') ?? null)
    const words = document.createRange()
    words.selectNodeContents(e)
    return { at: [at(-21), at(0), at(21)], cut: words.getBoundingClientRect().width > r.width + 0.5, inside: r.x >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight }
  })
  expect(hit).toEqual({ at: [true, true, true], cut: false, inside: true })
}

for (const [name, width, text] of [['390', 390, null], ['320', 320, null], ['130 %', 390, '130 %']] as const)
  test(`„Resztę też o ±N min” po przeciągnięciu palcem (D1117) – ${name}`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'prawdziwy dotyk (CDP) – tylko Chromium')
    await open(page)
    if (text) {
      await go(page, 'more')
      await page.getByTestId('phone-more-phone').click()
      await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: text }).click()
      await go(page, 'today')
    }
    await page.setViewportSize({ width, height: width === 320 ? 693 : 844 })
    const shot = (what: string) => page.screenshot({ path: `${SHOTS}/${what}-${name.replace(/\W/g, '')}.png` })

    // Onto a free place: the message in the corner.
    await drag(page, 'a', 15)
    await expect.poll(starts, { timeout: 15_000 }).toEqual({ ...BEFORE, a: 795 })
    const also = page.getByTestId('toast-also')
    await expect(also).toHaveText('Resztę też o +15 min')
    await shot('dymek')
    for (const l of [also, page.getByTestId('toast-action')]) await tapped(l)
    await also.tap()
    await expect.poll(starts, { timeout: 15_000 }).toEqual(moved(15))
    await expect(also).toHaveCount(0)
    const line = page.getByTestId('group-line-today')
    await expect(line).toContainText('Przesunięto 3 bloki')
    await page.getByTestId('group-line-today-undo').tap()
    await expect.poll(starts, { timeout: 15_000 }).toEqual(BEFORE)
    await expect(line).toHaveCount(0)

    // Onto the next block: the line with „Rozsuń” – in view over the scrolled axis.
    await drag(page, 'a', 45)
    await expect.poll(starts, { timeout: 15_000 }).toEqual({ ...BEFORE, a: 825 })
    await expect(line).toContainText('Nakłada się na 1 blok')
    await shot('linia')
    for (const id of ['act', 'also', 'undo']) await tapped(page.getByTestId(`group-line-today-${id}`))
    await page.getByTestId('group-line-today-also').tap()
    await expect.poll(starts, { timeout: 15_000 }).toEqual(moved(45))
    await page.getByTestId('group-line-today-undo').tap()
    await expect.poll(starts, { timeout: 15_000 }).toEqual(BEFORE)

    // Before now (11:05 and on): the rest stops there, each block its own way far – the longest words of the button, whole all the same.
    await drag(page, 'a', -150)
    await expect.poll(starts, { timeout: 15_000 }).toEqual({ ...BEFORE, a: 630 })
    await expect(also).toHaveText(/^Resztę też o −14\d do −150 min$/)
    await shot('dymek-dwie-liczby')
    for (const l of [also, page.getByTestId('toast-action')]) await tapped(l)
    await page.getByTestId('toast-action').tap()
    await expect.poll(starts, { timeout: 15_000 }).toEqual(BEFORE)
  })
