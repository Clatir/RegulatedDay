// 1.54.0, paczka A przeglądu intuicyjności (ZP-1, ZP-2, UX-TEL-8): dolne menu telefonu – sześć równych pozycji (D951), arkusze nad klawiaturą,
// gdy ta się wysuwa (D954, D962), belka pod „Szukaj”. Klawiatury iOS w przeglądarce nie ma: `visualViewport` jest atrapą (zmiana wysokości
// = klawiatura; ścieżka zapasowa haka `useKeyboardInset` – część webowa na starej powłoce bez wtyczki, D833), a zdarzenia wtyczki sprawdza
// `tests/mobile/keyboard-inset.test.ts`. Po `npm run build:mobile:e2e`.
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addDays } from '../../src/shared/time/zone'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const KB = 336
const IDS = ['phone-nav-today', 'phone-nav-week', 'phone-nav-quick', 'phone-nav-requests', 'phone-nav-search', 'phone-nav-more']

let srv: PhoneServer
let today = ''

const BLOCKS = {
  today: [
    { id: 'pcblock', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'shop', categoryId: 'inne', name: 'Zakupy', startMin: 20 * 60, durationMin: 45, fixed: false, origin: 'user' }
  ]
}

async function open(page: Page): Promise<void> {
  srv = await startPhoneServer()
  ;({ today } = seedDrive(srv.drive, FOLDER, BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' }))
  await page.addInitScript((cfg) => void (window.__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  // The keyboard of the test: a `visualViewport` that is shorter by what the keyboard covers (the real one of an iPhone does the same).
  await page.addInitScript(() => {
    const vv = new EventTarget() as EventTarget & Record<string, unknown>
    let kb = 0
    Object.defineProperties(vv, {
      height: { get: () => window.innerHeight - kb },
      width: { get: () => window.innerWidth },
      offsetTop: { value: 0 },
      offsetLeft: { value: 0 },
      pageTop: { value: 0 },
      pageLeft: { value: 0 },
      scale: { value: 1 }
    })
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    ;(window as unknown as { __setKb: (px: number) => void }).__setKb = (px) => {
      kb = px
      vv.dispatchEvent(new Event('resize'))
    }
  })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  await expect(page.getByTestId('block-pcblock')).toBeVisible()
}

test.afterEach(async () => {
  await srv?.close()
})

const setKeyboard = (page: Page, px: number) => page.evaluate((h) => (window as unknown as { __setKb: (px: number) => void }).__setKb(h), px)
const vh = (page: Page) => page.viewportSize()!.height
const box = async (loc: Locator) => (await loc.boundingBox())!
const bottomOf = async (loc: Locator) => {
  const b = await box(loc)
  return Math.round(b.y + b.height)
}

test('dolne menu (D951): sześć równych pozycji, każda wyśrodkowana w swoim polu; „+” to zwykła pozycja – znak wielkości ikon i podpis „Dodaj”, bez koła', async ({ page }) => {
  await open(page)
  for (const size of [{ width: 375, height: 667 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size)
    const nav = await box(page.getByTestId('phone-nav'))
    const step = nav.width / 6
    for (const [i, id] of IDS.entries()) {
      const b = await box(page.getByTestId(id))
      expect(Math.abs(b.width - step), `${id} width at ${size.width}`).toBeLessThanOrEqual(1)
      expect(Math.abs(b.x + b.width / 2 - (nav.x + step * (i + 0.5))), `${id} centre at ${size.width}`).toBeLessThanOrEqual(1)
    }
  }
  const quick = page.getByTestId('phone-nav-quick')
  await expect(quick).toHaveText('Dodaj')
  await expect(quick).toHaveAccessibleName('Dodaj – „Do Skrzynki”')
  // As the others: an icon of the same size, a caption of the same size – no circle with a frame.
  const look = await page.evaluate(() => {
    const of = (id: string) => {
      const b = document.querySelector(`[data-testid="${id}"]`)!
      const icon = b.querySelector('svg')
      const words = b.querySelector('span')
      return { icon: icon ? [Math.round(icon.getBoundingClientRect().width), Math.round(icon.getBoundingClientRect().height)] : null, font: words ? getComputedStyle(words).fontSize : null, color: getComputedStyle(b).color, round: [...b.querySelectorAll('*')].some((e) => parseFloat(getComputedStyle(e).borderTopLeftRadius) >= 20 || getComputedStyle(e).borderTopWidth !== '0px') }
    }
    return { quick: of('phone-nav-quick'), week: of('phone-nav-week'), today: of('phone-nav-today') }
  })
  expect(look.quick.icon).toEqual(look.week.icon)
  expect(look.quick.font).toBe(look.week.font)
  expect(look.quick.round).toBe(false)
  // 6a (D1030): „Dodaj” is muted like the other places that are not shown – only the place shown (Dziś) is in the accent.
  expect(look.quick.color).toBe(look.week.color)
  expect(look.quick.color).not.toBe(look.today.color)
  // It still opens the quick entry.
  await quick.click()
  await expect(page.getByTestId('phone-quick-sheet')).toBeVisible()
})

test('szybki wpis (D954, D962): klawiatura podnosi arkusz nad siebie, pole nad nią; oś i menu stoją w miejscu', async ({ page }) => {
  await open(page)
  const tile = page.getByTestId('block-shop')
  const before = { tile: await box(tile), nav: await box(page.getByTestId('phone-nav-panel')) }
  await page.getByTestId('phone-nav-quick').click()
  const sheet = page.getByTestId('phone-quick-sheet')
  const title = page.getByTestId('quick-title')
  await expect(title).toBeVisible()
  await expect.poll(() => bottomOf(sheet.locator('.relative'))).toBe(vh(page))
  await title.focus()
  await setKeyboard(page, KB)
  const top = vh(page) - KB
  // The field and the saves (with a title, D1125) are above the keyboard's top edge, the sheet rests on it.
  await title.fill('Kupić baterie')
  await expect.poll(async () => bottomOf(sheet.locator('.relative'))).toBeLessThanOrEqual(top)
  expect(await bottomOf(title)).toBeLessThanOrEqual(top)
  expect(await bottomOf(page.getByTestId('quick-save'))).toBeLessThanOrEqual(top)
  expect(await bottomOf(page.getByTestId('quick-axis'))).toBeLessThanOrEqual(top)
  expect((await box(title)).y).toBeGreaterThan(0)
  // The rest of the screen: not a pixel moved.
  expect(await box(tile)).toEqual(before.tile)
  expect(await box(page.getByTestId('phone-nav-panel'))).toEqual(before.nav)
  // The keyboard away: the sheet back at the bottom of the screen.
  await setKeyboard(page, 0)
  await expect.poll(() => bottomOf(sheet.locator('.relative'))).toBe(vh(page))
})

test('arkusz bloku (D954, D962): z klawiaturą cały nad nią, pole notatki przewinięte w widok wewnątrz arkusza, oś w miejscu', async ({ page }) => {
  await open(page)
  const tile = page.getByTestId('block-pcblock')
  const t = await box(tile)
  await tile.click({ position: { x: 10, y: Math.round(t.height / 2) } })
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  const inner = sheet.locator('[data-phone-sheet]')
  await expect.poll(() => bottomOf(inner)).toBe(vh(page))
  // The axis as the open sheet leaves it – the keyboard must not move it any further.
  const before = await box(page.getByTestId('block-shop'))
  const note = page.getByTestId('block-note')
  await note.scrollIntoViewIfNeeded()
  await note.click()
  await setKeyboard(page, KB)
  const top = vh(page) - KB
  await expect.poll(() => bottomOf(inner)).toBeLessThanOrEqual(top)
  // The note with the cursor is seen in the sheet's visible part – scrolled there by itself.
  await expect.poll(async () => bottomOf(note)).toBeLessThanOrEqual(top)
  expect((await box(note)).y).toBeGreaterThan((await box(inner)).y)
  expect(await box(page.getByTestId('block-shop'))).toEqual(before)
  await setKeyboard(page, 0)
  await expect.poll(() => bottomOf(inner)).toBe(vh(page))
})

test('okienko nowego bloku w „Tygodniu” (D954): nad klawiaturą, nazwa nad jej krawędzią', async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.keyboard.press('Control+3')
  await page.getByTestId('week-mode-3days').click()
  const day = addDays(today, 1)
  await expect(page.locator('[data-week-col]').nth(2)).toHaveAttribute('data-week-col', day)
  const spot = await page.evaluate((date) => {
    const col = document.querySelector<HTMLElement>(`[data-week-col="${date}"]`)!
    let scroll: HTMLElement | null = col.parentElement
    while (scroll && !['auto', 'scroll'].includes(getComputedStyle(scroll).overflowY)) scroll = scroll.parentElement
    const r = col.getBoundingClientRect()
    const x = Math.round(r.x + r.width / 2)
    const free = (y: number): boolean => {
      const el = document.elementFromPoint(x, y)
      return el !== null && col.contains(el) && !el.closest('[data-tile-id], [data-testid^="week-energy"]')
    }
    for (let top = 0; scroll && top <= scroll.scrollHeight; top += 100) {
      scroll.scrollTop = top
      for (let y = 16; y < window.innerHeight - 16; y += 4) if ([-16, -8, 0, 8, 16].every((d) => free(y + d))) return { x, y }
    }
    return null
  }, day)
  expect(spot, 'a free hour of tomorrow').not.toBeNull()
  await page.mouse.click(spot!.x, spot!.y)
  const sheet = page.getByTestId('week-new')
  await expect(sheet).toBeVisible()
  await expect.poll(() => bottomOf(sheet)).toBe(vh(page))
  await page.getByTestId('week-new-name').focus()
  await setKeyboard(page, KB)
  const top = vh(page) - KB
  await expect.poll(() => bottomOf(sheet)).toBeLessThanOrEqual(top)
  expect(await bottomOf(page.getByTestId('week-new-name'))).toBeLessThanOrEqual(top)
  expect((await box(sheet)).y).toBeGreaterThanOrEqual(0)
  // The rest of the window is the sheet's own scroll: „Dodaj” is reached by it, above the keyboard.
  await page.getByTestId('week-new-add').scrollIntoViewIfNeeded()
  expect(await bottomOf(page.getByTestId('week-new-add'))).toBeLessThanOrEqual(top)
  await setKeyboard(page, 0)
  await expect.poll(() => bottomOf(sheet)).toBe(vh(page))
})

test('inny ekran z polem (D954): bez arkusza ekran kończy się nad klawiaturą, z arkuszem – oś stoi', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-requests').click()
  await page.getByTestId('case-new').click()
  const field = page.getByTestId('case-add-title')
  await field.focus()
  await setKeyboard(page, KB)
  const top = vh(page) - KB
  // Without a sheet the screen ends above the keyboard (the menu on its edge): a field low in a long form can be scrolled to.
  await expect.poll(async () => bottomOf(page.getByTestId('phone-nav-panel'))).toBeLessThanOrEqual(top)
  expect(await bottomOf(field)).toBeLessThanOrEqual(top)
  await setKeyboard(page, 0)
  await expect.poll(async () => bottomOf(page.getByTestId('phone-nav-panel'))).toBe(vh(page))
})

test('„Szukaj” (UX-TEL-8): belka zostaje, „Szukaj” aktywne; lista nad nią; dotknięcie innej pozycji zamyka szukanie i tam przechodzi', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-search').click()
  const search = page.getByTestId('search')
  await expect(search).toBeVisible()
  const nav = page.getByTestId('phone-nav-panel')
  await expect(nav).toBeVisible()
  await expect(page.getByTestId('phone-nav-search')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('phone-nav-today')).not.toHaveAttribute('aria-current', 'page')
  // The palette ends where the menu begins; its list does not go under it, and the menu's places take the finger.
  const navTop = (await box(nav)).y
  expect(Math.abs((await bottomOf(search)) - navTop)).toBeLessThanOrEqual(1)
  expect(await bottomOf(page.getByTestId('search-results'))).toBeLessThanOrEqual(Math.round(navTop))
  const under = await page.evaluate(() => {
    const b = document.querySelector('[data-testid="phone-nav-requests"]')!.getBoundingClientRect()
    return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('[data-testid="phone-nav-requests"]') != null
  })
  expect(under).toBe(true)
  // „Zamknij” in the corner stays.
  await expect(page.getByTestId('search-close')).toBeVisible()
  await page.getByTestId('phone-nav-requests').click()
  await expect(page.getByTestId('search')).toHaveCount(0)
  await expect(page.getByTestId('requests')).toBeVisible()
  await expect(page.getByTestId('phone-nav-requests')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('phone-nav-search')).not.toHaveAttribute('aria-current', 'page')
  // „Więcej” and „+” the same way.
  await page.getByTestId('phone-nav-search').click()
  await expect(page.getByTestId('search')).toBeVisible()
  await page.getByTestId('phone-nav-more').click()
  await expect(page.getByTestId('search')).toHaveCount(0)
  await expect(page.getByTestId('phone-more')).toBeVisible()
  await page.getByTestId('phone-nav-search').click()
  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('search')).toHaveCount(0)
  await expect(page.getByTestId('phone-quick-sheet')).toBeVisible()
})

test('„Szukaj” z klawiaturą: pole na górze widać, lista kończy się nad klawiaturą', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-search').click()
  const input = page.getByTestId('search-input')
  await expect(input).toBeFocused()
  await setKeyboard(page, KB)
  const top = vh(page) - KB
  await expect.poll(async () => bottomOf(page.getByTestId('search-results'))).toBeLessThanOrEqual(top)
  expect((await box(input)).y).toBeGreaterThanOrEqual(0)
  expect(await bottomOf(input)).toBeLessThanOrEqual(top)
  await setKeyboard(page, 0)
  const navTop = (await box(page.getByTestId('phone-nav-panel'))).y
  await expect.poll(async () => bottomOf(page.getByTestId('search'))).toBe(Math.round(navTop))
})

test('ekran bez arkusza z klawiaturą: menu leży na jej krawędzi – dopełnienie bezpiecznego obszaru pod menu nie robi pustego pasa (review r1 p. 2)', async ({ page }) => {
  await open(page)
  // A safe area of an iPhone (34 pt under the menu): the test has none, so the menu's padding is put in by a rule heavier than the class's, lighter than the keyboard's.
  await page.addStyleTag({ content: "html [data-testid='phone-nav-panel'] { padding-bottom: 34px }" })
  const pad = () => page.getByTestId('phone-nav-panel').evaluate((el) => getComputedStyle(el).paddingBottom)
  expect(await pad()).toBe('34px')
  await page.getByTestId('phone-nav-requests').click()
  await page.getByTestId('case-new').click()
  await page.getByTestId('case-add-title').focus()
  await setKeyboard(page, KB)
  const top = vh(page) - KB
  await expect.poll(pad).toBe('0px')
  // The row of the places ends on the keyboard's edge.
  await expect.poll(async () => bottomOf(page.getByTestId('phone-nav'))).toBe(top)
  await setKeyboard(page, 0)
  await expect.poll(pad).toBe('34px')
})

test('„Szukaj” → pozycja ekranu, który już jest pokazany, tylko zamyka szukanie: dzień otwarty z „Tygodnia” zostaje z „← Tydzień” (review r1 p. 3, T4369)', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-week').click()
  await page.locator('button[data-testid^="week-day-20"]').first().click()
  await expect(page.getByTestId('day-back')).toBeVisible()
  const title = await page.getByTestId('day-title-text').innerText()
  await page.getByTestId('phone-nav-search').click()
  await expect(page.getByTestId('search')).toBeVisible()
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('search')).toHaveCount(0)
  await expect(page.getByTestId('day-back')).toBeVisible()
  await expect(page.getByTestId('day-title-text')).toHaveText(title)
  await expect(page.getByTestId('phone-nav-today')).toHaveAttribute('aria-current', 'page')
})

test('„Szukaj” na „Dziś”: uchwyt belki nie ma czym jej schować – po zamknięciu szukania belka jest (review r1 p. 4)', async ({ page }) => {
  await open(page)
  await expect(page.getByTestId('phone-nav-hide')).toBeVisible()
  await page.getByTestId('phone-nav-search').click()
  await expect(page.getByTestId('search')).toBeVisible()
  await expect(page.getByTestId('phone-nav-hide')).toHaveCount(0)
  await page.getByTestId('search-close').click()
  await expect(page.getByTestId('search')).toHaveCount(0)
  await expect(page.getByTestId('phone-nav-panel')).toBeVisible()
  await expect(page.getByTestId('phone-nav-hide')).toBeVisible()
})

test('„Dodaj” podczas szukania: fokus jest w polu szybkiego wpisu, nie wraca do starego pola pod arkuszem (review r2 p. 1)', async ({ page }) => {
  await open(page)
  const wake = page.getByTestId('day-wake')
  await wake.focus()
  await expect(wake).toBeFocused()
  await page.getByTestId('phone-nav-search').click()
  await expect(page.getByTestId('search')).toBeVisible()
  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('search')).toHaveCount(0)
  const title = page.getByTestId('quick-title')
  await expect(title).toBeVisible()
  await expect(title).toBeFocused()
  // And it stays there (the palette's cleanup came before the sheet, not after it).
  await page.waitForTimeout(300)
  await expect(title).toBeFocused()
})

test('szukanie otwarte z „Więcej” (Ctrl+K): dotknięcie „Dziś” przynosi okno – „Więcej” nie zostaje (review r2 p. 2)', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-more').click()
  await expect(page.getByTestId('phone-more')).toBeVisible()
  await page.keyboard.press('Control+k')
  // The palette is in the window, which stays hidden under „Więcej” – the search is open, not seen.
  await expect(page.getByTestId('search')).toBeAttached()
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('search')).toHaveCount(0)
  await expect(page.getByTestId('phone-more')).toHaveCount(0)
  await expect(page.getByTestId('phone-nav-today')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('block-pcblock')).toBeVisible()
})
