// D1127: telefon – dotknięcie zwiniętej linii „Teraz” otwiera od dołu arkusz: nazwa bloku i czas do końca, duże „Skończyłem”, „Dalej”, „Pauza”, „Zaparkuj”, „Przedłuż” +15 · +30 · +60,
// osoby „Prośba teraz:” i sygnały od razu, niżej reszta pełnego paska. Linia z przyciskiem i wiersz pod nią (D1126) stoją u góry bez zmian. Po wyborze arkusz znika, a wynik z „Cofnij”
// stoi w wierszu. Liczba dotknięć: pauza, przedłużenie, sygnał, prośba znanej osoby – po dwa. Przy 390 i 320 px, tekście 130 % i w „Zwykłej” nic nie jest ucięte, każdy przycisk ma pole
// dotyku 44 px, a wszystko da się przewinąć ponad dolny bezpieczny obszar i klawiaturę.
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { paths } from '../../src/shared/data/paths'
import { placeLogical } from '../../src/shared/time/day'
import { closePhones, foldMorning, go, openPhone } from './przegladPhone'
import { press } from './touch'

test.afterEach(closePhones)

const FOLDER = 'Dokumenty/Regulated Day'
const SHOTS = 'test-results/mobile-arkusz-teraz'
const sheet = (page: Page) => page.getByTestId('phone-now')
const row = (page: Page) => page.getByTestId('bar-phone-row')

interface Opts {
  width: number
  density?: 'dense' | 'normal'
  text?: string
  scheme?: 'light' | 'dark'
}

/** „Analiza” 13:00–14:00 begun on a computer, after it „Obiad” and work until 16:00 (+30 stays within the plan – no cost to confirm); now 13:18 – 42 min to the end. */
async function analysis(page: Page, o: Opts = { width: 390 }) {
  if (o.text) await page.addInitScript((v) => localStorage.setItem('rd.phone.textSize', v), o.text)
  if (o.scheme) await page.emulateMedia({ colorScheme: o.scheme })
  // The keyboard of the test (as `dodaj-arkusz.spec.ts`): the visual viewport shorter by the given height.
  await page.addInitScript(() => {
    let kb = 0
    const vv = window.visualViewport!
    Object.defineProperty(vv, 'height', { configurable: true, get: () => window.innerHeight - kb })
    ;(window as unknown as { __setKb(px: number): void }).__setKb = (px: number) => {
      kb = px
      vv.dispatchEvent(new Event('resize'))
    }
  })
  const { srv, today } = await openPhone(page, { hour: 13.3, seed: 'empty', viewport: { width: o.width, height: o.width === 320 ? 640 : 844 }, ...(o.density ? { density: o.density } : {}) })
  const read = (rel: string) => JSON.parse(srv.drive.read(`${FOLDER}/${rel}`)!) as Record<string, unknown>
  const put = (rel: string, value: unknown) => srv.drive.put(`${FOLDER}/${rel}`, JSON.stringify(value, null, 2))
  const block = (id: string, categoryId: string, name: string, startMin: number, durationMin: number) => ({ id, categoryId, name, startMin, durationMin, fixed: false, origin: 'user' })
  put('rd.json', { ...read('rd.json'), people: [{ id: 'os1', name: 'Osoba A', archived: false }, { id: 'os2', name: 'Osoba B', archived: false }] })
  put(paths.day(today), { ...read(paths.day(today)), blocks: [block('an', 'analiza', 'Analiza', 13 * 60, 60), block('ob', 'posilek', 'Obiad', 14 * 60, 30), block('ra', 'analiza', 'Raport', 15 * 60, 60)] })
  const at = placeLogical(today, 13 * 60)
  const planned = { name: 'Analiza', task: null, routine: null, requests: [], categoryId: 'analiza', variantId: null, durationMin: 60, fixed: false, costs: null, routineCosts: null, bgCostPct: null }
  srv.drive.put(`${FOLDER}/${paths.log(today, 'seed')}`, `${JSON.stringify({ id: 'seed-0', c: 'seed', n: 0, l: at, t: at, day: today, dom: 'timer', v: 31, k: 'block.start', block: 'an', at, bg: false, how: 'click', confirmUntil: null, planned })}\n`)
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0')
  await go(page, 'today')
  await foldMorning(page)
  await expect(page.getByTestId('bar-phone-main')).toHaveText('Skończyłem')
  // At 320 px with the text of 130 % the bottom menu is wider than the screen: the test's click on „Więcej” leaves the page moved, in WebKit upwards too (as `rest-late-phone.spec.ts`).
  await page.evaluate(() => window.scrollTo(0, 0))
  /** What this phone wrote (kinds), read from the drive. */
  const kinds = () =>
    srv.drive
      .files(FOLDER)
      .filter((f) => f.startsWith(`log/${today.slice(0, 4)}/${today}/`) && f.endsWith('.jsonl') && !f.endsWith('/seed.jsonl'))
      .flatMap((f) => srv.drive.read(`${FOLDER}/${f}`)!.split('\n').filter((l) => l.trim()).map((l) => (JSON.parse(l) as { k: string }).k))
  return { srv, today, kinds }
}

/** How much of the phone's header (the line and the row under it) the sheet covers, in px. */
const covered = (page: Page) =>
  page.evaluate(() => document.querySelector('[data-testid="phone-header"]')!.getBoundingClientRect().bottom - document.querySelector('[data-testid="phone-now"] [role="dialog"]')!.getBoundingClientRect().top)

/** Every button and field of the sheet, scrolled to: within the screen, its words whole, 44 px high to a finger, no other button in that area. */
async function whole(page: Page): Promise<void> {
  // The buttons just changed take no tap for a moment.
  await expect(sheet(page).getByTestId('phone-now-body')).not.toHaveAttribute('data-held', 'on')
  const found = await sheet(page).evaluate(async (el) => {
    const width = document.documentElement.clientWidth
    const box = el.querySelector<HTMLElement>('[data-testid="phone-now-body"]')!
    const bad: string[] = []
    const words = [...el.querySelectorAll<HTMLElement>('span, p, button, h2')]
    for (const x of words) {
      const r = x.getBoundingClientRect()
      if (r.width && (r.left < -0.5 || r.right > width + 0.5)) bad.push(`poza ekranem: ${x.textContent}`)
      if (getComputedStyle(x).display !== 'inline' && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflowX !== 'visible') bad.push(`ucięte: ${x.textContent}`)
    }
    for (const b of box.querySelectorAll<HTMLElement>('button')) {
      b.scrollIntoView({ block: 'center' })
      const c = b.getBoundingClientRect()
      const [x, y] = [c.x + c.width / 2, c.y + c.height / 2]
      const missed = [[0, 0], [0, -21], [0, 21], [-21, 0], [21, 0]].filter(([dx, dy]) => document.elementFromPoint(x + dx!, y + dy!)?.closest('button') !== b)
      if (missed.length) bad.push(`pole dotyku: ${b.textContent} ${missed.join(' ')} ${Math.round(c.width)}×${Math.round(c.height)}`)
      const range = document.createRange()
      range.selectNodeContents(b)
      const w = range.getBoundingClientRect()
      if (w.left < c.left - 0.5 || w.right > c.right + 0.5) bad.push(`słowa poza przyciskiem: ${b.textContent}`)
      // A word is never broken in two („Skończyłe/m”): each stands in one line.
      const texts = document.createTreeWalker(b, NodeFilter.SHOW_TEXT)
      for (let t = texts.nextNode(); t; t = texts.nextNode())
        for (const m of (t.nodeValue ?? '').matchAll(/\S+/g)) {
          range.setStart(t, m.index)
          range.setEnd(t, m.index + m[0].length)
          if (new Set([...range.getClientRects()].map((q) => Math.round(q.top))).size > 1) bad.push(`słowo przełamane: ${m[0]}`)
        }
    }
    const scroll = box.parentElement!
    scroll.scrollTop = 0
    return { bad, wide: scroll.scrollWidth - scroll.clientWidth }
  })
  expect(found).toEqual({ bad: [], wide: 0 })
}
const open = async (page: Page) => {
  await press(page.getByTestId('bar-phone-open'))
  await expect(sheet(page)).toBeVisible()
  // The slide-in done.
  await sheet(page).getByRole('dialog').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
}

for (const o of [{ width: 390 }, { width: 390, scheme: 'dark' as const }, { width: 390, density: 'normal' as const }, { width: 390, text: '1.3' }, { width: 320 }, { width: 320, scheme: 'dark' as const, text: '1.3' }] as Opts[]) {
  const name = `${o.width} px${o.text ? ', tekst 130 %' : ''}${o.density ? ', „Zwykła”' : ''}${o.scheme === 'dark' ? ', ciemny' : ''}`
  test(`${name}: arkusz według makiety, nic nie ucięte, pola dotyku 44 px, wszystko da się przewinąć; linia u góry bez zmian`, async ({ page }) => {
    await analysis(page, o)
    const shot = (n: string) => page.screenshot({ path: `${SHOTS}/${o.width}${o.text ? '-130' : ''}${o.density ? '-zwykla' : ''}${o.scheme === 'dark' ? '-ciemny' : ''}-${n}.png` })
    // The line's place in the app's own frame: a test's click may move the whole page by a pixel (WebKit, a page wider than the screen), which is not the line's doing.
    const place = () =>
      page.getByTestId('bar-phone-line').evaluate((el) => {
        const [r, of] = [el.getBoundingClientRect(), el.closest('[data-testid="phone-shell"]')!.getBoundingClientRect()]
        return [r.x - of.x, r.y - of.y, r.width, r.height].map((n) => Math.round(n * 10) / 10)
      })
    const before = await place()
    await open(page)
    expect(await place()).toEqual(before)
    // The line whole over the sheet, however long the sheet is.
    expect(await covered(page)).toBeLessThanOrEqual(0.5)
    await expect(page.getByTestId('bar-phone-open')).toHaveAttribute('aria-expanded', 'true')
    await expect(sheet(page).getByTestId('phone-now-head')).toContainText(/^Analiza4[12]:\d\d do końca/)
    await expect(sheet(page).getByTestId('bar-buttons').getByRole('button')).toHaveText(['Skończyłem', 'Dalej: Obiad', 'Pauza', 'Zaparkuj'])
    await expect(sheet(page).getByTestId('phone-now-extend').getByRole('button')).toHaveText(['+15', '+30', '+60'])
    await expect(sheet(page).getByTestId('bar-request-now-os1')).toHaveText('Osoba A')
    // Two columns, equal; the first four stand on the first screen of the sheet.
    const boxes = await sheet(page).getByTestId('bar-buttons').getByRole('button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [Math.round(r.x), Math.round(r.width)]))
    expect(new Set(boxes.map(([x]) => x)).size).toBe(2)
    expect(Math.abs(boxes[0]![1]! - boxes[1]![1]!)).toBeLessThanOrEqual(1)
    await shot('1-gora')
    await whole(page)
    // The end of the sheet: the last button over the home bar's area.
    const last = sheet(page).getByTestId('bar-more-actions').getByRole('button').last()
    await sheet(page).getByTestId('phone-now-body').evaluate((el) => void (el.parentElement!.scrollTop = 1e6))
    const inset = await page.evaluate(() => {
      const probe = document.createElement('div')
      probe.style.cssText = 'position:fixed;height:env(safe-area-inset-bottom)'
      document.body.append(probe)
      const h = probe.getBoundingClientRect().height
      probe.remove()
      return h
    })
    // In the page's own pixels: a browser's box of an element has the scale of the text size in it or not.
    expect(await last.evaluate((el) => window.innerHeight - el.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(inset - 0.5)
    await shot('2-dol')
  })
}

test('dwa dotknięcia: pauza, przedłużenie, sygnał, prośba znanej osoby – zapis, arkusz znika, wynik z „Cofnij” w wierszu; „Cofnij” oddaje blok', async ({ page }) => {
  const { kinds } = await analysis(page)
  let taps = 0
  const tap = async (l: Locator) => {
    await press(l)
    taps++
  }
  const twice = async (button: string, said: RegExp) => {
    taps = 0
    await tap(page.getByTestId('bar-phone-open'))
    await tap(sheet(page).getByTestId(button))
    await expect(sheet(page)).toHaveCount(0)
    await expect(row(page)).toContainText(said)
    expect(taps, button).toBe(2)
  }
  const undo = async () => {
    await expect(page.locator('html')).not.toHaveAttribute('data-row-fresh', 'on')
    await press(row(page).getByRole('button', { name: 'Cofnij' }))
  }
  await twice('bar-pause', /Pauza: Analiza/)
  await page.screenshot({ path: `${SHOTS}/po-pauzie.png` })
  await expect.poll(kinds, { timeout: 30_000 }).toContain('block.pause')
  await undo()
  await expect(page.getByTestId('bar-phone-main')).toHaveText('Skończyłem')
  await twice('bar-extend-30', /Przedłużono do 14:30/)
  await undo()
  await expect(row(page)).toHaveCount(0)
  await twice('bar-signal-glasses', /Sygnał: /)
  await expect.poll(kinds, { timeout: 30_000 }).toContain('energy.signal')
  await twice('bar-request-now-os1', /Zaczęto: prośba \(Osoba A\)/)
  await expect(page.getByTestId('bar-phone-main')).toHaveText('Koniec')
  await expect.poll(kinds, { timeout: 30_000 }).toContain('request.start')
  await undo()
  await expect(page.getByTestId('bar-phone-main')).toHaveText('Skończyłem')
})

test('podwójne dotknięcie linii tylko otwiera, podwójne dotknięcie przycisku niczego pod arkuszem nie trafia; tło, uchwyt i „×” zamykają, a góra ekranu zostaje', async ({ page }) => {
  const { kinds } = await analysis(page)
  const at = async (l: Locator) => {
    const b = (await l.boundingBox())!
    return [b.x + b.width / 2, b.y + b.height / 2] as const
  }
  const twice = async ([x, y]: readonly [number, number]) => {
    await page.touchscreen.tap(x, y)
    await page.touchscreen.tap(x, y)
  }
  await twice(await at(page.getByTestId('bar-phone-open')))
  await expect(sheet(page)).toBeVisible()
  await expect(page.getByTestId('tap-shield')).toHaveCount(0)
  await sheet(page).getByRole('dialog').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
  // „+30” of the sheet lies over the axis: its second tap opens nothing there and draws no block.
  const blocks = await page.getByTestId('day-scroll').locator('[data-tile-id]').count()
  await twice(await at(sheet(page).getByTestId('bar-extend-30')))
  await expect(sheet(page)).toHaveCount(0)
  await expect(row(page)).toContainText('Przedłużono do 14:30')
  await expect(page.getByTestId('tap-shield')).toHaveCount(0)
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
  expect(await page.getByTestId('day-scroll').locator('[data-tile-id]').count()).toBe(blocks)
  await expect.poll(() => kinds().filter((k) => k === 'block.extend').length, { timeout: 30_000 }).toBe(1)

  // Beside the sheet (the dark strip at the top); the row with „Cofnij” stays on view over it, as the line does.
  await open(page)
  await expect(row(page)).toContainText('Cofnij')
  expect(await covered(page)).toBeLessThanOrEqual(0.5)
  await page.touchscreen.tap(195, 20)
  await expect(sheet(page)).toHaveCount(0)
  // Dragged down by its grip – the top of the screen stays (its own swipe is the line's).
  await open(page)
  const [gx, gy] = await at(sheet(page).getByTestId('sheet-grip'))
  await sheet(page).getByTestId('sheet-grip').evaluate(
    async (el, [x, y]) => {
      const send = (type: string, dy: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y! + dy, button: 0, buttons: type === 'pointerup' ? 0 : 1 }))
      ;(el as HTMLElement).setPointerCapture = () => undefined
      send('pointerdown', 0)
      for (const dy of [60, 140, 220]) send('pointermove', dy)
      send('pointerup', 220)
    },
    [gx, gy] as const
  )
  await expect(sheet(page)).toHaveCount(0)
  await expect(page.getByTestId('bar-phone-line')).toBeVisible()
  await open(page)
  await press(sheet(page).getByTestId('sheet-close'))
  await expect(sheet(page)).toHaveCount(0)
  await expect(page.getByTestId('bar-phone-open')).toBeFocused()
})

test('„Odcinam się”: prośba z arkusza zostawia pod linią wynik z „Cofnij”, tak samo jej „Koniec”; „Cofnij” działa, „Wracam” zostaje w linii', async ({ page }) => {
  const { kinds } = await analysis(page, { width: 320, text: '1.3' })
  await open(page)
  await press(sheet(page).getByTestId('bar-cut-off'))
  await expect(sheet(page)).toHaveCount(0)
  await expect(page.getByTestId('bar-phone-main')).toHaveText('Wracam')
  await expect(row(page)).toHaveCount(0)
  await open(page)
  await expect(sheet(page).getByRole('heading')).toContainText(/^Odcinam się od 13:/)
  await whole(page)
  await page.screenshot({ path: `${SHOTS}/odcinam-sie-320-130.png` })
  await press(sheet(page).getByTestId('bar-request-now-os1'))
  await expect(sheet(page)).toHaveCount(0)
  await expect(row(page)).toContainText('Zaczęto: prośba (Osoba A)')
  await expect(page.getByTestId('bar-phone-main')).toHaveText('Wracam')
  await page.screenshot({ path: `${SHOTS}/odcinam-sie-wynik-320-130.png` })
  await expect(page.locator('html')).not.toHaveAttribute('data-row-fresh', 'on')
  await press(row(page).getByRole('button', { name: 'Cofnij' }))
  await expect(row(page)).toHaveCount(0)
  await expect.poll(kinds, { timeout: 30_000 }).toEqual(expect.arrayContaining(['disconnect.start', 'request.start', 'undo']))
  await open(page)
  await expect(sheet(page).getByTestId('bar-request')).toHaveCount(0)
})

test('jeszcze jeden krok w arkuszu: „Pilne” ze szacunkiem, „Ocena puli”, „+ Do Skrzynki” nad klawiaturą – po nim arkusz znika', async ({ page }) => {
  await analysis(page, { width: 320 })
  await open(page)
  await press(sheet(page).getByTestId('bar-request-urgent-os2'))
  await expect(sheet(page).getByTestId('bar-request-estimate')).toContainText('Pilne · Osoba B')
  await whole(page)
  await page.screenshot({ path: `${SHOTS}/pilne-320.png` })
  await press(sheet(page).getByTestId('bar-more-back'))
  await press(sheet(page).getByTestId('bar-group-assess'))
  await expect(sheet(page).getByTestId('bar-assess')).toBeVisible()
  await whole(page)
  await page.screenshot({ path: `${SHOTS}/ocena-320.png` })
  await press(sheet(page).getByTestId('bar-more-back'))
  await press(sheet(page).getByTestId('bar-quick'))
  const field = sheet(page).getByTestId('bar-quick-title')
  await expect(field).toBeFocused()
  await page.evaluate(() => (window as unknown as { __setKb(px: number): void }).__setKb(300))
  await field.fill('Kupić baterie')
  await expect.poll(async () => { const b = (await field.boundingBox())!; return b.y + b.height }).toBeLessThanOrEqual(640 - 300)
  await page.screenshot({ path: `${SHOTS}/skrzynka-klawiatura-320.png` })
  // Closed before the save, the text waits in the field (D847).
  await page.touchscreen.tap(160, 20)
  await expect(sheet(page)).toHaveCount(0)
  await open(page)
  await press(sheet(page).getByTestId('bar-quick'))
  await expect(field).toHaveValue('Kupić baterie')
  await field.press('Enter')
  await expect(sheet(page)).toHaveCount(0)
  await page.evaluate(() => (window as unknown as { __setKb(px: number): void }).__setKb(0))
  await expect(page.getByTestId('bar-phone-text')).toContainText('Dodano do Skrzynki: Kupić baterie')
})
