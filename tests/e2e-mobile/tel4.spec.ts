// The phone's „Dziś” and shell (TEL4, D813): the bottom menu (Dziś · Tydzień · „+” · Sprawy · Szukaj · Więcej, D823), the block's panel as a sheet from
// the bottom, the quick entry as a sheet, the folded „Dzień” under the axis, the heading in one row and nothing wider than the screen
// at 375 px (an iPhone SE). `RD_SHOTS=<folder>` also saves a screenshot of every state (for the graphic summary).
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { newTask } from '../../src/shared/model/requests'
import { paths } from '../../src/shared/data/paths'
import { still, touchHeight } from './touch'
import { pinClock, runDayAt, TEST_MINUTE } from './clock'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = process.env.RD_SHOTS

let srv: PhoneServer
let today = ''

const BLOCKS = {
  today: [
    { id: 'pcblock', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'shop', categoryId: 'inne', name: 'Zakupy', startMin: 20 * 60, durationMin: 45, fixed: false, origin: 'user' }
  ]
}

async function prepare(page: Page, minute = TEST_MINUTE, blocks: typeof BLOCKS = BLOCKS): Promise<void> {
  srv = await startPhoneServer()
  // 15:00 of the logical day at any hour of the run (T6254): „+ Blok” has free hours after it, the blocks of the night are ahead.
  const now = runDayAt(minute)
  ;({ today } = seedDrive(srv.drive, FOLDER, blocks, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' }, now))
  // Two sprawy on the lists „Dziś” and „Skrzynka” – the screen „Sprawy” and the panel of the day have something to show.
  const task = (id: string, title: string, list: 'today' | 'inbox') => srv.drive.put(`${FOLDER}/${paths.record('request', id)}`, JSON.stringify(newTask(id, now, today, { title, list, estimateMin: 30 })))
  task('t1', 'Wymienić filtr', 'today')
  task('t2', 'Zadzwonić do banku', 'inbox')
  await pinClock(page, now)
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
  await expect(page.getByTestId('block-pcblock')).toBeVisible()
}

async function shot(page: Page, name: string): Promise<void> {
  // The slide-in of a sheet (160 ms) is over before the picture; the pictures are not part of the checks.
  if (SHOTS) await page.waitForTimeout(400)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/tel4-${name}.png` })
}

/** Nothing of the page is wider than the screen: no horizontal scroll of the page, of the window or of the heading of the day. */
async function noSideScroll(page: Page, what: string): Promise<void> {
  const wide = await page.evaluate(() => {
    const over = (el: Element | null) => (el ? el.scrollWidth - el.clientWidth : 0)
    return {
      page: document.documentElement.scrollWidth - window.innerWidth,
      body: document.body.scrollWidth - window.innerWidth,
      window: over(document.querySelector('[data-testid="main-window"]')),
      head: over(document.querySelector('[data-testid="day-head"]')),
      bar: over(document.querySelector('[data-testid="phone-header"]')),
      nav: over(document.querySelector('[data-testid="phone-nav"]'))
    }
  })
  expect(wide, what).toEqual({ page: 0, body: 0, window: 0, head: 0, bar: 0, nav: 0 })
}

const logs = () =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith('log/'))
    .map((f) => srv.drive.read(`${FOLDER}/${f}`) ?? '')
    .join('\n')

test('dolne menu: Dziś · Tydzień · Dodaj · Sprawy · Szukaj · Więcej (reszta ekranów i Telefon), pozycja aktywna podświetlona', async ({ page }) => {
  await prepare(page)
  await connect(page)
  const nav = page.getByTestId('phone-nav')
  await expect(nav.getByRole('button')).toHaveText(['Dziś', 'Tydzień', 'Dodaj', 'Sprawy', 'Szukaj', 'Więcej'])
  await expect(page.getByTestId('phone-nav-today')).toHaveAttribute('aria-current', 'page')
  // Every place of the menu is a finger's size (≥ 44 px), above the home indicator's area.
  for (const id of ['phone-nav-today', 'phone-nav-week', 'phone-nav-quick', 'phone-nav-requests', 'phone-nav-search', 'phone-nav-more']) {
    const box = (await page.getByTestId(id).boundingBox())!
    expect(box.height, id).toBeGreaterThanOrEqual(44)
    expect(box.width, id).toBeGreaterThanOrEqual(44)
  }
  await page.getByTestId('phone-nav-week').click()
  await expect(page.getByTestId('page-week')).toBeVisible()
  await expect(page.getByTestId('phone-nav-week')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('phone-nav-today')).not.toHaveAttribute('aria-current', 'page')
  await shot(page, 'week')
  await page.getByTestId('phone-nav-requests').click()
  await expect(page.getByTestId('requests')).toBeVisible()
  await expect(page.getByTestId('phone-nav-requests')).toHaveAttribute('aria-current', 'page')
  await shot(page, 'requests')
  // „Więcej”: the screens that are not in the menu and the phone's settings (the search has its own place, D823).
  await page.getByTestId('phone-nav-more').click()
  await expect(page.getByTestId('phone-nav-more')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('phone-more').getByRole('button')).toHaveText(['Kalendarz', 'Statystyki', 'Szablony', 'Rutyny', 'Pokój', 'Historia', 'Ustawienia', 'Jak to działa', 'Telefon i synchronizacja'])
  await expect(page.getByTestId('phone-more-search')).toHaveCount(0)
  await shot(page, 'more')
  await page.getByTestId('phone-more-calendar').click()
  await expect(page.getByTestId('page-calendar')).toBeVisible()
  await expect(page.getByTestId('phone-nav-more')).toHaveAttribute('aria-current', 'page')
  // „Szukaj” from the menu – also from „Więcej”: the palette on the full screen; the menu's place is active while it is open.
  await page.getByTestId('phone-nav-search').click()
  await expect(page.getByRole('dialog', { name: 'Szukaj' })).toBeVisible()
  await shot(page, 'search')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Szukaj' })).toHaveCount(0)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await expect(page.getByTestId('phone-settings')).toBeVisible()
  await shot(page, 'settings')
  // Back to „Dziś”: the window is as it was left (it stayed mounted).
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('block-pcblock')).toBeVisible()
  await expect(page.getByTestId('phone-nav-today')).toHaveAttribute('aria-current', 'page')
})

test('„Szukaj” w dolnym menu (D823): otwiera paletę na pełnym ekranie, jest aktywne, gdy paleta otwarta; sześć pozycji, podpisy w jednej linii i bez poziomego przewijania na 375 i 390 px', async ({ page }) => {
  await prepare(page)
  await connect(page)
  const IDS = ['phone-nav-today', 'phone-nav-week', 'phone-nav-quick', 'phone-nav-requests', 'phone-nav-search', 'phone-nav-more']
  for (const size of [{ width: 375, height: 667 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size)
    const nav = (await page.getByTestId('phone-nav').boundingBox())!
    expect(nav.width, 'the menu is the screen wide').toBe(size.width)
    let right = 0
    for (const id of IDS) {
      const box = (await page.getByTestId(id).boundingBox())!
      expect(box.width, `${id} at ${size.width}`).toBeGreaterThanOrEqual(44)
      expect(box.height, `${id} at ${size.width}`).toBeGreaterThanOrEqual(44)
      // In a row, left to right, not wider than the screen.
      expect(box.x, id).toBeGreaterThanOrEqual(right - 0.5)
      right = box.x + box.width
    }
    expect(right).toBeLessThanOrEqual(size.width + 0.5)
    // The captions: one line each, inside their place (not cut, not wrapped).
    const captions = await page.getByTestId('phone-nav').evaluate((el) =>
      [...el.querySelectorAll('button')].map((b) => {
        const own = b.getBoundingClientRect()
        // The words only (the icon's box is not a line of text).
        const words = document.createRange()
        const node = [...b.childNodes].flatMap((n) => (n.nodeType === 3 ? [n] : [...n.childNodes].filter((m) => m.nodeType === 3)))[0]
        if (node) words.selectNodeContents(node.parentNode === b ? b : node.parentNode!)
        const rects = node ? [...words.getClientRects()].filter((r) => r.width > 0 && r.height > 0) : []
        const box = words.getBoundingClientRect()
        return { id: b.dataset.testid, label: b.textContent, inside: !node || (box.left >= own.left - 0.5 && box.right <= own.right + 0.5), lines: new Set(rects.map((r) => Math.round(r.top))).size, clipped: b.scrollWidth - b.clientWidth }
      })
    )
    for (const c of captions) {
      expect(c.inside, `${c.id} caption at ${size.width}`).toBe(true)
      expect(c.clipped, `${c.id} clipped at ${size.width}`).toBeLessThanOrEqual(0)
      if (c.label !== '+') expect(c.lines, `${c.id} caption lines at ${size.width}`).toBe(1)
    }
    await noSideScroll(page, `the menu at ${size.width}`)
  }
  await page.setViewportSize({ width: 375, height: 667 })
  const search = page.getByTestId('phone-nav-search')
  await expect(search).not.toHaveAttribute('aria-current', 'page')
  await shot(page, 'today')
  await search.click()
  const dialog = page.getByRole('dialog', { name: 'Szukaj' })
  await expect(dialog).toBeVisible()
  // The menu stays in front (UX-TEL-8) – its place of the search is the active one while the palette is open; the palette ends where the menu begins.
  await expect(search).toHaveAttribute('aria-current', 'page')
  const navTop = Math.round((await page.getByTestId('phone-nav-panel').boundingBox())!.y)
  expect(await page.getByTestId('search').evaluate((el) => [Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)])).toEqual([375, navTop])
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(search).not.toHaveAttribute('aria-current', 'page')
  // Not among the places of „Więcej”.
  await page.getByTestId('phone-nav-more').click()
  await expect(page.getByTestId('phone-more-search')).toHaveCount(0)
  await expect(page.getByTestId('phone-more')).not.toContainText('Szukaj')
  // From „Więcej” the search opens over the window, as before.
  await search.click()
  await expect(dialog).toBeVisible()
  await expect(page.getByTestId('phone-more')).toHaveCount(0)
})

test('arkusz bloku: dotknięcie otwiera go od dołu, „Start” zapisuje zdarzenie na OneDrive, „×” i przesunięcie w dół zamykają', async ({ page }) => {
  await prepare(page)
  await connect(page)
  await shot(page, 'today')
  const tile = page.getByTestId('block-pcblock')
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  await expect(sheet.getByTestId('block-name')).toHaveValue('Raport z komputera')
  // From the bottom: its lower edge is the screen's, its top is below the bar of the window (the axis is still seen above).
  const view = page.viewportSize()!
  await expect.poll(async () => { const b = (await sheet.locator('[data-phone-sheet]').boundingBox())!; return Math.round(b.y + b.height) }).toBe(view.height)
  expect((await sheet.locator('[data-phone-sheet]').boundingBox())!.y).toBeGreaterThan(40)
  await shot(page, 'block-sheet')
  // „×” closes.
  await page.getByTestId('phone-sheet-close').click()
  await expect(sheet).toHaveCount(0)
  // A tap on the dark backdrop closes too.
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  await expect(sheet).toBeVisible()
  await page.mouse.click(view.width / 2, 20)
  await expect(sheet).toHaveCount(0)
  // A drag of the grip down closes it.
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  await expect(sheet).toBeVisible()
  const grip = (await page.getByTestId('phone-sheet-grip').boundingBox())!
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
  await page.mouse.down()
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2 + 40, { steps: 4 })
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2 + 160, { steps: 4 })
  await page.mouse.up()
  await expect(sheet).toHaveCount(0)
  // „Start” from the sheet: the event is written to the log of the day on OneDrive.
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  await expect(sheet).toBeVisible()
  const start = sheet.getByTestId('block-timer-start')
  // A finger's area (D898: the button looks 30 px high on „Gęsta”, its area reaches out to 44).
  expect(await touchHeight(start)).toBeGreaterThanOrEqual(44)
  await start.click()
  await expect.poll(logs, { timeout: 30_000 }).toContain('block.start')
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 30_000 })
  await noSideScroll(page, 'after the start')
})

test('szybki wpis: „+” otwiera arkusz, Enter zapisuje sprawę w Skrzynce i zamyka arkusz', async ({ page }) => {
  await prepare(page)
  await connect(page)
  await page.getByTestId('phone-nav-quick').click()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toBeVisible()
  await expect(page.getByTestId('quick-title')).toBeFocused()
  await shot(page, 'quick')
  await page.getByTestId('quick-title').fill('Kupić baterie !jutro')
  await expect(page.getByTestId('quick-preview')).toBeVisible()
  await shot(page, 'quick-typed')
  await page.getByTestId('quick-title').press('Enter')
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText('Dodano do Skrzynki: Kupić baterie')).toBeVisible()
  // The toast stands above the menu, not under it.
  const toastBox = (await page.locator('[data-toast]').boundingBox())!
  const navBox = (await page.getByTestId('phone-nav').boundingBox())!
  expect(toastBox.y + toastBox.height).toBeLessThanOrEqual(navBox.y)
  await shot(page, 'quick-saved')
  const titles = () =>
    srv.drive
      .files(FOLDER)
      .filter((f) => f.startsWith('requests/'))
      .map((f) => (JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as { title?: string }).title)
  await expect.poll(titles, { timeout: 30_000 }).toContain('Kupić baterie')
  // The sprawa is on the screen „Sprawy”.
  await page.getByTestId('phone-nav-requests').click()
  // The titles of the tasks stand as words (a field only in an opened sprawa, D877).
  await expect.poll(() => page.getByTestId('requests').getByTestId('case-title-text').allTextContents()).toContain('Kupić baterie')
  // From the sheet over another screen too; „×” and Esc close it without a write.
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('phone-quick-close').click()
  await expect(sheet).toHaveCount(0)
  await page.getByTestId('phone-nav-quick').click()
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
})

test('szybki wpis: „Do Skrzynki” zapisuje, klawisz „Wyślij”, podpowiedź bez Enter i Esc; tekst zostaje po zamknięciu arkusza (P-26, D847, D1125)', async ({ page }) => {
  await prepare(page)
  await connect(page)
  await page.getByTestId('phone-nav-quick').click()
  const sheet = page.getByTestId('phone-quick-sheet')
  const title = page.getByTestId('quick-title')
  await expect(title).toHaveAttribute('enterkeyhint', 'send')
  expect(await title.getAttribute('placeholder')).not.toMatch(/Enter|Esc/)
  await expect(page.getByTestId('quick-save')).toHaveCount(0)
  // The text survives „×” – and the backdrop.
  await title.fill('Niedokończona myśl')
  await page.getByTestId('phone-quick-close').click()
  await expect(sheet).toHaveCount(0)
  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('quick-title')).toHaveValue('Niedokończona myśl')
  await page.getByTestId('phone-quick-backdrop').click({ position: { x: 10, y: 10 } })
  await expect(sheet).toHaveCount(0)
  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('quick-title')).toHaveValue('Niedokończona myśl')
  await still(page)
  expect((await page.getByTestId('quick-save').boundingBox())!.height).toBeGreaterThanOrEqual(44)
  // „Do Skrzynki” saves, closes the sheet and clears the text.
  await page.getByTestId('quick-save').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText('Dodano do Skrzynki: Niedokończona myśl')).toBeVisible()
  const titles = () =>
    srv.drive
      .files(FOLDER)
      .filter((f) => f.startsWith('requests/'))
      .map((f) => (JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as { title?: string }).title)
  await expect.poll(titles, { timeout: 30_000 }).toContain('Niedokończona myśl')
  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('quick-title')).toHaveValue('')
})

test('szybki wpis z „Więcej”: dymek „Dodano do Skrzynki” jest widoczny (jeden), zakładka się nie zmienia; tło szybkiego wpisu ma własny znacznik', async ({ page }) => {
  await prepare(page)
  await connect(page)
  await page.getByTestId('phone-nav-more').click()
  await expect(page.getByTestId('phone-more')).toBeVisible()
  await page.getByTestId('phone-nav-quick').click()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toBeVisible()
  // The backdrop of the quick entry is its own (the block's sheet has `phone-sheet-backdrop`).
  await expect(page.getByTestId('phone-sheet-backdrop')).toHaveCount(0)
  await page.getByTestId('quick-title').fill('Kupić klej')
  await page.getByTestId('quick-title').press('Enter')
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText('Dodano do Skrzynki: Kupić klej')).toBeVisible()
  await expect(page.locator('[data-toast]')).toHaveCount(1)
  await expect(page.getByTestId('phone-more')).toBeVisible()
  // A tap on the dark backdrop closes the sheet without a write.
  await page.getByTestId('phone-nav-quick').click()
  await expect(sheet).toBeVisible()
  await page.getByTestId('phone-quick-backdrop').click({ position: { x: 20, y: 20 } })
  await expect(sheet).toHaveCount(0)
})

test('dotknięcie daty w nagłówku „Dziś” wraca do dziś (D895); na dzisiejszym dniu nic nie zmienia', async ({ page }) => {
  await prepare(page)
  await connect(page)
  const title = page.getByTestId('day-title')
  const text = page.getByTestId('day-title-text')
  const todayTitle = await text.innerText()
  expect(todayTitle).toMatch(/^Dziś, /)
  await page.getByTestId('day-next').click()
  await page.getByTestId('day-next').click()
  await expect(text).not.toHaveText(todayTitle)
  await title.click()
  await expect(text).toHaveText(todayTitle)
  await expect(title).toBeDisabled()
})

test('„Dziś” z „Więcej” wraca do okna bez gubienia otwartego dnia; „Dziś” na „Dziś” – do dzisiaj', async ({ page }) => {
  await prepare(page)
  await connect(page)
  const title = page.getByTestId('day-title-text')
  const todayTitle = await title.innerText()
  await page.getByTestId('day-next').click()
  await expect(title).not.toHaveText(todayTitle)
  const tomorrowTitle = await title.innerText()
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('phone-nav-today')).toHaveAttribute('aria-current', 'page')
  await expect(title).toHaveText(tomorrowTitle)
  // „Dziś” tapped on „Dziś”: today.
  await page.getByTestId('phone-nav-today').click()
  await expect(title).toHaveText(todayTitle)
})

test('dotknięcie powiadomienia przy otwartym szybkim wpisie nie kasuje wpisanego tekstu', async ({ page }) => {
  await prepare(page)
  await connect(page)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-title').fill('Wpis w toku')
  await page.evaluate(() => window.rd.showMain('today'))
  // The window comes to the front, the sheet and its text stay.
  await expect(page.getByTestId('phone-more')).toHaveCount(0)
  await expect(page.getByTestId('phone-quick-sheet')).toBeVisible()
  await expect(page.getByTestId('quick-title')).toHaveValue('Wpis w toku')
})

test('sprawy w „Dzień” na telefonie nie dają się przeciągać (przewijanie palcem nie jest wyłączone)', async ({ page }) => {
  await prepare(page)
  await connect(page)
  const fold = page.getByTestId('day-fold')
  await fold.scrollIntoViewIfNeeded()
  await fold.click()
  const chip = page.getByTestId('day-fold-body').getByTestId('case-chip').first()
  await chip.scrollIntoViewIfNeeded()
  expect(await chip.evaluate((el) => getComputedStyle(el).touchAction)).not.toBe('none')
  const b = (await chip.boundingBox())!
  await page.mouse.move(b.x + 20, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + 20, b.y + b.height / 2 - 60, { steps: 6 })
  // No ghost of a dragged sprawa follows the finger.
  await expect(page.getByTestId('case-drag')).toHaveCount(0)
  await page.mouse.up()
})

test('sekcja „Dzień” pod osią: zwinięta z podsumowaniem w jednej linii, rozwija się dotknięciem', async ({ page }) => {
  await prepare(page)
  await connect(page)
  const fold = page.getByTestId('day-fold')
  await fold.scrollIntoViewIfNeeded()
  await expect(fold).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('day-fold-summary')).toHaveText(/ostrzeże/)
  await expect(page.getByTestId('day-fold-body')).toHaveCount(0)
  expect((await fold.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  // Under the axis: its top is below the last block's.
  const lastBlock = (await page.getByTestId('block-shop').boundingBox())!
  expect((await fold.boundingBox())!.y).toBeGreaterThan(lastBlock.y)
  await shot(page, 'fold-closed')
  await fold.click()
  await expect(fold).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByTestId('day-fold-body')).toBeVisible()
  await expect(page.getByTestId('day-fold-body')).toContainText('Wymienić filtr')
  await fold.evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await shot(page, 'fold-open')
  await fold.click()
  await expect(page.getByTestId('day-fold-body')).toHaveCount(0)
  // The side panel beside the axis is not on the phone.
  await expect(page.getByTestId('day-side')).toHaveCount(1)
})

test('pasek „Teraz” w jednej linii (D827): nazwa, czas, jeden przycisk; dotknięcie linii otwiera od dołu arkusz „Teraz” (D1127), linia stoi dalej', async ({ page }) => {
  await prepare(page)
  await connect(page)
  const line = page.getByTestId('bar-phone-line')
  await expect(line).toBeVisible()
  await expect(page.getByTestId('bar-buttons')).toHaveCount(0)
  // One line of the dense look (D898 „Gęsta”, the default): the line with its border 32 px in the bar's row of 40 px (41 with its line) – its buttons 30 px, their area 44 wide and the bar's
  // own 40 px high (`ScrollAway` cuts more, T4945; `density.spec.ts`; „Zwykła”: 44 px) – and at most one button of the bar.
  const box = (await line.boundingBox())!
  expect(box.height).toBeGreaterThanOrEqual(31.5)
  expect(box.height).toBeLessThan(44)
  expect((await page.getByTestId('phone-header').boundingBox())!.height).toBeCloseTo(41, 0)
  expect(await line.getByRole('button').count()).toBeLessThanOrEqual(2)
  await noSideScroll(page, 'pasek zwinięty')
  await shot(page, 'bar-folded')
  const open = page.getByTestId('bar-phone-open')
  await expect(open).toHaveAttribute('aria-expanded', 'false')
  await open.click()
  const sheet = page.getByTestId('phone-now')
  await expect(sheet.getByTestId('bar-quick')).toBeVisible()
  await expect(open).toHaveAttribute('aria-expanded', 'true')
  // The line, its button and the place they stand in – as before.
  expect((await line.boundingBox())!).toEqual(box)
  await expect(page.getByTestId('bar-main')).toHaveCount(0)
  const close = sheet.getByTestId('sheet-close')
  await still(page)
  expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await shot(page, 'bar-open')
  await close.click()
  await expect(sheet).toHaveCount(0)
  await expect(line).toBeVisible()
  // Another screen has the same line; the sheet opens there too.
  await page.getByTestId('phone-nav-week').click()
  await open.click()
  await expect(sheet.getByTestId('bar-quick')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
})

test('przewinięcie osi palcem w dół chowa linię synchronizacji i pasek, w górę – wracają (D830); oś zyskuje miejsce bez skoku', async ({ page }) => {
  await prepare(page)
  await connect(page)
  const scroll = page.getByTestId('day-scroll')
  // D898: the sync's state stands in the row of the bar – it goes away with it.
  const sync = page.getByTestId('phone-header-away')
  const head = page.getByTestId('phone-header-away')
  await expect(page.getByTestId('phone-header').getByTestId('phone-sync')).toBeVisible()
  // A finger on the axis while it scrolls, a frame a step (the events of a pan; the position set by the page – one way for both engines).
  const pan = (by: number) =>
    scroll.evaluate(async (el, by) => {
      const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))
      el.dispatchEvent(new Event('touchstart', { bubbles: true }))
      for (let i = 0; i < 6; i++) {
        el.dispatchEvent(new Event('touchmove', { bubbles: true }))
        el.scrollTop += by / 6
        await frame()
      }
      await frame()
      el.dispatchEvent(new Event('touchend', { bubbles: true }))
    }, by)
  // The page's own scroll (no finger) changes nothing.
  await scroll.evaluate(async (el) => {
    el.scrollTop = 0
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))))
  })
  await expect(sync).toHaveAttribute('data-away', 'off')
  const tall = (await scroll.boundingBox())!.height
  await pan(300)
  await expect(sync).toHaveAttribute('data-away', 'on')
  await expect(head).toHaveAttribute('data-away', 'on')
  const at = await scroll.evaluate((el) => el.scrollTop)
  // The room closes with them: the axis is taller by it, its position the same.
  await expect.poll(async () => (await head.boundingBox())!.height).toBeLessThan(1)
  await expect.poll(async () => (await scroll.boundingBox())!.height).toBeGreaterThan(tall + 40)
  expect(await scroll.evaluate((el) => el.scrollTop)).toBe(at)
  await shot(page, 'scrolled-away')
  // Up a little (after the layout settled): both back.
  await expect
    .poll(async () => {
      await pan(-30)
      return sync.getAttribute('data-away')
    })
    .toBe('off')
  await expect(head).toHaveAttribute('data-away', 'off')
  // Under the sheet „Teraz” (D1127) nothing goes away.
  await page.getByTestId('bar-phone-open').click()
  await expect(page.getByTestId('phone-now')).toBeVisible()
  await pan(300)
  await expect(head).toHaveAttribute('data-away', 'off')
  await page.getByTestId('sheet-close').click()
  await expect(sync).toHaveAttribute('data-away', 'off')
  // D831: the momentum after the lift counts too – a short pan of the finger, then the axis goes on without it, a frame a step.
  await scroll.evaluate(async (el) => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))
    el.dispatchEvent(new Event('touchstart', { bubbles: true }))
    el.dispatchEvent(new Event('touchmove', { bubbles: true }))
    el.scrollTop += 10
    await frame()
    el.dispatchEvent(new Event('touchend', { bubbles: true }))
    for (let i = 0; i < 24; i++) {
      el.scrollTop += 20
      await frame()
    }
  })
  await expect(sync).toHaveAttribute('data-away', 'on')
})

test('prawdziwe dotknięcia (Chromium, CDP): pan palcem chowa, w dół – wraca; dwa palce, jeden podniesiony – drugi wciąż liczy się jako palec (D830)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'prawdziwe dotknięcia daje tylko CDP Chromium')
  await prepare(page)
  await connect(page)
  const scroll = page.getByTestId('day-scroll')
  // D898: the sync's state in the row of the bar – away with it.
  const sync = page.getByTestId('phone-header-away')
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Array<{ x: number; y: number; id: number }>) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const box = (await scroll.boundingBox())!
  const x = box.x + box.width / 2
  /** One finger from `from` to `to` (y), the browser's own pan (the event's `touches` – one finger). */
  const pan = async (from: number, to: number) => {
    await send('touchStart', [{ x, y: from, id: 0 }])
    for (let k = 1; k <= 10; k++) await send('touchMove', [{ x, y: from + ((to - from) * k) / 10, id: 0 }])
    await send('touchEnd', [])
  }
  await scroll.evaluate(async (el) => {
    el.scrollTop = 0
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))))
  })
  const low = box.y + box.height * 0.8
  const high = box.y + box.height * 0.2
  await pan(low, high)
  await expect(sync).toHaveAttribute('data-away', 'on')
  await expect
    .poll(async () => {
      await pan(high, high + 80)
      return sync.getAttribute('data-away')
    })
    .toBe('off')
  // Two fingers down; one lifted (a real `touchend`): the moves of the finger that stays still make the scroll a finger's (the axis moved
  // with them, a frame a step – whether the browser pans after a two-finger start or not).
  await send('touchStart', [
    { x, y: low, id: 0 },
    { x: x - 60, y: low, id: 1 }
  ])
  await send('touchMove', [{ x, y: low, id: 0 }])
  let y = low
  // (Again till the layout settled after the top came back.)
  await expect
    .poll(async () => {
      for (let i = 0; i < 8; i++) {
        y -= 4
        await send('touchMove', [{ x, y, id: 0 }])
        await scroll.evaluate(async (el) => {
          el.scrollTop += 10
          await new Promise((r) => requestAnimationFrame(() => r(null)))
        })
      }
      return sync.getAttribute('data-away')
    })
    .toBe('on')
  await send('touchEnd', [])
})

test('nagłówek dnia: jeden stały wiersz „‹ data › ⋯”, typ, pobudka i „+ Blok” przewijają się z treścią, bez „Dziś” (P-28, D848)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await prepare(page)
  await connect(page)
  // The day opens scrolled to now: the first row of the content (the type, the wake, „+ Blok”) is measured from the top of it.
  const scroll = page.getByTestId('day-scroll')
  await scroll.evaluate((el) => void (el.scrollTop = 0))
  const m = await page.evaluate(() => {
    const box = (id: string) => document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect()
    const head = box('day-head')
    const row = ['day-prev', 'day-title', 'day-next', 'day-menu'].map(box)
    const mid = (r: DOMRect) => (r.top + r.bottom) / 2
    const controls = box('day-controls')
    return { head: head.height, rowSpread: Math.max(...row.map(mid)) - Math.min(...row.map(mid)), controlsTop: controls.top, headBottom: head.bottom }
  })
  // One row of controls (the menu's 44 pt button and the padding), not the 129 pt of two rows.
  expect(m.head, JSON.stringify(m)).toBeLessThanOrEqual(56)
  expect(m.rowSpread, JSON.stringify(m)).toBeLessThanOrEqual(2)
  await expect(page.getByTestId('day-today')).toHaveCount(0)
  // The type, the wake and „+ Blok” are the first row of the content: inside the scrolled area, below the heading, and they scroll away with it.
  for (const id of ['day-type', 'day-wake', 'day-add']) await expect(scroll.getByTestId(id)).toBeVisible()
  expect(m.controlsTop).toBeGreaterThanOrEqual(m.headBottom - 1)
  await scroll.evaluate((el) => void (el.scrollTop = 200))
  const after = await page.evaluate(() => ({ add: document.querySelector('[data-testid="day-add"]')!.getBoundingClientRect().bottom, head: document.querySelector('[data-testid="day-head"]')!.getBoundingClientRect().bottom }))
  expect(after.add, 'the controls scrolled under the heading').toBeLessThanOrEqual(after.head + 1)
  await expect(page.getByTestId('day-prev')).toBeVisible()
  await expect(page.getByTestId('day-menu')).toBeVisible()
})

test('„Rozmiar tekstu” 130 % (D863): cały ekran większy, nic szersze od ekranu, dotknięcie bloku trafia; zostaje po ponownym starcie', async ({ page, browserName }) => {
  await prepare(page)
  await connect(page)
  const width = () => page.evaluate(() => window.innerWidth)
  const viewport = page.viewportSize()!.width
  expect(await width()).toBe(viewport)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: '130 %' }).click()
  // The layout is 1/1.3 of the screen, scaled to it: every text and control 1.3 times bigger.
  await expect.poll(width).toBe(Math.round(viewport / 1.3))
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('block-pcblock')).toBeVisible()
  await noSideScroll(page, 'Dziś 130 %')
  // A tap still hits what it is over (one zoom for every coordinate): the page finds the tile under its own middle.
  await page.getByTestId('block-shop').scrollIntoViewIfNeeded()
  expect(
    await page.getByTestId('block-shop').evaluate((el) => {
      const r = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    })
  ).toBe(true)
  // Playwright's WebKit on Windows sends a touch without the page's scale (its own check finds another element there) – the finger
  // itself only in Chromium; on the iPhone the system gives the page its coordinates.
  if (browserName === 'chromium') {
    await page.getByTestId('block-shop').tap()
    await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
    await page.getByTestId('phone-sheet-close').click()
  }
  // Kept on the phone: the next start has it before the first screen.
  await page.reload()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  expect(await width()).toBe(Math.round(viewport / 1.3))
})

const tiles = (page: Page) => page.locator('[data-tile-id]').count()

test('„+ Blok” w „Dziś”: podpowiedź bez „Esc”, „Dodaj” i „Odrzuć” (P-24, D845)', async ({ page }) => {
  await prepare(page)
  await connect(page)
  await page.getByTestId('day-add').click()
  await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
  const hint = page.getByTestId('block-draft-hint')
  await expect(hint).toBeVisible()
  expect(await hint.textContent()).not.toContain('Esc')
  await still(page)
  for (const id of ['block-draft-add', 'block-draft-discard']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(44)
})

test('„+ Blok”: „×” i tło odrzucają nietknięty szkic, „Odrzuć” odrzuca także zmieniony; nic nie jest zapisane', async ({ page }) => {
  await prepare(page)
  await connect(page)
  const before = await tiles(page)
  const sheet = page.getByTestId('phone-block-sheet')
  // Untouched: „×” – gone, no block (the name field was focused and blurred – no touch).
  await page.getByTestId('day-add').click()
  await expect(sheet).toBeVisible()
  await page.getByTestId('phone-sheet-close').click()
  await expect(sheet).toHaveCount(0)
  expect(await tiles(page)).toBe(before)
  // Untouched: the backdrop.
  await page.getByTestId('day-add').click()
  await expect(sheet).toBeVisible()
  await page.getByTestId('phone-sheet-backdrop').click({ position: { x: 10, y: 10 } })
  await expect(sheet).toHaveCount(0)
  expect(await tiles(page)).toBe(before)
  // Changed, then „Odrzuć”: nothing saved (the first changed field does not save it on the phone).
  await page.getByTestId('day-add').click()
  await page.getByTestId('block-name').fill('Odrzucony blok')
  await page.getByTestId('block-name').blur()
  await expect(page.getByTestId('block-draft-add')).toBeVisible()
  expect(await tiles(page), 'a draft tile is not a block of the plan').toBeLessThanOrEqual(before + 1)
  await page.getByTestId('block-draft-discard').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText('Odrzucony blok')).toHaveCount(0)
  expect(await tiles(page)).toBe(before)
  expect(logs()).not.toContain('Odrzucony blok')
})

test('„+ Blok”: zmieniony szkic zapisuje „×”, „Dodaj” zapisuje także nietknięty i zamyka arkusz', async ({ page }) => {
  await prepare(page)
  await connect(page)
  const before = await tiles(page)
  const sheet = page.getByTestId('phone-block-sheet')
  await page.getByTestId('day-add').click()
  await page.getByTestId('block-name').fill('Zmieniony blok')
  await page.getByTestId('phone-sheet-close').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText('Zmieniony blok').first()).toBeVisible()
  expect(await tiles(page)).toBe(before + 1)
  // „Dodaj” with nothing changed saves the block as it stands.
  await page.getByTestId('day-add').click()
  await expect(sheet).toBeVisible()
  await page.getByTestId('block-draft-add').click()
  await expect(sheet).toHaveCount(0)
  await expect.poll(() => tiles(page)).toBe(before + 2)
})

/** The blocks added on the phone (besides the seeded ones) as they stand in the day's file: id, start, length. */
const addedBlocks = (): [string, number | undefined, number][] => {
  const day = JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(today)}`) ?? '{}') as { blocks?: { id: string; startMin?: number; durationMin: number }[] }
  return (day.blocks ?? []).filter((b) => !['pcblock', 'shop', 'night'].includes(b.id)).map((b) => [b.id, b.startMin, b.durationMin])
}

test('„+ Blok” w nocy bez wolnego miejsca do 04:00 (D1086): szkic 03:00–04:00 na osi, „Dodaj” zapisuje go z tą godziną i oś rysuje go tam', async ({ page }) => {
  // 01:30 of the night: „Raport z komputera” 02:00–03:00 and „Nocny” 03:00–04:00 – no free hour is left before 04:00. Before D1086 the draft
  // stood past 04:00 („03:58 +1”) – saved, not on the axis. It does not start before „now” (D1087), so 03:00, ending at 04:00.
  const night = { id: 'night', categoryId: 'inne', name: 'Nocny', startMin: 27 * 60, durationMin: 60, fixed: false, origin: 'user' }
  await prepare(page, 25 * 60 + 30, { today: [...BLOCKS.today, night] })
  await connect(page)
  await page.getByTestId('day-add').click()
  await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
  const draft = page.getByTestId('draft-tile')
  await expect(draft).toHaveAttribute('data-start', String(27 * 60))
  await expect(draft).toHaveAttribute('data-end', String(28 * 60))
  await page.getByTestId('block-draft-add').click()
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
  await expect.poll(() => addedBlocks().map(([, start, length]) => [start, length]), { timeout: 15_000 }).toEqual([[27 * 60, 60]])
  // The saved tile stands at 03:00–04:00 of the axis (its minute scale: `data-lo` + px / `data-ppm`).
  const id = addedBlocks()[0]?.[0]
  const axis = page.locator('[data-lo][data-ppm]').first()
  const lo = Number(await axis.getAttribute('data-lo'))
  const ppm = Number(await axis.getAttribute('data-ppm'))
  const tile = page.locator(`[data-tile-id="${id}"]`)
  await expect(tile).toBeVisible()
  const { top, height } = await tile.evaluate((el) => ({ top: parseFloat((el as HTMLElement).style.top), height: parseFloat((el as HTMLElement).style.height) }))
  expect(Math.round(lo + top / ppm)).toBe(27 * 60)
  // The tile is drawn a pixel or two shorter than its span (the gap between tiles).
  expect(Math.abs(height / ppm - 60)).toBeLessThan(3)
})

test('„+ Blok” o 03:20 bez wolnego miejsca do 04:00 (D1087): szkic od następnego kwadransa (03:30), nie wstecz', async ({ page }) => {
  // „Raport z komputera” (02:00, not begun) stands at „now” to 04:20. The draft does not start before now (03:00 would start a block in the past):
  // it starts at the next quarter and runs past 04:00. The clock runs on from 03:20 – the next quarter stays 03:30 for 10 minutes of the test.
  await prepare(page, 27 * 60 + 20)
  await connect(page)
  await page.getByTestId('day-add').click()
  await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
  await expect(page.getByTestId('draft-tile')).toHaveAttribute('data-start', String(27 * 60 + 30))
})

for (const size of [
  { name: 'iPhone SE', width: 375, height: 667 },
  { name: 'iPhone 13', width: 390, height: 844 }
]) {
  test(`${size.name}: nic nie jest szersze od ekranu (Dziś, Tydzień, Sprawy, Więcej, arkusze), nagłówek dnia w jednym wierszu`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height })
    await prepare(page)
    await connect(page)
    const tag = size.width === 375 ? 'se-' : ''
    await noSideScroll(page, 'Dziś')
    // D848: the heading is one fixed row (the date with the arrows and „⋯”); the type, the wake and „+ Blok” are the first row of the content below it.
    await page.getByTestId('day-scroll').evaluate((el) => void (el.scrollTop = 0))
    const rows = await page.evaluate(() => {
      const ids = ['day-prev', 'day-title', 'day-next', 'day-menu', 'day-type', 'day-wake', 'day-add']
      const rect = (id: string) => {
        const r = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect()
        return { id, mid: Math.round((r.top + r.bottom) / 2), left: Math.round(r.left), right: Math.round(r.right) }
      }
      return { ids: ids.map(rect), width: window.innerWidth }
    })
    const first = rows.ids.slice(0, 4).map((r) => r.mid)
    const second = rows.ids.slice(4).map((r) => r.mid)
    expect(Math.max(...first) - Math.min(...first), JSON.stringify(rows.ids)).toBeLessThanOrEqual(4)
    expect(Math.max(...second) - Math.min(...second), JSON.stringify(rows.ids)).toBeLessThanOrEqual(4)
    expect(Math.min(...second) - Math.max(...first), JSON.stringify(rows.ids)).toBeGreaterThan(10)
    for (const r of rows.ids) {
      expect(r.left, r.id).toBeGreaterThanOrEqual(0)
      expect(r.right, r.id).toBeLessThanOrEqual(rows.width)
    }
    await shot(page, `${tag}today`)
    await page.getByTestId('day-fold').scrollIntoViewIfNeeded()
    await page.getByTestId('day-fold').click()
    await noSideScroll(page, 'Dziś, „Dzień” open')
    await page.getByTestId('day-fold').evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await shot(page, `${tag}fold-open`)
    const tile = page.getByTestId('block-pcblock')
    await tile.scrollIntoViewIfNeeded()
    const box = (await tile.boundingBox())!
    await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
    await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
    await noSideScroll(page, 'the sheet')
    const sheetBox = (await page.locator('[data-phone-sheet]').boundingBox())!
    expect(sheetBox.x).toBeGreaterThanOrEqual(0)
    expect(sheetBox.width).toBeLessThanOrEqual(size.width)
    await shot(page, `${tag}block-sheet`)
    await page.getByTestId('phone-sheet-close').click()
    await page.getByTestId('phone-nav-week').click()
    await expect(page.getByTestId('page-week')).toBeVisible()
    await noSideScroll(page, 'Tydzień')
    await page.getByTestId('phone-nav-requests').click()
    await expect(page.getByTestId('requests')).toBeVisible()
    await noSideScroll(page, 'Sprawy')
    await shot(page, `${tag}requests`)
    await page.getByTestId('phone-nav-more').click()
    await noSideScroll(page, 'Więcej')
    await page.getByTestId('phone-nav-quick').click()
    await noSideScroll(page, 'the quick entry')
    await shot(page, `${tag}quick`)
  })
}
