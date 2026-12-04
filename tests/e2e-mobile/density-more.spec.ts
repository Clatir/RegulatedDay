// D901 on the phone (1.50-D): the pattern of „Gęsta” (D898, D899) on „Więcej”, „Telefon i synchronizacja”, Statystyki, Szablony, Rutyny, Pokój, Historia, Ustawienia and the sheets:
// fewer empty strips (paddings, gaps, empty states), nothing disappears; „Zwykła” = the sizes of 1.49.0. Heights and paddings are measured on both densities.
// Run after `npm run build:mobile:e2e`; WebKit: RD_PHONE_BROWSER=webkit.
import { expect, test, type Page } from '@playwright/test'
import { placeLogical } from '../../src/shared/time/day'
import { addDays } from '../../src/shared/time/zone'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'
import { touchHeight } from './touch'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const KEY = 'rd.phone.density'

let srv: PhoneServer

type Dens = 'dense' | 'normal'

/** Frozen days with a log each and their grades – what the game (Pokój) counts, as a computer writes them (`screens.spec.ts`). */
function seedFrozenDays(days: string[]): void {
  const grades: string[] = []
  for (const day of days) {
    const lines: string[] = []
    let n = 0
    const ev = (k: string, dom: string, at: number, extra: Record<string, unknown> = {}) => lines.push(JSON.stringify({ id: `seed-${day}-${n}`, c: 'seed', n: n++, t: at, l: at, v: 1, day, dom, k, at, ...extra }))
    ev('presence.first', 'meta', placeLogical(day, 7 * 60))
    ev('energy.checkin', 'energy', placeLogical(day, 8 * 60), { answers: { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] } })
    grades.push(JSON.stringify({ day, at: placeLogical(addDays(day, 2), 9 * 60), v: 1, how: 'ready', know: { seed: n - 1 }, missing: [], grade: { boundary: 'kept', free: false, closed: 'ritual', dayType: 'zwykly' } }))
    srv.drive.put(`${FOLDER}/log/${day.slice(0, 4)}/${day}/seed.jsonl`, lines.join('\n') + '\n')
  }
  srv.drive.put(`${FOLDER}/grades/${days[0]!.slice(0, 4)}/seed.jsonl`, grades.join('\n') + '\n')
}

async function open(page: Page, kept: Dens, frozen = false): Promise<void> {
  srv = await startPhoneServer()
  const { today } = seedDrive(srv.drive, FOLDER, { today: [{ id: 'shop', categoryId: 'inne', name: 'Zakupy', startMin: 20 * 60, durationMin: 45, fixed: false, origin: 'user' }] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  if (frozen) {
    seedFrozenDays([addDays(today, -4), addDays(today, -3), addDays(today, -2)])
    // The game counts from a day the settings file names (the computer writes it once): without it the phone shows only „Gra zacznie liczyć dni od jutra”.
    const rel = `${FOLDER}/rd.json`
    const item = Array.from(srv.drive.items.values()).find((i) => i.name === 'rd.json' && i.data)!
    const rd = JSON.parse(new TextDecoder().decode(item.data!)) as Record<string, unknown>
    srv.drive.put(rel, JSON.stringify({ ...rd, gameFrom: addDays(today, -6), ritualFrom: addDays(today, -6) }, null, 2))
  }
  await page.addInitScript((cfg) => void ((window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [KEY, kept])
  page.on('pageerror', (e) => console.error('pageerror', e))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('block-shop')).toBeVisible()
}

test.afterEach(async () => {
  await srv?.close()
})

/** A computed property of the first element of `selector` (a length in px). */
const px = (page: Page, selector: string, prop: string): Promise<number> => page.locator(selector).first().evaluate((el, p) => parseFloat(getComputedStyle(el).getPropertyValue(p)), prop)
const height = (page: Page, selector: string): Promise<number> => page.locator(selector).first().evaluate((el) => el.getBoundingClientRect().height)

async function screen(page: Page, keys: string, id: string): Promise<void> {
  await page.keyboard.press(keys)
  await expect(page.getByTestId(id)).toBeVisible()
}

for (const d of ['dense', 'normal'] as const) {
  const dense = d === 'dense'
  // The sizes of the rules of this density: [dense, normal].
  const by = <T>(a: T, b: T): T => (dense ? a : b)

  test(`„Więcej” (${d}): wiersze listy 44–48 px, pole dotyku = wiersz, napis 15 px`, async ({ page }) => {
    await open(page, d)
    await page.getByTestId('phone-nav-more').click()
    await expect(page.getByTestId('phone-more')).toBeVisible()
    const ids = ['phone-more-calendar', 'phone-more-stats', 'phone-more-templates', 'phone-more-routines', 'phone-more-room', 'phone-more-history', 'phone-more-settings', 'phone-more-phone']
    for (const id of ids) {
      const b = (await page.getByTestId(id).boundingBox())!
      expect(b.height, `${id} height`).toBeGreaterThanOrEqual(43.5)
      expect(b.height, `${id} height`).toBeLessThanOrEqual(48.5)
      expect(await touchHeight(page.getByTestId(id)), `${id} area`).toBeGreaterThanOrEqual(43.5)
      expect(await px(page, `[data-testid="${id}"]`, 'font-size'), `${id} text`).toBe(15)
      // The whole row is the button: a tap at its far right takes it.
      expect(await page.evaluate(([x, y, id]) => document.elementFromPoint(x as number, y as number)?.closest(`[data-testid="${id}"]`) != null, [b.x + b.width - 4, b.y + b.height / 2, id] as const)).toBe(true)
    }
    // Consecutive rows touch: the neighbour's area does not lie over a row.
    const a = (await page.getByTestId(ids[0]!).boundingBox())!
    const n = (await page.getByTestId(ids[1]!).boundingBox())!
    expect(n.y - (a.y + a.height)).toBeLessThanOrEqual(1)
  })

  test(`„Telefon i synchronizacja” (${d}): sekcje ${by('gęściej', 'jak w 1.49.0')} – odstępy, nagłówki, przyciski ${by('32', '44')} px z polem dotyku 44`, async ({ page }) => {
    await open(page, d)
    await page.getByTestId('phone-nav-more').click()
    await page.getByTestId('phone-more-phone').click()
    await expect(page.getByTestId('phone-settings')).toBeVisible()
    const first = '[data-testid="phone-settings"] > section'
    expect(await px(page, '[data-testid="phone-settings"]', 'padding-top'), 'the screen’s padding').toBe(by(8, 12))
    expect(await px(page, first, 'padding-top'), 'a section’s padding').toBe(by(12, 16))
    expect(await px(page, first, 'margin-bottom'), 'the gap of the sections').toBe(by(8, 12))
    expect(await px(page, `${first} > h2`, 'margin-bottom'), 'the section’s heading').toBe(by(4, 8))
    // The buttons: 32 px on „Gęsta” with the area of 44 pt (the pseudo-element); 44 on „Zwykła” (the rule of the phone's screens beats the class of 40).
    for (const id of ['phone-change-folder', 'phone-signout', 'phone-sync-now']) {
      expect(await height(page, `[data-testid="${id}"]`), `${id} height`).toBeCloseTo(by(32, 44), 0)
      expect(await touchHeight(page.getByTestId(id)), `${id} area`).toBeGreaterThanOrEqual(43.5)
    }
    // The pair in a row (8 px apart): the later one's area does not take the earlier one's edge.
    const left = (await page.getByTestId('phone-change-folder').boundingBox())!
    const y = left.y + left.height / 2
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x as number, y as number)?.closest('[data-testid="phone-change-folder"]') != null, [left.x + left.width - 1, y] as const)).toBe(true)
    // The switch is not a button of the screen: 18 px with its 44 px label (D901 – never a 32 px square).
    expect(await height(page, '[data-testid="phone-notify"]'), 'the switch').toBe(18)
    expect(await page.getByTestId('phone-notify').evaluate((el) => el.getBoundingClientRect().width), 'the switch').toBe(32)
    // The radios of the segmented controls stay 44 px (T4941).
    expect(await height(page, '[data-testid="phone-density-pick"] [role="radio"]')).toBeGreaterThanOrEqual(43.5)
    // All of it is still there: the sections by their headings.
    for (const t of ['Konto i folder', 'Synchronizacja z OneDrive', 'Powiadomienia', 'Rozmiar tekstu', 'Gęstość']) await expect(page.getByRole('heading', { name: t })).toHaveCount(1)
  })

  test(`Ustawienia (${d}): sekcje, grupy i odstępy ${by('gęściej', 'jak w 1.49.0')}`, async ({ page }) => {
    await open(page, d)
    await screen(page, 'Control+Comma', 'page-settings')
    expect(await px(page, '[data-testid="settings"]', 'padding-top'), 'the screen’s padding').toBe(by(8, 12))
    expect(await px(page, '[data-testid="settings"]', 'row-gap'), 'the gap of the screen’s parts').toBe(by(8, 16))
    // A section: the heading's row and the body.
    expect(await px(page, '[data-section] > h2', 'padding-top'), 'a section heading').toBe(by(6, 10))
    expect(await px(page, '[data-section] > div', 'padding-top'), 'a section body').toBe(by(8, 12))
    expect(await px(page, '[data-section] > div', 'row-gap'), 'a section body’s gap').toBe(by(8, 12))
    expect(await height(page, '[data-section] > h2'), 'the heading’s height').toBeLessThanOrEqual(by(32, 100))
    expect(await px(page, '[data-testid^="settings-group-"]', 'padding-top'), 'a group heading').toBe(by(4, 8))
    // The search of the settings is still a field of 34 px (D903) / 44 px.
    expect(await height(page, '[data-testid="settings-search"]')).toBeGreaterThanOrEqual(by(33.5, 43.5))
    await expect(page.getByTestId('settings-search')).toBeVisible()
  })

  test(`Statystyki, Pokój, Historia (${d}): nagłówek, odstępy i pusty stan ${by('gęściej', 'jak w 1.49.0')}`, async ({ page }) => {
    await open(page, d)
    await screen(page, 'Control+4', 'page-stats')
    expect(await px(page, '[data-testid="stats"]', 'padding-top'), 'Statystyki: padding').toBe(by(8, 12))
    expect(await px(page, '[data-testid="stats"]', 'row-gap'), 'Statystyki: gap').toBe(by(8, 12))
    // The heading's row (the title and the periods – the radios stay 44 px).
    expect(await height(page, '[data-testid="stats-period"]')).toBeGreaterThanOrEqual(43.5)
    await expect(page.getByTestId('stats-too-little')).toBeVisible()
    const little = await px(page, '[data-testid="stats-too-little"]', 'padding-top')
    expect(little, 'Statystyki: the empty state’s padding').toBe(by(16, 40))
    await screen(page, 'Control+8', 'page-room')
    // Pokój without the game's days: the empty state.
    expect(await px(page, '[data-testid="page-room"] [data-empty]', 'padding-top'), 'Pokój: the empty state’s padding').toBe(by(16, 40))
    await screen(page, 'Control+9', 'page-history')
    await expect(page.getByTestId('history-empty')).toBeVisible()
    expect(await px(page, '[data-testid="history-empty"]', 'padding-top'), 'Historia: the screen’s padding').toBe(by(8, 12))
    expect(await px(page, '[data-testid="history-empty"] > [data-testid="empty-state"]', 'padding-top'), 'Historia: the empty state’s padding').toBe(by(16, 40))
    // Nothing is gone: the button of the removed ones is there with a finger's area.
    expect(await touchHeight(page.getByRole('button', { name: /Usunięte/ }))).toBeGreaterThanOrEqual(43.5)
  })

  test(`Pokój z danymi (${d}): strona i odstępy ${by('gęściej', 'jak w 1.49.0')}`, async ({ page }) => {
    await open(page, d, true)
    await screen(page, 'Control+8', 'page-room')
    await expect(page.getByTestId('room')).toBeVisible()
    expect(await px(page, '[data-testid="room"]', 'padding-top'), 'Pokój: padding').toBe(by(8, 12))
    expect(await px(page, '[data-testid="room"]', 'row-gap'), 'Pokój: gap').toBe(by(8, 12))
  })

  test(`Szukaj (${d}): pusty stan poza ekranami tego bloku bez zmian – 40 px`, async ({ page }) => {
    await open(page, d)
    await page.keyboard.press('Control+k')
    await page.getByTestId('search-input').fill('zzzzqqqq')
    await expect(page.getByTestId('search-empty')).toBeVisible()
    expect(await px(page, '[data-testid="search-empty"]', 'padding-top'), 'Szukaj: the empty state’s padding').toBe(40)
  })

  test(`Szablony i Rutyny (${d}): lista, wiersze listy i przyciski ${by('gęściej', 'jak w 1.49.0')}`, async ({ page }) => {
    await open(page, d)
    await screen(page, 'Control+6', 'page-templates')
    await expect(page.getByTestId('template-item').first()).toBeVisible()
    expect(await px(page, '[data-testid="templates-list"]', 'padding-top'), 'Szablony: padding').toBe(by(8, 12))
    expect(await px(page, '[data-testid="templates-list"]', 'row-gap'), 'Szablony: gap').toBe(by(8, 12))
    // A row of two lines: ≤ 45 px on „Gęsta” (47–48 before), a finger's area = the row.
    const row = await height(page, '[data-testid="template-item"]')
    if (dense) expect(row, 'Szablony: a row').toBeLessThanOrEqual(45)
    else expect(row, 'Szablony: a row').toBeGreaterThanOrEqual(46)
    expect(row).toBeGreaterThanOrEqual(40)
    expect(await touchHeight(page.getByTestId('template-item').first())).toBeGreaterThanOrEqual(by(40, 43.5))
    await screen(page, 'Control+7', 'page-routines')
    expect(await px(page, '[data-testid="routines-list"]', 'padding-top'), 'Rutyny: padding').toBe(by(8, 12))
    // „+ Rutyna” creates one: its row and the editor.
    await page.getByTestId('routine-new').click()
    await expect(page.getByTestId('routine-editor')).toBeVisible()
    expect(await px(page, '[data-testid="routine-editor"]', 'row-gap'), 'Rutyny: the editor’s gap').toBe(by(8, 16))
    expect(await px(page, '[data-testid="steps-normal"]', 'padding-top'), 'Rutyny: a version’s box').toBe(by(8, 12))
    await expect(page.getByTestId('routines-back')).toBeVisible()
    expect(await px(page, '[data-testid="routines-back"]', 'margin-bottom'), 'Rutyny: the back button').toBe(by(8, 12))
    expect(await touchHeight(page.getByTestId('routines-back'))).toBeGreaterThanOrEqual(43.5)
  })

  test(`Arkusz (${d}): nagłówek i treść ${by('gęściej', 'jak w 1.49.0')}, uchwyt i „×” z polem 44 px`, async ({ page }) => {
    await open(page, d)
    await page.getByTestId('day-menu').click()
    const sheet = page.locator('[data-sheet="sheet"]')
    await expect(sheet).toBeVisible()
    await expect.poll(async () => Math.round((await sheet.boundingBox())!.y + (await sheet.boundingBox())!.height)).toBe(844)
    expect(await px(page, '[data-sheet="sheet"] > h2', 'padding-top'), 'the sheet’s title').toBe(by(8, 12))
    expect(await px(page, '[data-sheet="sheet"] > .overflow-y-scroll', 'padding-top'), 'the sheet’s body').toBe(by(8, 12))
    // The grip and „×” keep 44 pt (D846).
    expect(await height(page, '[data-testid="sheet-grip"]')).toBeGreaterThanOrEqual(43.5)
    const close = (await page.getByTestId('sheet-close').boundingBox())!
    expect(close.height).toBeGreaterThanOrEqual(43.5)
    expect(close.width).toBeGreaterThanOrEqual(43.5)
    await page.getByTestId('sheet-close').click()
    await expect(sheet).toHaveCount(0)
  })
}
