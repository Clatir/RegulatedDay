// D1118: telefon – to samo menu dnia pod przytrzymaniem palca na nagłówku dnia w „Tygodniu”, „3 dniach” i „Agendzie” (dotknięcie dalej otwiera dzień),
// pod „⋯” w „Dziś” i pod przytrzymaniem dnia w Kalendarzu. „Skopiuj na jutro” na jutro z własną pobudką najpierw pyta, „Cofnij” przywraca całe jutro. Na 390 i 320 px i z tekstem 130 %
// każda pozycja ma ≥ 44 px i całe słowa. Zegar: 11:05 dnia logicznego (ZT1).
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { paths } from '../../src/shared/data/paths'
import { plDate } from '../../src/shared/format'
import { shortDay } from '../../src/shared/quickDates'
import { addDays } from '../../src/shared/time/zone'
import { pinClock, runDayAt } from './clock'
import { foldMorning, go } from './przegladPhone'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = 'test-results/mobile-menu-dnia'

let srv: PhoneServer
let today = ''
test.afterEach(async () => {
  await srv?.close()
})

const own = (id: string, name: string, startMin: number, durationMin: number) => ({ id, categoryId: 'inne', name, startMin, durationMin, fixed: false, origin: 'user' })

async function open(page: Page): Promise<void> {
  const now = runDayAt(11 * 60 + 5)
  await pinClock(page, now)
  srv = await startPhoneServer()
  today = seedDrive(srv.drive, FOLDER, { today: [own('a', 'Nauka', 780, 30), own('b', 'Projekt', 840, 60)] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' }, now).today
  await page.addInitScript((cfg) => void (window.__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
  await foldMorning(page)
}

/** A finger down on `el`, let go only once `menu` is open (real touches). */
async function hold(page: Page, el: Locator, menu: Locator): Promise<void> {
  await el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  const r = (await el.boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x + Math.min(30, r.width / 2), y: r.y + Math.min(14, r.height / 2), id: 0 }] })
  // Held (`usePressGesture`: the browser's pan off from then on) – only then let go; before it the finger would be a tap.
  await expect.poll(() => el.evaluate((e) => (e as HTMLElement).style.touchAction)).toBe('none')
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(menu).toBeVisible()
}

/** The menu's entries: their keys in order, and those a finger would miss (under 44 px) or whose words are cut. */
async function look(menu: Locator, prefix: RegExp): Promise<{ keys: string[]; bad: string[] }> {
  const rows = await menu.locator('button[data-testid], input[data-testid]').evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect()
      return { id: e.getAttribute('data-testid')!, ok: r.height >= 43.5 && r.x >= 0 && r.right <= window.innerWidth && e.scrollWidth <= e.clientWidth + 1 }
    })
  )
  const mine = rows.filter((r) => prefix.test(r.id))
  return { keys: mine.map((r) => r.id.replace(prefix, '')), bad: mine.filter((r) => !r.ok).map((r) => r.id) }
}
/** `wake-ok` – the phone's „OK” beside the field (no Enter on its keyboard). */
const KEYS = ['type', 'wake', 'wake-ok', 'wake-default', 'apply', 'copy-tomorrow', 'copy', 'save-template', 'save-routine']

for (const [name, width, text] of [['390', 390, null], ['320', 320, null], ['130 %', 390, '130 %']] as const)
  test(`menu dnia pod przytrzymaniem nagłówka w Tygodniu, 3 dniach i Agendzie, pod „⋯” w Dziś i w Kalendarzu (D1118) – ${name}`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'prawdziwy dotyk (CDP) – tylko Chromium')
    await open(page)
    const next = addDays(today, 1)
    if (text) {
      await go(page, 'more')
      await page.getByTestId('phone-more-phone').click()
      await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: text }).click()
      await go(page, 'today')
    }
    await page.setViewportSize({ width, height: width === 320 ? 693 : 844 })
    const shot = (what: string) => page.screenshot({ path: `${SHOTS}/${what}-${name.replace(/\W/g, '')}.png`, animations: 'disabled' })
    const close = async (menu: Locator) => {
      await page.keyboard.press('Escape')
      await expect(menu).toHaveCount(0)
    }

    // „Dziś”: the „⋯”.
    await page.getByTestId('day-menu').tap()
    const more = page.getByTestId('day-menu-list')
    await expect(more).toBeVisible()
    const inToday = await look(more, /^day-(menu-)?/)
    expect(inToday.keys.filter((k) => KEYS.includes(k))).toEqual(KEYS)
    expect(inToday.bad).toEqual([])
    await shot('dzis')
    await close(more)

    // „Tydzień”, „3 dni”, „Agenda”: the finger held on the heading.
    await go(page, 'week')
    const menu = page.getByTestId('week-day-menu')
    for (const [mode, heading] of [
      ['week', `week-day-${today}`],
      ['3days', `week-day-${next}`],
      ['agenda', `agenda-heading-${today}`]
    ] as const) {
      await page.getByTestId(`week-mode-${mode}`).click()
      await hold(page, page.getByTestId(heading), menu)
      await expect(menu).toHaveAttribute('aria-label', `Dzień ${plDate(heading.endsWith(today) ? today : next)}`)
      expect(await look(menu, /^week-day-menu-/)).toEqual({ keys: KEYS, bad: [] })
      await shot(mode)
      if (mode === 'week') {
        await page.getByTestId('week-day-menu-type').tap()
        await expect(page.getByTestId('week-day-menu-type-zwykly')).toBeVisible()
        await shot('typ')
        await page.keyboard.press('Escape')
      }
      if (mode !== 'agenda') await close(menu)
    }

    // The copy onto tomorrow: it has a wake of its own (12:00) – asked first; „Cofnij” brings back both the blocks and the wake.
    const tomorrow = () => {
      const f = JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(next)}`)!) as { blocks?: Array<{ startMin: number }>; wakeMin?: number | null }
      return [(f.blocks ?? []).map((b) => b.startMin), f.wakeMin ?? null]
    }
    expect(tomorrow()).toEqual([[], 720])
    await expect(page.getByTestId('week-day-menu-copy-tomorrow')).toHaveText(`Skopiuj na jutro (${shortDay(next, today)})`)
    await page.getByTestId('week-day-menu-copy-tomorrow').tap()
    const ask = page.getByTestId('copy-tomorrow-ask')
    await expect(ask).toContainText('ma już swój plan: pobudka 12:00')
    expect(await look(ask, /^copy-tomorrow-/)).toEqual({ keys: ['cancel', 'over'], bad: [] })
    await shot('kopia-pytanie')
    expect(tomorrow()).toEqual([[], 720])
    await page.getByTestId('copy-tomorrow-over').tap()
    await expect.poll(tomorrow, { timeout: 15_000 }).toEqual([[780, 840], 240])
    await page.getByTestId('toast-action').tap()
    await expect.poll(tomorrow, { timeout: 15_000 }).toEqual([[], 720])

    // A tap on the heading still opens the day.
    await page.getByTestId(`agenda-heading-${next}`).tap()
    await expect(page.getByTestId('page-today')).toBeVisible()
    await expect(page.getByTestId('day-title')).toContainText(plDate(next).slice(0, 5))

    // „Kalendarz”: the finger held on a day – the same list.
    await go(page, 'more')
    await page.getByTestId('phone-more-calendar').tap()
    await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true', { timeout: 30_000 })
    const cal = page.getByTestId('calendar-menu')
    await hold(page, page.getByTestId(`day-${today}`), cal)
    await expect(cal).toHaveAttribute('aria-label', `Dzień ${plDate(today)}`)
    expect(await look(cal, /^calendar-menu-/)).toEqual({ keys: KEYS, bad: [] })
    await shot('kalendarz')
  })
