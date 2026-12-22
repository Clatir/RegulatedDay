// The phone's screens (TEL5, T4250–T4299): every screen of the computers' window in one narrow column on an iPhone 13 (390 px) and an
// SE (375 px) – no horizontal scroll of the page, the controls at least 44 px, dialogs as sheets from the bottom, the settings without
// what only a computer sets (D812), an attachment fetched from OneDrive and shown in the app (T4265). The screens open by the keys the
// window has (Ctrl+digit, Ctrl+K, F1) – the phone's menu (TEL4) is not needed here. `RD_SHOTS=<folder>` saves a picture of each screen.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { attachmentJson } from '../../src/shared/model/attachment'
import { paths } from '../../src/shared/data/paths'
import { newSeries } from '../../src/shared/engine/series'
import { seriesJson } from '../../src/shared/model/series'
import { placeLogical } from '../../src/shared/time/day'
import { addDays } from '../../src/shared/time/zone'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = process.env.RD_SHOTS ?? ''
const NOTE_TEXT = 'Notatka z komputera do obejrzenia na telefonie'

let srv: PhoneServer
let today = ''

const BLOCKS = {
  today: [
    { id: 'b1', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'b2', categoryId: 'sesja', name: 'Sesja nauki', startMin: 27 * 60, durationMin: 90, fixed: true, origin: 'user' }
  ]
}

/** Frozen days with a log each and their grades (what „Statystyki” and „Pokój” count) – as a computer writes them (`tests/e2e/stats.spec.ts`). */
function seedFrozenDays(days: string[]): void {
  const grades: string[] = []
  for (const day of days) {
    const lines: string[] = []
    let n = 0
    const ev = (k: string, dom: string, at: number, extra: Record<string, unknown> = {}) => lines.push(JSON.stringify({ id: `seed-${day}-${n}`, c: 'seed', n: n++, t: at, l: at, v: 1, day, dom, k, at, ...extra }))
    ev('presence.first', 'meta', placeLogical(day, 7 * 60))
    ev('energy.checkin', 'energy', placeLogical(day, 8 * 60), { answers: { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] } })
    ev('request.start', 'timer', placeLogical(day, 12 * 60), { request: `r-${day}`, mode: 'now', person: 'mama', estimateMin: null, hardEndAt: null })
    ev('request.end', 'timer', placeLogical(day, 12 * 60 + 20), { request: `r-${day}` })
    grades.push(JSON.stringify({ day, at: placeLogical(addDays(day, 2), 9 * 60), v: 1, how: 'ready', know: { seed: n - 1 }, missing: [], grade: { boundary: 'kept', free: false, closed: 'ritual', dayType: 'zwykly' } }))
    srv.drive.put(`${FOLDER}/log/${day.slice(0, 4)}/${day}/seed.jsonl`, lines.join('\n') + '\n')
  }
  srv.drive.put(`${FOLDER}/grades/${days[0]!.slice(0, 4)}/seed.jsonl`, grades.join('\n') + '\n')
}

/** A PDF of one empty page (pdf.js rebuilds the table of references itself). */
const PDF_TEXT =
  [
    '%PDF-1.4',
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 300]>>endobj',
    'trailer<</Root 1 0 R>>',
    '%%EOF'
  ].join('\n') + '\n'

/** What the screens show besides today's blocks: a series, two attachments (a text file, a PDF) on the block „b1”, three frozen days. */
function seedMore(): void {
  const put = (rel: string, value: unknown) => srv.drive.put(`${FOLDER}/${rel}`, JSON.stringify(value, null, 2))
  const block = { categoryId: 'nauka', variantId: null, startMin: 15 * 60, durationMin: 30, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: 'Czytanie', routine: null }
  put('series/sr1.json', seriesJson(newSeries('sr1', block as never, addDays(today, 1), { kind: 'daily' }, 'ask', { until: null, count: null })))
  const file = { fileName: 'notatka.txt', size: NOTE_TEXT.length, ext: 'txt' }
  put('attachments/at1.json', attachmentJson({ id: 'at1', kind: 'file', name: 'notatka.txt', file, link: null, owner: { scope: 'day', date: today, blockId: 'b1' }, addedAt: Date.now(), removedAt: null }))
  srv.drive.put(`${FOLDER}/${paths.attachmentDir('at1')}/notatka.txt`, NOTE_TEXT)
  const pdf = { fileName: 'skan.pdf', size: PDF_TEXT.length, ext: 'pdf' }
  put('attachments/at2.json', attachmentJson({ id: 'at2', kind: 'file', name: 'skan.pdf', file: pdf, link: null, owner: { scope: 'day', date: today, blockId: 'b1' }, addedAt: Date.now() + 1000, removedAt: null }))
  srv.drive.put(`${FOLDER}/${paths.attachmentDir('at2')}/skan.pdf`, PDF_TEXT)
  seedFrozenDays([addDays(today, -4), addDays(today, -3), addDays(today, -2)])
}

async function open(page: Page): Promise<void> {
  srv = await startPhoneServer()
  ;({ today } = seedDrive(srv.drive, FOLDER, BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' }))
  seedMore()
  await page.addInitScript(
    (cfg) => {
      window.__RD_PHONE_TEST__ = cfg
    },
    { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT }
  )
  page.on('pageerror', (e) => console.error('pageerror', e))
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
}

test.afterEach(async () => {
  await srv?.close()
})

const SCREENS: Array<{ key: string; id: string; keys: string }> = [
  { key: 'week', id: 'page-week', keys: 'Control+3' },
  { key: 'calendar', id: 'page-calendar', keys: 'Control+2' },
  { key: 'stats', id: 'page-stats', keys: 'Control+4' },
  { key: 'templates', id: 'page-templates', keys: 'Control+6' },
  { key: 'routines', id: 'page-routines', keys: 'Control+7' },
  { key: 'room', id: 'page-room', keys: 'Control+8' },
  { key: 'history', id: 'page-history', keys: 'Control+9' },
  { key: 'settings', id: 'page-settings', keys: 'Control+Comma' }
]

/**
 * What sticks out of the screen to the right (a horizontal scroll of the page or of a column) – except inside a scroll the screen
 * itself makes (`data-hscroll`) – and the controls under 44 px (a switch counts by its label, a control in `data-dense` – the
 * tiles of the axis – or with its own hit area `data-hit` is let off). D898: a button of „Gęsta” counts with the reach of its pseudo-element (the
 * area of a finger, out to 44 px); a field (input, select) has none – on „Gęsta” it is 34 px, the least the rules allow it.
 */
async function audit(page: Page): Promise<{ wide: string[]; small: string[] }> {
  return page.evaluate(() => {
    const w = document.documentElement.clientWidth
    const wide: string[] = []
    const small: string[] = []
    const name = (el: Element) => `${el.tagName.toLowerCase()}[${(el as HTMLElement).dataset.testid ?? ''}]${(el.textContent ?? '').trim().slice(0, 24)}`
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect()
      if (r.width <= 0 || r.height <= 0) return false
      for (let p: Element | null = el; p; p = p.parentElement) if (getComputedStyle(p).visibility === 'hidden' || getComputedStyle(p).display === 'none') return false
      return true
    }
    // A clip of a tile or a line (overflow hidden, inside the screen) hides what is wider; the screen's own columns and the page do not.
    const clipped = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX
        if ((o === 'hidden' || o === 'clip') && p.getBoundingClientRect().right <= w + 1 && (p.closest('[data-dense]') || p.matches('[data-dense], .truncate'))) return true
      }
      return false
    }
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      if (!visible(el) || el.closest('[data-hscroll]')) continue
      const r = el.getBoundingClientRect()
      if ((r.right > w + 1 || r.left < -1) && !clipped(el)) wide.push(`${name(el)} ${Math.round(r.left)}..${Math.round(r.right)}`)
      const o = getComputedStyle(el).overflowX
      if ((o === 'auto' || o === 'scroll') && el.scrollWidth > el.clientWidth + 1) wide.push(`${name(el)} scrolls to the side ${el.scrollWidth} > ${el.clientWidth}`)
    }
    const targets = 'button:not([role=switch]), a[href], select, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), [role=button], [role=radio], [role=tab], [role=option]'
    for (const el of Array.from(document.body.querySelectorAll(targets))) {
      if (!visible(el) || el.closest('[data-dense], [data-hit]') || el.matches('[data-hit]')) continue
      const r = el.getBoundingClientRect()
      const after = getComputedStyle(el, '::after')
      const px = (v: string) => (v === 'auto' ? 0 : parseFloat(v) || 0)
      const reaches = after.content !== 'none' && after.position === 'absolute'
      const width = r.width + (reaches ? Math.max(0, -px(after.left)) + Math.max(0, -px(after.right)) : 0)
      const height = r.height + (reaches ? Math.max(0, -px(after.top)) + Math.max(0, -px(after.bottom)) : 0)
      const field = el.matches('input, select') && document.documentElement.dataset.density === 'dense'
      // D904, T4945: the area of the day's row's buttons is the row's 39 px high (not over the bar above nor the day below), of the bar „Teraz” buttons its 40 px; 44 wide.
      const rowIds = ['day-prev', 'day-title', 'day-next', 'day-menu', 'day-back', 'bar-phone-open', 'bar-phone-confirm', 'bar-phone-cancel', 'bar-phone-main', 'phone-sync']
      const rowButton = document.documentElement.dataset.density === 'dense' && rowIds.includes((el as HTMLElement).dataset.testid ?? '') && el.closest('[role=menu]') == null
      if (height < (field ? 33.5 : rowButton ? 38.5 : 43.5) || width < 43.5) small.push(`${name(el)} ${Math.round(width)}x${Math.round(height)}`)
    }
    for (const el of Array.from(document.body.querySelectorAll('[role=switch], input[type=checkbox], input[type=radio]'))) {
      if (!visible(el) || el.closest('[data-dense]')) continue
      const own = el.getBoundingClientRect()
      const box = own.height >= 43.5 ? own : (el.closest('label') ?? el).getBoundingClientRect()
      if (box.height < 43.5) small.push(`${name(el)} switch ${Math.round(box.height)}`)
    }
    return { wide: wide.slice(0, 15), small: small.slice(0, 25) }
  })
}

/** The screen as it is: nothing to the side, every control a finger can hit; a picture of it when asked for. */
async function checkScreen(page: Page, key: string, size: number): Promise<void> {
  await page.waitForTimeout(300)
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    await page.screenshot({ path: join(SHOTS, `tel5-${key}-${size}.png`) })
  }
  const found = await audit(page)
  expect.soft(found.wide, `${key} wide`).toEqual([])
  expect.soft(found.small, `${key} small`).toEqual([])
}

for (const size of [{ w: 390, h: 844 }, { w: 375, h: 667 }]) {
  test(`ekrany bez poziomego przewijania i z celami dotyku ≥ 44 px – ${size.w} px`, async ({ page }) => {
    await open(page)
    await page.setViewportSize({ width: size.w, height: size.h })
    for (const s of SCREENS) {
      await page.keyboard.press(s.keys)
      await expect(page.getByTestId(s.id)).toBeVisible()
      await checkScreen(page, s.key, size.w)
    }
  })
}

// T4372: WebKit of Apple (an iPhone, macOS) ignores the height of a native `<select>` (28 px with `min-height: 44px`) – the phone's selects
// draw themselves (`appearance: none`), so the height is a CSS one on every engine. The computed style is what Windows can check.
test('pola wyboru w trybie telefonu: własny wygląd (appearance none), min. 44 px, 16 px czcionki, strzałka (T4372)', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 375, height: 667 })
  await page.keyboard.press('Control+Comma')
  await expect(page.getByTestId('page-settings')).toBeVisible()
  const selects = page.locator('main select:visible')
  expect(await selects.count()).toBeGreaterThan(0)
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    await selects.first().scrollIntoViewIfNeeded()
    await page.screenshot({ path: join(SHOTS, 'tel5-select-375.png') })
  }
  const found = await selects.evaluateAll((els) =>
    els.map((el) => {
      const s = getComputedStyle(el)
      return {
        appearance: s.appearance,
        webkit: (s as CSSStyleDeclaration & { webkitAppearance: string }).webkitAppearance,
        minHeight: s.minHeight,
        fontSize: s.fontSize,
        arrow: s.backgroundImage.startsWith('url('),
        pad: parseFloat(s.paddingRight),
        height: el.getBoundingClientRect().height
      }
    })
  )
  for (const f of found) {
    expect(f.appearance).toBe('none')
    expect(f.webkit).toBe('none')
    // D898: 34 px on „Gęsta” (the default), 44 px on „Zwykła” – either way a CSS height, never the native one.
    expect(f.minHeight).toBe('34px')
    expect(f.fontSize).toBe('16px')
    expect(f.arrow).toBe(true)
    expect(f.pad).toBeGreaterThanOrEqual(32)
    expect(f.height).toBeGreaterThanOrEqual(33.5)
  }
})

test('Ustawienia: wspólne edytowalne, bez sekcji tylko komputera – jedna linia „na komputerze” (D812)', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 375, height: 667 })
  await page.keyboard.press('Control+Comma')
  await expect(page.getByTestId('page-settings')).toBeVisible()
  for (const id of ['settings-bar', 'settings-data', 'settings-updates', 'settings-info', 'field-autostart', 'field-zoom', 'field-sound']) await expect(page.getByTestId(id), id).toHaveCount(0)
  for (const id of ['settings-modules', 'settings-daytypes', 'settings-categories', 'settings-calendars', 'settings-lectures', 'settings-computers', 'settings-notices', 'settings-machine', 'field-notices', 'field-brightness']) await expect(page.getByTestId(id), id).toHaveCount(1)
  await expect(page.getByTestId('settings-pc-only')).toHaveText('Na komputerze: pasek, autostart, skrót „Do Skrzynki”, skala, kopie, aktualizacje.')
  // The table of types is a card each; a value typed is saved (the same as on a computer).
  await expect(page.getByTestId('daytype-card-zwykly')).toBeVisible()
  const budget = page.getByTestId('setting-zwykly-budgetMin')
  await budget.fill('6:30')
  await budget.press('Enter')
  await expect(budget).toHaveValue(/6/)
  // The search of the settings does not find what only a computer sets.
  await page.getByTestId('settings-search').fill('autostart')
  await expect(page.getByTestId('settings-search-none')).toBeVisible()
  // The computers' list has the phone's own row (T4022).
  await expect(page.getByTestId('settings-computers')).toContainText('ten telefon')
})

async function diag(page: Page, tag: string, testId: string): Promise<void> {
  // TEMP diagnostic (Playwright 1.66 WebKit on macOS) – removed before merge.
  const d = await page.evaluate((id) => {
    const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
    const r = el?.getBoundingClientRect()
    const vv = window.visualViewport
    const at = r ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null
    const se = document.scrollingElement as HTMLElement | null
    return { inner: [innerWidth, innerHeight], screen: [screen.width, screen.height], scroll: [scrollX, scrollY], se: se ? [se.tagName, se.scrollTop, se.scrollHeight, se.clientHeight] : null, body: [document.body.scrollTop, document.body.scrollHeight], vv: vv ? [vv.offsetTop, vv.pageTop, vv.height, vv.width, vv.scale] : null, kb: getComputedStyle(document.documentElement).getPropertyValue('--kb-inset'), rect: r ? [r.x, r.y, r.width, r.height] : null, at: at ? `${at.tagName}#${(at as HTMLElement).dataset.testid ?? ''}` : null, active: (document.activeElement as HTMLElement | null)?.dataset?.testid ?? document.activeElement?.tagName }
  }, testId)
  console.log('DIAG', tag, JSON.stringify(d))
}

/**
 * A point of the column `date` where a tap meets nothing but the column: no tile, not the sticky head, the nav, the energy strip – found from
 * the page itself (`elementFromPoint`, the box that scrolls the columns moved step by step, 16 px of clear space around), so the test does not depend on the hour it
 * runs at (the axis opens scrolled to „now”, a day's tiles stand where its plan puts them).
 */
async function emptySpot(page: Page, date: string): Promise<{ x: number; y: number }> {
  const spot = await page.evaluate((date) => {
    const col = document.querySelector<HTMLElement>(`[data-week-col="${date}"]`)!
    let scroll: HTMLElement | null = col.parentElement
    while (scroll && !['auto', 'scroll'].includes(getComputedStyle(scroll).overflowY)) scroll = scroll.parentElement
    if (!scroll) return null
    const r = col.getBoundingClientRect()
    const x = Math.round(r.x + r.width / 2)
    const free = (y: number): boolean => {
      const el = document.elementFromPoint(x, y)
      return el !== null && col.contains(el) && !el.closest('[data-tile-id], [data-testid^="week-energy"]')
    }
    for (let top = 0; top <= scroll.scrollHeight; top += 100) {
      scroll.scrollTop = top
      for (let y = 16; y < window.innerHeight - 16; y += 4) if ([-16, -8, 0, 8, 16].every((d) => free(y + d))) return { x, y }
    }
    return null
  }, date)
  expect(spot, 'a free hour in the column of ' + date).not.toBeNull()
  return spot!
}

test('Tydzień: „3 dni” najpierw, tydzień przewija się w bok, nowy blok to arkusz z „Dodaj”', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.keyboard.press('Control+3')
  await expect(page.getByTestId('week')).toHaveAttribute('data-mode', '3days')
  await expect(page.getByTestId('week-modes')).toBeVisible()
  // „Tydzień”: seven columns, a scroll of their own – the page itself does not move to the side.
  await page.getByTestId('week-mode-week').click()
  const scroll = page.getByTestId('week-scroll')
  await expect(scroll).toBeVisible()
  expect(await scroll.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  await checkScreen(page, 'week-7', 390)
  // „Agenda”: a list, each block a row of 44 px at least.
  await page.getByTestId('week-mode-agenda').click()
  await expect(page.getByTestId('agenda')).toBeVisible()
  await checkScreen(page, 'week-agenda', 390)
  // A tap on an empty hour of „3 dni”: the small window is a sheet from the bottom, with its own „Dodaj”.
  await page.getByTestId('week-mode-3days').click()
  // „3 dni” stands on today in the middle: the third column is tomorrow's. A tap on an empty hour of it – found, not fixed (its sessions and the
  // series' block stand where the plan puts them, the axis is scrolled by the hour of the day).
  await expect(page.locator('[data-week-col]').nth(2)).toHaveAttribute('data-week-col', addDays(today, 1))
  await diag(page, 't1-before-spot', 'week')
  const spot = await emptySpot(page, addDays(today, 1))
  console.log('DIAG t1-spot', JSON.stringify(spot))
  await page.mouse.click(spot.x, spot.y)
  const sheet = page.getByTestId('week-new')
  await expect(sheet).toBeVisible()
  await diag(page, 't1-sheet', 'week-new-cancel')
  await expect(sheet).toHaveAttribute('data-sheet', 'sheet')
  expect(await sheet.evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(390)
  await expect(page.getByTestId('week-new-add')).toBeVisible()
  await checkScreen(page, 'week-new', 390)
  await diag(page, 't1-after-check', 'week-new-cancel')
  await page.getByTestId('week-new-cancel').click()
  await expect(sheet).toHaveCount(0)
})

test('Tydzień → „Więcej” nowego bloku: szkic z wpisaną nazwą zapisuje „×” arkusza w „Dziś” (przegląd TELN3 gr. 2, T4641)', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.keyboard.press('Control+3')
  await page.getByTestId('week-mode-3days').click()
  const day = addDays(today, 1)
  await expect(page.locator('[data-week-col]').nth(2)).toHaveAttribute('data-week-col', day)
  const spot = await emptySpot(page, day)
  await page.mouse.click(spot.x, spot.y)
  await expect(page.getByTestId('week-new')).toBeVisible()
  await diag(page, 't2-sheet', 'week-new-more')
  await page.getByTestId('week-new-name').fill('Blok z Więcej')
  await diag(page, 't2-after-fill', 'week-new-more')
  await page.getByTestId('week-new-more').click({ timeout: 10_000 }).catch(async (e) => {
    await diag(page, 't2-click-failed', 'week-new-more')
    throw e
  })
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  await expect(page.getByTestId('block-draft-hint')).toHaveText('Zapisze się, gdy opuścisz panel')
  await page.getByTestId('phone-sheet-close').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText('Blok z Więcej').first()).toBeVisible()
})

test('Kalendarz: dotknięcie dnia pokazuje jego listę, „Otwórz dzień” otwiera plan, „Zaznacz dni” zaznacza dotknięciem; PDF zjazdów – na komputerze', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 375, height: 667 })
  await page.keyboard.press('Control+2')
  await expect(page.getByTestId('calendar-pdf-pc')).toBeVisible()
  await expect(page.getByTestId('calendar-zjazdy')).toHaveCount(0)
  await page.getByTestId('calendar-pick').click()
  await page.getByTestId(`day-${addDays(today, 3)}`).click()
  await page.getByTestId(`day-${addDays(today, 4)}`).click()
  await expect(page.getByTestId('calendar-selection')).toHaveText('Zaznaczone dni: 2')
  await checkScreen(page, 'calendar-pick', 375)
  await page.getByTestId('calendar-pick').click()
  // D864: a tap shows the day's list under the grid, „Otwórz dzień” opens the plan.
  await page.getByTestId(`day-${today}`).click()
  await expect(page.getByTestId('day-peek')).toBeVisible()
  await page.getByTestId('day-peek-open').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
})

test('Szablony i serie: lista, potem edytor na cały ekran z „‹ Szablony”', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 375, height: 667 })
  await page.keyboard.press('Control+6')
  await expect(page.getByTestId('templates-list')).toBeVisible()
  await expect(page.getByTestId('template-editor')).toHaveCount(0)
  await page.getByTestId('template-item').first().click()
  await expect(page.getByTestId('template-editor')).toBeVisible()
  await expect(page.getByTestId('templates-list')).toBeHidden()
  await checkScreen(page, 'template-editor', 375)
  await page.getByTestId('templates-back').click()
  await expect(page.getByTestId('templates-list')).toBeVisible()
  // A series of the list: its form, then the panel of its block under it.
  await page.getByTestId('series-item').first().click()
  await expect(page.getByTestId('series-editor')).toBeVisible()
  await expect(page.getByTestId('block-editor')).toBeVisible()
  await checkScreen(page, 'series-editor', 375)
  await page.getByTestId('templates-back').click()
  await expect(page.getByTestId('series-item').first()).toBeVisible()
})

test('Rutyny i Historia: lista, potem rekord na cały ekran; usunięte jako karty', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 375, height: 667 })
  await page.keyboard.press('Control+7')
  await page.getByTestId('routine-new').click()
  await expect(page.getByTestId('routine-editor')).toBeVisible()
  await expect(page.getByTestId('routines-list')).toBeHidden()
  await checkScreen(page, 'routine-editor', 375)
  await page.getByTestId('routines-back').click()
  await expect(page.getByTestId('routine-item')).toHaveCount(1)
  await page.keyboard.press('Control+9')
  await expect(page.getByTestId('page-history')).toBeVisible()
  await page.getByTestId('history-removed-toggle').click()
  await checkScreen(page, 'history-removed', 375)
})

test('Statystyki i Pokój z danymi: tabele jako karty, wykres w przewijaniu własnym', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 375, height: 667 })
  await page.keyboard.press('Control+4')
  await expect(page.getByTestId('stats')).toBeVisible()
  await page.getByTestId('stats-period').getByText('3 miesiące').click()
  await page.waitForTimeout(500)
  await checkScreen(page, 'stats-data', 375)
  await page.keyboard.press('Control+8')
  await expect(page.getByTestId('page-room')).toBeVisible()
  await checkScreen(page, 'room-data', 375)
})

test('Szukaj to pełny ekran z „Zamknij”, pomoc bez skrótów klawiszowych', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 375, height: 667 })
  await page.keyboard.press('Control+k')
  const search = page.getByTestId('search')
  await expect(search).toBeVisible()
  // Over the whole window above the menu (UX-TEL-8: the menu stays in front).
  const navTop = Math.round((await page.getByTestId('phone-nav-panel').boundingBox())!.y)
  expect(await search.evaluate((el) => [Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)])).toEqual([375, navTop])
  await page.getByTestId('search-input').fill('rapo')
  await expect(page.getByTestId('search-hit').first()).toBeVisible()
  await checkScreen(page, 'search', 375)
  await page.getByTestId('search-close').click()
  await expect(search).toHaveCount(0)
  // F1 on a phone: not the list of shortcuts – the concepts; no way to the list.
  await page.keyboard.press('F1')
  await expect(page.getByTestId('help-concepts')).toBeVisible()
  await expect(page.getByTestId('help-shortcuts')).toHaveCount(0)
  await expect(page.getByTestId('help-to-shortcuts')).toHaveCount(0)
  await expect(page.getByTestId('help-concepts')).toHaveAttribute('data-sheet', 'sheet')
  await checkScreen(page, 'help', 375)
})

test('Załącznik z komputera: dotknięcie pobiera plik z OneDrive i pokazuje go w aplikacji; plików się tu nie dodaje', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 390, height: 844 })
  const tile = page.getByTestId('block-b1')
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  const panel = page.getByTestId('phone-block-panel')
  await expect(panel.getByTestId('attachment')).toHaveCount(2)
  await expect(panel.getByTestId('attach-pick')).toHaveCount(0)
  await expect(panel.getByTestId('attachment-show')).toHaveCount(0)
  await expect(panel.getByTestId('attach-pc-only')).toHaveText('Dodawanie plików – na komputerze.')
  await panel.getByTestId('attachment').filter({ hasText: 'notatka.txt' }).getByTestId('attachment-open').click()
  const preview = page.getByTestId('file-preview')
  await expect(preview).toBeVisible()
  await expect(page.getByTestId('file-preview-name')).toHaveText('notatka.txt')
  await expect(page.getByTestId('file-preview-text')).toHaveText(NOTE_TEXT)
  await checkScreen(page, 'attachment-preview', 390)
  await page.getByTestId('file-preview-close').click()
  await expect(preview).toHaveCount(0)
})

test('„Otwórz wszystko”: jeden podgląd z ‹ ›, plik pobierany przy wejściu; PDF rysowany stronami na płótnie (T4267)', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 390, height: 844 })
  const tile = page.getByTestId('block-b1')
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  await page.getByTestId('phone-block-panel').getByTestId('attach-open-all').click()
  const preview = page.getByTestId('file-preview')
  await expect(preview).toBeVisible()
  await expect(page.getByTestId('file-preview-count')).toHaveText('1 / 2')
  const first = await page.getByTestId('file-preview-name').textContent()
  await page.getByTestId('file-preview-next').click()
  await expect(page.getByTestId('file-preview-count')).toHaveText('2 / 2')
  await expect(page.getByTestId('file-preview-next')).toBeDisabled()
  expect(await page.getByTestId('file-preview-name').textContent()).not.toBe(first)
  // The PDF: one page on a canvas, the zoom makes it wider than the screen (the box scrolls), no iframe.
  if ((await page.getByTestId('file-preview-name').textContent()) !== 'skan.pdf') await page.getByTestId('file-preview-prev').click()
  await expect(page.getByTestId('file-preview-name')).toHaveText('skan.pdf')
  await expect(page.getByTestId('pdf-canvas')).toBeVisible()
  await expect(page.getByTestId('pdf-page')).toHaveText('1 / 1')
  await expect(page.getByTestId('file-preview-frame')).toHaveCount(0)
  const fit = await page.getByTestId('pdf-canvas').evaluate((el) => el.getBoundingClientRect().width)
  await page.getByTestId('pdf-zoom-in').click()
  await page.getByTestId('pdf-zoom-in').click()
  await expect.poll(() => page.getByTestId('pdf-canvas').evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(fit * 1.9)
  expect(await page.getByTestId('pdf-box').evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  await page.getByTestId('file-preview-close').click()
  await expect(preview).toHaveCount(0)
})

test('Tydzień na telefonie: nagłówek dni zostaje na górze, gdy przewijasz kolumny w dół (T4267)', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.keyboard.press('Control+3')
  await page.getByTestId('week-mode-week').click()
  const scroll = page.getByTestId('week-scroll')
  await expect(scroll).toBeVisible()
  expect(await scroll.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  const top = async () => Math.round(await page.getByTestId('week-head').evaluate((el) => el.getBoundingClientRect().top))
  const boxTop = Math.round(await scroll.evaluate((el) => el.getBoundingClientRect().top))
  await scroll.evaluate((el) => (el.scrollTop = el.scrollHeight))
  await expect.poll(top).toBe(boxTop)
})

test('Panel bloku (kroki, notatka, załączniki) i konfigurator kosztów: bez przewijania strony, cele dotyku ≥ 44 px', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 375, height: 667 })
  const tile = page.getByTestId('block-b1')
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  const panel = page.getByTestId('phone-block-panel')
  await expect(panel.getByTestId('block-steps')).toBeVisible()
  await panel.getByTestId('step-add').scrollIntoViewIfNeeded()
  // A step added; the order by arrows (no drag of a handle on a finger).
  await panel.getByPlaceholder(/krok/i).first().fill('Pierwszy krok')
  await panel.getByPlaceholder(/krok/i).first().press('Enter')
  await expect(panel.getByTestId('step')).toHaveCount(1)
  await panel.getByPlaceholder(/krok/i).first().fill('Drugi krok')
  await panel.getByPlaceholder(/krok/i).first().press('Enter')
  await expect(panel.getByTestId('step')).toHaveCount(2)
  await expect(panel.getByTestId('step-handle')).toHaveCount(0)
  // The arrows stand on the step touched (D865).
  await panel.getByTestId('step-title').first().click()
  await panel.getByTestId('step-down').first().click()
  await expect(panel.getByTestId('step-title').first()).toHaveValue('Drugi krok')
  await expect(panel.getByTestId('note-esc-hint')).toHaveCount(0)
  await checkScreen(page, 'block-panel-steps', 375)
  await panel.getByTestId('note-editor').scrollIntoViewIfNeeded()
  await checkScreen(page, 'block-panel-note', 375)
  await page.keyboard.press('Escape')
  // The cost configurator: the settings, the categories, its first step.
  await page.keyboard.press('Control+Comma')
  await page.getByTestId('settings-toc-toggle').click()
  await page.getByTestId('toc-settings-categories').click()
  await page.getByTestId('cost-wizard-open').click()
  await expect(page.getByTestId('cost-wizard')).toBeVisible()
  await checkScreen(page, 'cost-wizard', 375)
})
