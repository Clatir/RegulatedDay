// Przegląd intuicyjności, telefon: PRZEPŁYWY codziennego użycia (grupa zrzutów „tel-przeplywy”). Poza CI – tylko z RD_PRZEGLAD.
// To przechodzenie ekranów, nie test regresji: `expect` tylko czeka na stan.
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { PRZEGLAD, mergeRows, shot as baseShot } from '../e2e/przegladShot'
import { bands, closePhones, foldMorning, go, openPhone } from './przegladPhone'

test.skip(!PRZEGLAD, 'przegląd intuicyjności – tylko z RD_PRZEGLAD')
test.afterEach(closePhones)

const G = 'tel-przeplywy'
const KB = 336
const VH = 844
/** Wpisy INDEX.md zbierane w trakcie: przepływ → kroki → pliki → dotknięcia → co się stało. */
const index: { flow: string; file: string; taps: string; what: string }[] = []
let prevIds = new Set<string>()
const idsNow = (page: Page) =>
  page.evaluate(() => [...new Set([...document.querySelectorAll('[data-testid]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 }).map((e) => e.getAttribute('data-testid')!).filter((i) => !/^(block-|cell|energy|marker|allday-cell)/.test(i)))])
const resetIds = async (page: Page) => void (prevIds = new Set(await idsNow(page)))
/** Komunikaty (dymki) na ekranie: tekst, pole, czy jest „Cofnij”. */
const toasts = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('[data-toast] > div')].map((e) => { const r = e.getBoundingClientRect(); return { text: (e.textContent ?? '').trim(), box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, cofnij: !!e.querySelector('[data-testid="toast-action"]') } }))
const shot = async (page: Page, flow: string, name: string, opis: string, taps: number | string, extra: Record<string, unknown> = {}) => {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
  const cur = await idsNow(page)
  const nowe = cur.filter((i) => !prevIds.has(i))
  const znikniete = [...prevIds].filter((i) => !cur.includes(i))
  prevIds = new Set(cur)
  const r = await baseShot(page, G, name, opis, { dotkniecOdDzis: taps, nowyElement: nowe, zniknalElement: znikniete, dymki: await toasts(page), ...extra })
  index.push({ flow, file: name, taps: String(taps), what: opis })
  return r
}
test.afterAll(() => {
  const dir = join(PRZEGLAD, G)
  mkdirSync(dir, { recursive: true })
  const all = mergeRows(join(dir, '_index.json'), index, (r) => r.file)
  const flows = [...new Set(all.map((i) => i.flow))]
  const out = ['# tel-przeplywy – przepływy na telefonie („Gęsta”, bezpieczne obszary 47/34, dane testowe „rich”)', '', 'Kolumny: plik (PNG+JSON) · dotknięcia od ekranu „Dziś” (gdy podano) · opis kroku i co się stało.', '']
  for (const f of flows) {
    out.push(`## ${f}`, '', '| plik | dotknięć | krok i efekt |', '|---|---|---|')
    for (const i of all.filter((x) => x.flow === f)) out.push(`| ${i.file} | ${i.taps} | ${i.what.replace(/\|/g, '/')} |`)
    out.push('')
  }
  writeFileSync(join(dir, 'INDEX.md'), out.join('\n'))
})

type B = { x: number; y: number; w: number; h: number }
const boxOf = async (l: Locator): Promise<B | null> => {
  const b = await l.boundingBox()
  return b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } : null
}

/** Gdzie stoi pole: w przewijalnym kontenerze czy w `position: fixed`; czy ma fokus. */
async function fieldInfo(loc: Locator) {
  return loc.evaluate((el) => {
    const r = el.getBoundingClientRect()
    let fixed = ''
    let scroller: { testId: string; tag: string; scrollable: boolean; scrollH: number; clientH: number; scrollTop: number } | null = null
    const scrollers: string[] = []
    for (let e: Element | null = el; e && e !== document.documentElement; e = e.parentElement) {
      const s = getComputedStyle(e)
      if (!fixed && s.position === 'fixed') fixed = e.getAttribute('data-testid') ?? e.tagName.toLowerCase()
      if ((s.overflowY === 'auto' || s.overflowY === 'scroll') && e.scrollHeight > e.clientHeight + 1) scrollers.push(`${e.getAttribute('data-testid') ?? e.tagName.toLowerCase()} (${e.scrollHeight}/${e.clientHeight})`)
      if (!scroller && (s.overflowY === 'auto' || s.overflowY === 'scroll')) scroller = { testId: e.getAttribute('data-testid') ?? '', tag: e.tagName.toLowerCase(), scrollable: e.scrollHeight > e.clientHeight + 1, scrollH: e.scrollHeight, clientH: e.clientHeight, scrollTop: Math.round(e.scrollTop) }
    }
    return { box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, focusedByItself: el === document.activeElement, fixedAncestor: fixed || null, scrollContainer: scroller, przewijalnePrzodkowie: scrollers, bottom: Math.round(r.bottom) }
  })
}

/** Elementy sterujące widoczne na ekranie, od góry; `under` – o ile px wchodzą pod strefę klawiatury (bottom > 844 − 336). */
async function underKeyboard(page: Page) {
  return page.evaluate(([vh, kb]) => {
    const top = vh! - kb!
    const out: { name: string; testId: string; tag: string; y: number; bottom: number; underPx: number }[] = []
    for (const el of document.querySelectorAll('button, input, select, textarea, [role="button"]')) {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      if (r.width === 0 || r.height === 0 || s.visibility === 'hidden' || s.display === 'none' || r.top >= vh! || r.bottom <= 0) continue
      if (r.bottom <= top) continue
      const name = (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40) || (el.getAttribute('placeholder') ?? '')
      out.push({ name, testId: el.getAttribute('data-testid') ?? el.closest('[data-testid]')?.getAttribute('data-testid') ?? '', tag: el.tagName.toLowerCase(), y: Math.round(r.top), bottom: Math.round(r.bottom), underPx: Math.round(Math.min(r.bottom, vh!) - Math.max(r.top, top)) })
    }
    return out
  }, [VH, KB] as const)
}

const KBD_JS = ([kb]: readonly [number]) => {
  const d = document.createElement('div')
  d.id = '__kbd'
  d.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${kb}px;background:#8e8e93;color:#111;z-index:2147483647;display:flex;align-items:flex-start;justify-content:center;padding-top:20px;font:600 14px sans-serif;pointer-events:none`
  d.textContent = `klawiatura iOS – symulacja (${kb} px)`
  document.body.appendChild(d)
}

/**
 * Pole z symulacją klawiatury: zrzut bez nakładki (stan zaraz po otwarciu) i z nakładką (336 px) + pomiar, co jest pod nią.
 * `field` – pole, `names` – nazwy kroków.
 */
async function withKeyboard(page: Page, flow: string, base: string, opis: string, field: Locator, taps: number | string, extra: Record<string, unknown> = {}) {
  const before = await fieldInfo(field)
  // Pole, które nie dostało fokusu samo, dotykamy (jak palec); dotknięcie jest w liczbie opisanej w `opis`.
  if (!before.focusedByItself) await field.tap()
  const info = { ...(await fieldInfo(field)), focusPrzedDotknieciem: before.focusedByItself }
  await shot(page, flow, `${base}`, `${opis} Stan bez klawiatury, pole ${before.focusedByItself ? 'miało fokus samo' : 'bez fokusu – dotknięte, żeby go dostało'}.`, taps, { pole: info, ...extra })
  await page.evaluate(KBD_JS, [KB] as const)
  const under = await underKeyboard(page)
  await shot(page, flow, `${base}-klawiatura`, `${opis} Z nakładką symulującą klawiaturę iOS (336 px; pierwsze 508 px ekranu wolne). Pole: bottom=${info.bottom}, ${info.bottom > VH - KB ? 'POD klawiaturą o ' + (info.bottom - (VH - KB)) + ' px' : 'nad klawiaturą'}.`, taps, {
    pole: info,
    polePodKlawiatura: info.bottom > VH - KB ? info.bottom - (VH - KB) : 0,
    elementyPodKlawiatura: under,
    ...extra
  })
  await page.evaluate(() => document.getElementById('__kbd')?.remove())
  return { info, under }
}


/** Stany, których nie udało się osiągnąć (trafiają do NOTES.json obok INDEX.md). */
const notes: { krok: string; powod: string }[] = []
test.afterAll(() => void mergeRows(join(PRZEGLAD, G, 'NOTES.json'), notes, (r) => r.krok))
/** Krok przechodzenia ekranów: błąd nie przerywa przepływu, tylko ląduje w NOTES.json. */
async function step(name: string, fn: () => Promise<void>): Promise<boolean> {
  try {
    await fn()
    return true
  } catch (e) {
    notes.push({ krok: name, powod: String((e as Error).message).split('\n')[0]!.slice(0, 200) })
    return false
  }
}

interface Finger {
  down: (x: number, y: number) => Promise<void>
  move: (x: number, y: number, steps?: number) => Promise<void>
  up: () => Promise<void>
}
/** Jeden palec: prawdziwe dotknięcia Chromium (CDP `Input.dispatchTouchEvent`). */
async function finger(page: Page): Promise<Finger> {
  let at = { x: 0, y: 0 }
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Array<{ x: number; y: number; id: number }>) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  return {
    down: async (x, y) => {
      at = { x, y }
      await send('touchStart', [{ ...at, id: 0 }])
    },
    move: async (x, y, steps = 6) => {
      const from = at
      for (let k = 1; k <= steps; k++) {
        at = { x: from.x + ((x - from.x) * k) / steps, y: from.y + ((y - from.y) * k) / steps }
        await send('touchMove', [{ ...at, id: 0 }])
      }
    },
    up: async () => void (await send('touchEnd', []))
  }
}

/** Dotknięcie w punkt ekranu prawdziwym dotykiem. */
const tapAt = (page: Page, x: number, y: number) => page.touchscreen.tap(x, y)
/** Środek kafelka (przewinięty na środek widoku osi) przesunięty `dx` px od lewej krawędzi (domyślnie 40) i `dy` od góry. */
async function pointOf(tile: Locator, dx = 40, dy?: number): Promise<{ x: number; y: number }> {
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }))
  const b = (await tile.boundingBox())!
  return { x: b.x + Math.min(dx, b.width / 3), y: b.y + (dy ?? b.height / 2) }
}
/** Pomiar układu osi dnia: kolumna godzin, oś, kafelki, pas pul – x-zakresy. */
async function axisColumns(page: Page) {
  return page.evaluate(() => {
    const r = (id: string) => { const e = document.querySelector(`[data-testid="${id}"]`); if (!e) return null; const b = e.getBoundingClientRect(); return { x0: Math.round(b.left), x1: Math.round(b.right), y0: Math.round(b.top), y1: Math.round(b.bottom) } }
    const tiles = [...document.querySelectorAll('[data-testid^="block-r"]')].filter((e) => /^block-r\d+$/.test(e.getAttribute('data-testid')!)).map((e) => e.getBoundingClientRect())
    return {
      kolumnaGodzin: r('timeline-hours'),
      oś: r('timeline-axis'),
      pasPul: r('pools-panel'),
      kafelkiX: tiles.length ? { x0: Math.round(Math.min(...tiles.map((t) => t.left))), x1: Math.round(Math.max(...tiles.map((t) => t.right))) } : null,
      ekranSzer: window.innerWidth
    }
  })
}
const wait = (page: Page, ms: number) => page.waitForTimeout(ms)

test('A: szybki wpis przez „+”', async ({ page }) => {
  const F = 'A szybki wpis „+”'
  page.setDefaultTimeout(6000)
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await resetIds(page)
  await page.getByTestId('phone-nav-quick').tap()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toBeVisible()
  const title = page.getByTestId('quick-title')
  await expect(title).toBeVisible()
  const order = await page.evaluate(() => {
    const s = document.querySelector('[data-testid="phone-quick-sheet"]')!
    return [...s.querySelectorAll('h2, input, button')].map((e) => { const r = e.getBoundingClientRect(); return { tag: e.tagName.toLowerCase(), name: (e.getAttribute('aria-label') ?? e.textContent ?? e.getAttribute('placeholder') ?? '').trim().slice(0, 40), testId: e.getAttribute('data-testid') ?? '', box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } } }).sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)
  })
  const panelBox = await page.evaluate(() => { const r = document.querySelector('[data-testid="phone-quick-sheet"] > div:nth-child(2)')!.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } })
  await withKeyboard(page, F, '01-szybki-wpis', 'Arkusz „Szybki wpis” po dotknięciu „+” w dolnym menu (1 dotknięcie).', title, 1, { poleTekstowe: await boxOf(title), arkusz: panelBox, kolejnoscElementow: order })
  await title.tap()
  await title.fill('Odkurzyć schody')
  await shot(page, F, '02-szybki-wpis-wpisany', 'Arkusz po dotknięciu pola i wpisaniu „Odkurzyć schody” (2 dotknięcia + pisanie).', 2, { poleTekstowe: await boxOf(title) })
  await page.getByTestId('quick-save').tap()
  await expect(sheet).toHaveCount(0)
  await expect(page.locator('[data-toast] [role="status"], [data-toast] > div').first()).toBeVisible()
  await shot(page, F, '03-po-zapisie-dymek', 'Ekran po dotknięciu „Dodaj” (3 dotknięcia + pisanie): arkusz zamknięty, dymek „Dodano do Skrzynki: …” nad dolnym menu; bez przycisku „Cofnij”.', 3)
  await go(page, 'requests')
  await shot(page, F, '04-sprawy-skrzynka', 'Sprawy po dotknięciu „Sprawy” (4 dotknięcia): gdzie wylądował wpis „Odkurzyć schody” – w Skrzynce.', 4, { naLiscie: await page.getByText('Odkurzyć schody').count(), ...(await bands(page)) })
})

test('A2: pola tekstowe i klawiatura', async ({ page }) => {
  const F = 'A2 pola i klawiatura'
  page.setDefaultTimeout(6000)
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await resetIds(page)
  // pole pobudki
  await step('pobudka', async () => {
    const inp = page.getByTestId('day-wake')
    await inp.tap()
    await withKeyboard(page, F, '01-pobudka', 'Pole pobudki w pierwszym wierszu przewijanej treści „Dziś” po dotknięciu (1 dotknięcie).', inp, 1)
    await page.keyboard.press('Escape')
    await page.locator('body').tap({ position: { x: 200, y: 300 } })
  })
  await step('+ Blok', async () => {
    await page.getByTestId('day-add').tap()
    await expect(page.getByTestId('phone-block-panel')).toBeVisible()
    const name = page.getByTestId('block-name')
    await withKeyboard(page, F, '02-plus-blok-nazwa', 'Formularz nowego bloku („+ Blok”): pole „Nazwa” (1 dotknięcie; fokus: sprawdź w JSON).', name, 1)
    await withKeyboard(page, F, '03-plus-blok-godzina', 'Formularz nowego bloku: pole godziny początku.', page.getByTestId('block-start'), 1)
    await withKeyboard(page, F, '04-plus-blok-dlugosc', 'Formularz nowego bloku: pole długości.', page.getByTestId('block-duration'), 1)
    await withKeyboard(page, F, '05-plus-blok-notatka', 'Formularz nowego bloku: pole notatki (edytor).', page.getByTestId('block-note'), 1)
    await page.getByRole('button', { name: 'Odrzuć' }).tap()
    await expect(page.getByTestId('phone-block-panel')).toHaveCount(0)
  })
  await step('panel bloku', async () => {
    await page.getByTestId('block-r4').tap({ position: { x: 60, y: 20 } })
    await expect(page.getByTestId('phone-block-panel')).toBeVisible()
    await withKeyboard(page, F, '06-panel-bloku-nazwa', 'Panel istniejącego bloku (dotknięcie kafelka): pole nazwy.', page.getByTestId('block-name'), 1)
    await withKeyboard(page, F, '07-panel-bloku-godzina', 'Panel bloku: pole godziny początku.', page.getByTestId('block-start'), 1)
    await withKeyboard(page, F, '08-panel-bloku-dlugosc', 'Panel bloku: pole długości.', page.getByTestId('block-duration'), 1)
    await page.getByTestId('block-note').scrollIntoViewIfNeeded()
    await withKeyboard(page, F, '09-panel-bloku-notatka', 'Panel bloku: notatka po przewinięciu panelu do niej.', page.getByTestId('block-note'), 'kafelek + przewinięcie')
    await page.getByTestId('phone-sheet-close').tap()
    await expect(page.getByTestId('phone-block-panel')).toHaveCount(0)
  })
  await step('sprawy szybki wpis', async () => {
    await go(page, 'requests')
    await page.getByTestId('case-new').tap()
    await resetIds(page)
    const f = page.getByTestId('case-add-title')
    await withKeyboard(page, F, '10-sprawy-nowe-zadanie', 'Sprawy po dotknięciu „+ Zadanie”: pole, które się pojawiło (zob. JSON: pole, kontener).', f, 1)
    await page.keyboard.press('Escape')
  })
  await step('szukaj', async () => {
    await go(page, 'search')
    const f = page.getByTestId('search').locator('input').first()
    await withKeyboard(page, F, '12-szukaj', 'Ekran „Szukaj”: pole wyszukiwania.', f, 1)
  })
})

test('B: oś dnia – dotknięcia', async ({ page }) => {
  const F = 'B oś dnia: dotknięcia'
  page.setDefaultTimeout(6000)
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await resetIds(page)
  const f = await finger(page)
  const cols = await axisColumns(page)
  const axisTop = cols.oś!.y0
  // pozycja y godziny na osi: oś zaczyna się od 03:00, 44 px na godzinę
  const yAt = (h: number) => Math.round(axisTop + (h - 3) * 44)
  const state = async () => ({
    arkusz: await page.getByTestId('phone-block-sheet').count(),
    szkic: await page.getByTestId('draft-tile').count(),
    menu: await page.getByTestId('block-menu-sheet').count(),
    zaznaczone: await page.locator('[data-marked="true"]').count(),
    liczbaKafelkow: await page.locator('[data-testid^="block-r"]').evaluateAll((els) => els.filter((e) => /^block-r\d+$/.test(e.getAttribute('data-testid')!)).length)
  })
  const clear = async () => {
    for (const id of ['phone-sheet-close', 'sheet-close']) if (await page.getByTestId(id).count()) await page.getByTestId(id).first().tap()
    await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
  }
  await shot(page, F, '00-os-przed', 'Oś „Dziś” przed dotknięciami (plan poranny zwinięty, „teraz” 10:30). Pomiar pasów w extra.', 0, { kolumny: cols, ...(await bands(page)) })
  const base = await state()
  await step('B1 puste miejsce osi', async () => {
    await tapAt(page, 200, yAt(5.5))
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
    await shot(page, F, '01-dotkniecie-pustej-osi', `Dotknięcie pustego miejsca osi (x=200, y=${yAt(5.5)}, godzina ok. 05:30) – 1 dotknięcie. Stan przed: ${JSON.stringify(base)}.`, 1, { stan: await state(), kolumny: cols })
    await clear()
  })
  await step('B2 pas po prawej', async () => {
    const y = yAt(13.25)
    const xs = [cols.kafelkiX!.x1 + 2, cols.oś!.x1 - 1, cols.pasPul!.x0 + 8, cols.pasPul!.x0 + 22, 384]
    for (const [i, x] of xs.entries()) {
      await tapAt(page, x, y)
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
      await shot(page, F, `02${'abcde'[i]}-dotkniecie-pas-prawy-x${x}`, `Dotknięcie na wysokości bloku „Obiad” (13:00, y=${y}) w x=${x}: ${['tuż za prawą krawędzią kafelków', 'ostatni piksel osi', 'pas pul energii (lewy skraj)', 'pas pul energii (środek)', 'margines ekranu przy prawej krawędzi'][i]}. Zakresy: kafelki ${cols.kafelkiX!.x0}–${cols.kafelkiX!.x1}, oś ${cols.oś!.x0}–${cols.oś!.x1}, pasy pul ${cols.pasPul!.x0}–${cols.pasPul!.x1}.`, 1, { stan: await state(), kolumny: cols })
      await clear()
    }
  })
  await step('B3 kolumna godzin', async () => {
    const y = yAt(7)
    await tapAt(page, 40, y)
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
    await shot(page, F, '03-dotkniecie-kolumny-godzin', `Dotknięcie kolumny godzin (x=40, y=${yAt(7)}, etykieta 07:00) – 1 dotknięcie.`, 1, { stan: await state(), kolumny: cols })
    await clear()
  })
  await step('B4 przytrzymanie pustego miejsca', async () => {
    await f.down(200, yAt(5.5))
    await wait(page, 700)
    await shot(page, F, '04-przytrzymanie-puste-w-trakcie', `Palec przytrzymany 700 ms na pustym miejscu osi (x=200, y=${yAt(5.5)}) – jeszcze nie puszczony.`, '1 (przytrzymanie)', { stan: await state() })
    await f.up()
    await settled(page)
    await shot(page, F, '05-przytrzymanie-puste-po-puszczeniu', 'Po puszczeniu palca przytrzymanego 700 ms na pustym miejscu osi.', '1 (przytrzymanie)', { stan: await state() })
    await clear()
  })
  await step('B5 podwójne dotknięcie', async () => {
    await tapAt(page, 200, yAt(5.5))
    await tapAt(page, 200, yAt(5.5))
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
    await shot(page, F, '06-podwojne-dotkniecie-puste', `Dwa szybkie dotknięcia pustego miejsca osi (x=200, y=${yAt(5.5)}) jedno po drugim – 2 dotknięcia.`, 2, { stan: await state() })
    await clear()
  })
  await step('B6 dotknięcie kafelka', async () => {
    await tapAt(page, 200, yAt(13.25))
    await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
    await shot(page, F, '07-dotkniecie-kafelka-obiad', 'Dotknięcie kafelka „Obiad” (13:00) palcem – otwiera panel bloku (1 dotknięcie); porównanie z dotknięciem pustego miejsca.', 1, { stan: await state() })
    await clear()
  })
})

const settled = (page: Page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
const synced = (page: Page) => expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0')
const closeSheets = async (page: Page) => {
  for (let i = 0; i < 3; i++) {
    const c = page.getByTestId('phone-sheet-close')
    if (await c.count()) await c.first().tap()
    else if (await page.getByTestId('sheet-close').count()) await page.getByTestId('sheet-close').first().tap()
    else break
    await settled(page)
  }
}
const menuItems = (page: Page, root: string) =>
  page.getByTestId(root).evaluate((el) => [...el.querySelectorAll('[role="menuitem"], button')].map((e) => { const r = e.getBoundingClientRect(); return { tekst: (e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60), testId: e.getAttribute('data-testid') ?? '', box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } } }))

test('C: blok – panel, start, koniec, menu, edycja, usunięcie', async ({ page }) => {
  const F = 'C blok'
  page.setDefaultTimeout(6000)
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await resetIds(page)
  const f = await finger(page)
  const r3 = page.getByTestId('block-r3')
  await step('C1 panel bloku', async () => {
    const before = await boxOf(r3)
    await tapAt(page, before!.x + 60, before!.y + 40)
    await expect(page.getByTestId('phone-block-panel')).toBeVisible()
    await settled(page)
    await shot(page, F, '01-panel-bloku', `Dotknięcie kafelka „Analiza raportu kwartalnego” (09:15, kafelek y=${before!.y}–${before!.y + before!.h}) – 1 dotknięcie: panel bloku jako arkusz od dołu, zasłania całą oś (to, czego dotyczy).`, 1, { kafelekPrzed: before, panel: await boxOf(page.getByTestId('phone-block-panel')), strefaKciukaY: [Math.round(844 * 0.6), 844], przyciskStart: await boxOf(page.getByTestId('block-timer-start')) })
  })
  await step('C2 start w panelu', async () => {
    const st = page.getByTestId('block-timer-start')
    const sc = page.getByTestId('block-editor')
    const top0 = await sc.evaluate((e) => e.scrollTop)
    await st.tap()
    const top1 = await sc.evaluate((e) => e.scrollTop)
    await settled(page)
    await shot(page, F, '02-po-start-w-panelu', `Po dotknięciu „Start” w panelu (przycisk leżał pod zgięciem: panel przewinięty ${top0}→${top1} px; 2 dotknięcia + przewinięcie panelu): panel bloku trwającego, przyciski „Skończyłem…”, „Zakończ o…”, „Pauza”, „Zaparkuj”.`, '2 + przewijanie', { panelScroll: [top0, top1], przyciski: await menuItems(page, 'block-editor').then((a) => a.filter((x) => x.testId.startsWith('block-') && /finish|end-at|pause|park|move|remove/.test(x.testId))) })
    await synced(page)
    await closeSheets(page)
    await shot(page, F, '03-blok-trwajacy-pasek-teraz', 'Po zamknięciu panelu (3 dotknięcia): pasek „Teraz” u góry z nazwą bloku, czasem i „Skończyłem”; na osi blok trwający i komunikat „Nachodzi na …”.', 3, { pasek: await boxOf(page.getByTestId('bar-phone-line')), nachodzi: await boxOf(page.getByTestId('overrun-line')), przyciskNachodzi: await boxOf(page.getByTestId('overrun-line-act')), ...(await bands(page)) })
  })
  await step('C3 koniec z paska', async () => {
    await page.getByTestId('bar-phone-main').tap()
    await settled(page)
    await synced(page)
    await shot(page, F, '04-po-skonczylem', 'Po dotknięciu „Skończyłem” na pasku (4 dotknięcia od „Dziś” przez panel; 2 przy starcie z paska): blok z „✓”, pasek wrócił do „Bez bloku”. Czy pojawiło się pytanie „Jak poszło?” – zob. nowyElement.', 4, { pytanieJakPoszlo: await page.getByText(/Jak poszło/).count(), ...(await bands(page)) })
  })
  await step('C4 pytanie jak poszło', async () => {
    const q = page.getByText(/lżej|ciężej|zwykle/).first()
    await shot(page, F, '05-szukanie-pytania-jak-poszlo', `Szukanie pytania „Jak poszło? lżej · jak zwykle · ciężej” po zakończeniu bloku. Znaleziono wystąpień: ${await page.getByText(/ciężej/).count()}.`, '-', { ciezej: await page.getByText(/ciężej/).count() })
    void q
  })
  await step('C5 menu bloku (przytrzymanie)', async () => {
    const t = page.getByTestId('block-r6')
    const p = await pointOf(t)
    await f.down(p.x, p.y)
    await expect(t).toHaveAttribute('data-held', 'true')
    await f.up()
    await expect(page.getByTestId('block-menu-sheet')).toBeVisible()
    await settled(page)
    const items = await menuItems(page, 'block-menu-sheet')
    await shot(page, F, '06-menu-bloku', 'Menu bloku „Nauka hiszpańskiego”: przytrzymanie kafelka (ok. 450 ms) i puszczenie – arkusz od dołu (brak widocznego „⋯” na kafelku). Pozycje w extra.', '1 (przytrzymanie)', { pozycje: items, arkusz: await boxOf(page.getByTestId('block-menu-sheet').locator('[role="dialog"]')) })
    await closeSheets(page)
  })
  await step('C6 edycja nazwy, godziny, długości', async () => {
    const t = page.getByTestId('block-r8')
    const p = await pointOf(t)
    await tapAt(page, p.x + 80, p.y)
    await expect(page.getByTestId('phone-block-panel')).toBeVisible()
    const name = page.getByTestId('block-name')
    await name.tap()
    await name.fill('Spacer po obiedzie')
    await page.getByTestId('block-start').tap()
    await page.getByTestId('block-start').fill('1700')
    await page.getByTestId('block-duration').tap()
    await page.getByTestId('block-duration').fill('45')
    await page.getByTestId('block-name').tap()
    await settled(page)
    await shot(page, F, '07-edycja-pola', 'Panel „Spacer” po wpisaniu nazwy „Spacer po obiedzie”, godziny „1700”, długości „45” (kafelek 1 + pola 3×dotknięcie + pole nazwy ponownie = 5 dotknięć, bez przycisku „Zapisz” – zapis przy opuszczeniu pola).', 5, { podgladGodziny: await page.getByTestId('block-start').inputValue(), podgladKonca: await page.getByTestId('block-end').inputValue(), podgladDlugosci: await page.getByTestId('block-duration').inputValue() })
    await closeSheets(page)
    await synced(page)
    await shot(page, F, '08-po-edycji-os', 'Oś po zamknięciu panelu (6 dotknięć): blok przeniesiony na 17:00 i przemianowany?', 6, { kafelek: await page.locator('[data-testid^="block-r8"]').first().textContent() })
  })
  await step('C7 usuwanie i Cofnij', async () => {
    const t = page.getByTestId('block-r7')
    const p = await pointOf(t)
    await tapAt(page, p.x + 80, p.y)
    await expect(page.getByTestId('phone-block-panel')).toBeVisible()
    await page.getByTestId('block-remove').tap()
    await settled(page)
    await shot(page, F, '09-po-usun-w-panelu', 'Po dotknięciu „Usuń” w panelu bloku „Zakupy spożywcze” (kafelek + przewinięcie + „Usuń” = 2 dotknięcia): czy jest pytanie o potwierdzenie, czy od razu usunięto.', '2 + przewijanie', { pytanie: await page.getByTestId('delete-ask').count() })
    if (await page.getByTestId('delete-ask-yes').count()) { await page.getByTestId('delete-ask-yes').tap(); await settled(page) }
    await closeSheets(page)
    const t0 = Date.now()
    await shot(page, F, '10-dymek-cofnij', 'Po usunięciu bloku „Zakupy spożywcze”: dymek z „Cofnij” (pozycja i rozmiar w „dymki”).', '3-4', { zakupyNaOsi: await page.getByTestId('block-r7').count() })
    await expect(page.locator('[data-toast] > div').first()).toBeHidden({ timeout: 30_000 })
    notes.push({ krok: 'C7 czas dymku Cofnij', powod: `dymek zniknął po ${Date.now() - t0} ms od zrzutu (licząc od chwili po zamknięciu arkusza)` })
  })
})

const roleItems = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('[role="menuitem"], [role="dialog"] button, [role="menu"] button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 }).map((e) => { const r = e.getBoundingClientRect(); return { tekst: (e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60), testId: e.getAttribute('data-testid') ?? '', box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } } }))

test('D: nowy blok przez „+ Blok” (15:00, 45 min)', async ({ page }) => {
  const F = 'D nowy blok'
  page.setDefaultTimeout(6000)
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await resetIds(page)
  await page.getByTestId('day-add').tap()
  await expect(page.getByTestId('phone-block-panel')).toBeVisible()
  await settled(page)
  await shot(page, F, '01-szkic-otwarty', 'Dotknięcie „+ Blok” (1 dotknięcie): szkic bloku z propozycją 22:00–23:00, pole „Nazwa” z fokusem; na osi „szkic” (kafelek przerywany) za arkuszem.', 1, { nazwaFokus: await page.getByTestId('block-name').evaluate((e) => e === document.activeElement), panel: await boxOf(page.getByTestId('phone-block-panel')), dodaj: await boxOf(page.getByRole('button', { name: 'Dodaj', exact: true })) })
  await page.getByTestId('block-name').fill('Wizyta u fryzjera')
  await page.getByTestId('block-start').tap()
  await page.getByTestId('block-start').fill('1500')
  await page.getByTestId('block-duration').tap()
  await page.getByTestId('block-duration').fill('45')
  await page.getByTestId('block-name').tap()
  await settled(page)
  await shot(page, F, '02-szkic-wypelniony', 'Szkic po wpisaniu nazwy „Wizyta u fryzjera”, początku „1500”, długości „45” (dotknięcia: „+ Blok”, początek, długość, jeszcze raz nazwa żeby zatwierdzić = 4 dotknięcia; „Dodaj” będzie piątym).', 4, { poczatek: await page.getByTestId('block-start').inputValue(), koniec: await page.getByTestId('block-end').inputValue(), dlugosc: await page.getByTestId('block-duration').inputValue() })
  await step('D3 Dodaj', async () => {
    const add = page.getByRole('button', { name: 'Dodaj', exact: true })
    await add.tap()
    await expect(page.getByTestId('phone-block-panel')).toHaveCount(0)
    await settled(page)
    await synced(page)
    await shot(page, F, '03-po-dodaj', 'Po dotknięciu „Dodaj” (5 dotknięć; plus pisanie trzech pól): arkusz zamknięty, nowy blok na osi? Szukanie kafelka „Wizyta u fryzjera”.', 5, { naOsi: await page.getByText('Wizyta u fryzjera').count(), kafelek: await boxOf(page.locator('[data-testid^="block-"]', { hasText: 'Wizyta u fryzjera' }).first()) })
  })
})

test('E: przeciąganie i rozciąganie bloku', async ({ page }) => {
  const F = 'E przeciąganie'
  page.setDefaultTimeout(6000)
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await resetIds(page)
  const f = await finger(page)
  const start = (id: string) => page.getByTestId(id).locator('[data-testid$="-row"]').first().textContent()
  await step('E1 przeciągnięcie', async () => {
    const t = page.getByTestId('block-r6')
    const p = await pointOf(t)
    await f.down(p.x, p.y)
    await expect(t).toHaveAttribute('data-held', 'true')
    await settled(page)
    await shot(page, F, '01-chwyt', 'Blok „Nauka hiszpańskiego” (14:00, 90 min) chwycony przytrzymaniem (ok. 450 ms) – jeszcze nie ruszony. Wygląd chwytu i ewentualna podpowiedź.', '1 (przytrzymanie)', { kafelek: await boxOf(t), pasek: await boxOf(page.getByTestId('grab-bar')) })
    await f.move(p.x, p.y + 44, 8)
    await settled(page)
    await shot(page, F, '02-w-trakcie', 'Ten sam blok przeciągany palcem o 44 px w dół (= godzina później, 15:00) – palec nadal na ekranie. Podpowiedź godzin przy kafelku, jeśli jest.', '1 (przytrzymanie + przeciągnięcie)', { kafelek: await boxOf(t), start: await t.textContent(), hint: await page.getByTestId('edge-hint').allTextContents() })
    await f.up()
    await synced(page)
    await settled(page)
    await shot(page, F, '03-po-puszczeniu', 'Po puszczeniu palca: blok „Nauka hiszpańskiego” w nowym miejscu; komunikat z „Cofnij”, jeśli jest.', '1 (przytrzymanie + przeciągnięcie)', { kafelek: await boxOf(t), start: await t.textContent(), liniaCofnij: await boxOf(page.getByTestId('group-line-today')), liniaTekst: await page.getByTestId('group-line-today').textContent().catch(() => null), liniaCofnijBox: await boxOf(page.getByTestId('group-line-today-undo')), dymkiBrak: (await toasts(page)).length === 0 })
  })
  await step('E2 rozciąganie', async () => {
    const t = page.getByTestId('block-r9')
    const b0 = await t.evaluate((el) => { el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
    const p = { x: b0.x + 40, y: b0.y + b0.h - 8 }
    await f.down(p.x, p.y)
    await expect(t).toHaveAttribute('data-held', 'true')
    await f.move(p.x, p.y + 22, 6)
    await settled(page)
    await shot(page, F, '04-rozciaganie-w-trakcie', 'Blok „Projekt: ogród na balkonie” (18:00, 2 h): przytrzymany przy dolnej krawędzi (8 px od dołu kafelka) i pociągnięty o 22 px w dół (+30 min) – palec nadal na ekranie.', '1 (przytrzymanie + ruch)', { kafelek: await boxOf(t), hint: await page.getByTestId('edge-hint').allTextContents() })
    await f.up()
    await synced(page)
    await settled(page)
    await shot(page, F, '05-rozciaganie-po', 'Po puszczeniu: nowa długość bloku „Projekt: ogród na balkonie”; „Cofnij” w dymku, jeśli jest.', '1 (przytrzymanie + ruch)', { kafelek: await boxOf(t), tekst: await t.textContent() })
    void start
  })
})

test('F: menu dnia i zmiana dnia', async ({ page }) => {
  const F = 'F dzień'
  page.setDefaultTimeout(6000)
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await resetIds(page)
  const f = await finger(page)
  const title = () => page.getByTestId('day-title-text').textContent()
  await step('F1 menu dnia', async () => {
    await page.getByTestId('day-menu').tap()
    await expect(page.getByTestId('day-menu-list')).toBeVisible()
    await settled(page)
    await shot(page, F, '01-menu-dnia', 'Menu „⋯” w wierszu daty (1 dotknięcie): arkusz od dołu; pozycje w extra.', 1, { pozycje: await menuItems(page, 'day-menu-list-sheet'), arkusz: await boxOf(page.getByTestId('day-menu-list')) })
    await closeSheets(page)
  })
  await step('F2 strzałki', async () => {
    await page.getByTestId('day-next').tap()
    await settled(page)
    await shot(page, F, '02-jutro-strzalka', `Dotknięcie „›” (1 dotknięcie): dzień zmieniony na „${await title()}”.`, 1, { tytul: await title(), strzalka: await boxOf(page.getByTestId('day-next')) })
    await page.getByTestId('day-prev').tap()
    await page.getByTestId('day-prev').tap()
    await settled(page)
    await shot(page, F, '03-wczoraj-strzalka', `Dwa dotknięcia „‹” (3 łącznie): „${await title()}”; czy jest znak, że to przeszłość.`, 3, { tytul: await title() })
  })
  await step('F3 data wraca do dziś', async () => {
    await page.getByTestId('day-title').tap()
    await settled(page)
    await shot(page, F, '04-dotkniecie-daty', `Dotknięcie daty (4 dotknięcia) z wczoraj: tytuł „${await title()}”.`, 4, { tytul: await title() })
  })
  await step('F4 przesunięcie w bok', async () => {
    const before = await title()
    const axisTop = (await axisColumns(page)).oś!.y0
    const y = Math.round(axisTop + 2.5 * 44)
    await f.down(330, y)
    await f.move(80, y, 10)
    await shot(page, F, '05-przesuniecie-w-bok-w-trakcie', 'Palec przesuwany w lewo po pustym miejscu osi (x 330→80), jeszcze nie puszczony.', '0 (przesunięcie)', { tytul: await title() })
    await f.up()
    await settled(page)
    await shot(page, F, '06-przesuniecie-w-bok-po', `Po puszczeniu przesunięcia palcem w bok po osi: tytuł był „${before}”, jest „${await title()}”.`, '0 (przesunięcie)', { przed: before, po: await title() })
  })
})

test('G: tryb skupienia i chowanie dolnego menu', async ({ page }) => {
  const F = 'G skupienie i menu'
  page.setDefaultTimeout(6000)
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await resetIds(page)
  const f = await finger(page)
  const vis = () => page.evaluate(() => Object.fromEntries(['phone-header', 'day-head', 'phone-nav-panel', 'phone-nav-show', 'phone-top-show', 'phone-top-hide', 'pools-panel', 'day-controls'].map((id) => { const e = document.querySelector(`[data-testid="${id}"]`); const r = e?.getBoundingClientRect(); return [id, r && r.width > 0 && r.bottom > 0 && r.top < innerHeight ? { y: Math.round(r.y), h: Math.round(r.height) } : null] })))
  await step('G1 skupienie', async () => {
    await shot(page, F, '00-przed', 'Ekran „Dziś” przed trybem skupienia.', 0, { widoczne: await vis() })
    await tapAt(page, 270, 108)
    await tapAt(page, 270, 108)
    await settled(page)
    await shot(page, F, '01-skupienie', 'Dwukrotne dotknięcie pustej części wiersza daty (x=270, y=108; 2 dotknięcia): tryb skupienia (D900) – co zniknęło.', 2, { widoczne: await vis() })
  })
  await step('G2 powrót ze skupienia', async () => {
    await tapAt(page, 270, 70)
    await tapAt(page, 270, 70)
    await settled(page)
    await shot(page, F, '02-po-podwojnym-w-tym-samym-miejscu', 'Dwukrotne dotknięcie w tym samym miejscu (x=270, y=70 – tam gdzie był wiersz daty przed skupieniem) – 4 dotknięcia łącznie; czy wróciło.', 4, { widoczne: await vis() })
    for (const [id, label] of [['phone-top-show', 'ikona góry „⌄”'], ['day-head', 'wiersz daty']] as const) {
      if (!(await vis())['phone-header' as never] && (await page.getByTestId(id).count())) {
        await page.getByTestId(id).first().tap()
        await settled(page)
        await shot(page, F, `03-po-dotknieciu-${id}`, `Próba powrotu: dotknięcie ${label}.`, '-', { widoczne: await vis() })
      }
    }
  })
  await step('G3 chowanie dolnego menu kreską', async () => {
    // upewnij się, że widać górę i menu
    if (!(await page.getByTestId('phone-nav-hide').count())) return
    await page.getByTestId('phone-nav-hide').tap({ force: true })
    await settled(page)
    await shot(page, F, '04-menu-po-dotknieciu-kreski', 'Po dotknięciu kreski „phone-nav-hide” (88×7 px) nad dolnym menu (1 dotknięcie): czy menu się schowało – zob. widoczne.', 1, { widoczne: await vis(), pokazIstnieje: await page.getByTestId('phone-nav-show').count() })
    await page.getByTestId('phone-nav-show').tap()
    await settled(page)
    await shot(page, F, '05-menu-z-powrotem', 'Po dotknięciu okrągłego przycisku „phone-nav-show” menu wróciło (2 dotknięcia).', 2, { widoczne: await vis() })
  })
  await step('G4 chowanie dolnego menu przesunięciem', async () => {
    await f.down(200, 790)
    await f.move(200, 840, 8)
    await f.up()
    await settled(page)
    await shot(page, F, '06-menu-schowane-przesunieciem', 'Palec przesunięty w dół po dolnym menu (x=200, y 790→840): czy menu się schowało.', '0 (przesunięcie)', { widoczne: await vis() })
  })
})

test('H: Sprawy – dodanie, zrobione, przeniesienie, usunięcie', async ({ page }) => {
  const F = 'H Sprawy'
  page.setDefaultTimeout(6000)
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'requests')
  await resetIds(page)
  const row = (txt: string) => page.getByTestId('case-row').filter({ hasText: txt }).first()
  await step('H1 dodanie', async () => {
    await shot(page, F, '00-sprawy', 'Ekran „Sprawy” po dotknięciu „Sprawy” w dolnym menu (1 dotknięcie od „Dziś”): lista Skrzynka; przyciski „+ Zadanie”, „+ Prośba”.', 1, { ...(await bands(page)) })
    await page.getByTestId('case-new').tap()
    await page.getByTestId('case-add-title').fill('Umyć okna')
    await shot(page, F, '01-nowe-zadanie-wpisane', 'Po dotknięciu „+ Zadanie” i wpisaniu „Umyć okna” (2 dotknięcia od „Sprawy”, 3 od „Dziś”); pole z fokusem, „Dodaj”, „Anuluj”.', 3, { dodaj: await boxOf(page.getByTestId('case-add-save')) })
    await page.getByTestId('case-add-save').tap()
    await settled(page)
    await shot(page, F, '02-po-dodaniu', 'Po dotknięciu „Dodaj” (3 od „Sprawy”, 4 od „Dziś”): gdzie jest nowe zadanie „Umyć okna”.', 4, { wierszy: await page.getByTestId('case-row').filter({ hasText: 'Umyć okna' }).count(), wierszBox: await boxOf(row('Umyć okna')) })
  })
  await step('H2 zrobione', async () => {
    const r = row('Kupić baterie do pilota')
    const chk = r.getByTestId('case-done-check')
    const b = await boxOf(chk)
    await chk.tap()
    await settled(page)
    await shot(page, F, '03-po-zrobione', `Dotknięcie pola „zrobione” przy „Kupić baterie do pilota” (pole ${b!.w}×${b!.h}; 1 dotknięcie od „Sprawy”): efekt na liście i w dymku.`, 1, { pole: b, wierszeBaterie: await page.getByTestId('case-row').filter({ hasText: 'Kupić baterie' }).count() })
  })
  await step('H3 menu sprawy', async () => {
    const r = row('Zadzwonić do banku')
    await r.getByTestId('case-menu').tap()
    await settled(page)
    await shot(page, F, '04-menu-sprawy', 'Menu „…” przy zadaniu „Zadzwonić do banku w sprawie karty” (1 dotknięcie): pozycje w extra.', 1, { pozycje: await roleItems(page), przycisk: await boxOf(r.getByTestId('case-menu')) })
    await page.getByTestId('case-menu-list').tap()
    await settled(page)
    await shot(page, F, '05-menu-przenies-na-liste', 'Po dotknięciu „Przenieś na listę›” w menu sprawy (2 dotknięcia): podmenu list.', 2, { pozycje: await roleItems(page) })
    const item = page.getByRole('menuitem', { name: /Dziś/ }).first()
    await item.tap()
    await settled(page)
    await shot(page, F, '05b-po-przeniesieniu-na-dzis', 'Po wybraniu „Dziś” w podmenu (3 dotknięcia od otwarcia menu, 4 od „Sprawy”): gdzie jest zadanie „Zadzwonić do banku”, komunikat.', 3, { listaWiersza: await row('Zadzwonić do banku').getAttribute('data-list') })
  })
  await step('H4 zaplanuj', async () => {
    const r = row('Odpowiedzieć na wiadomość')
    await r.getByTestId('case-plan-open').tap()
    await settled(page)
    await shot(page, F, '06-zaplanuj', 'Dotknięcie „Zaplanuj…” przy zadaniu „Odpowiedzieć na wiadomość od sąsiadki” (1 dotknięcie): inline formularz „Dzień/od/do/Postaw na osi” pod wierszem (zamiana zadania w blok).', 1, { formularz: await boxOf(page.getByTestId('case-plan-form')), zapisz: await boxOf(page.getByTestId('case-plan-save')), przyciski: await r.evaluate((el) => [...el.querySelectorAll('button, select, input')].map((e) => ({ tekst: (e.textContent ?? '').trim().slice(0, 40), testId: e.getAttribute('data-testid') ?? '', box: (({ x, y, width, height }) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(width), h: Math.round(height) }))(e.getBoundingClientRect()) }))) })
  })
  await step('H4b postaw na osi', async () => {
    await page.getByTestId('case-plan-save').tap()
    await settled(page)
    await synced(page)
    await shot(page, F, '06b-po-postaw-na-osi', 'Po dotknięciu „Postaw na osi” (2 dotknięcia od „Zaplanuj…”): co się stało z formularzem i zadaniem; komunikat.', 2, {})
  })
  await step('H5 usuń', async () => {
    const r = row('Wynieść stare gazety')
    await r.scrollIntoViewIfNeeded()
    await r.getByTestId('case-menu').tap()
    await settled(page)
    const del = page.getByRole('menuitem', { name: /Usuń/ }).first()
    await shot(page, F, '07-menu-przed-usunieciem', 'Menu „…” przy zadaniu „Wynieść stare gazety” (1 dotknięcie): szukanie pozycji „Usuń”.', 1, { pozycje: await roleItems(page), usunMa: await del.count() })
    if (await del.count()) {
      await del.tap()
      await settled(page)
      await shot(page, F, '08-po-usunieciu', 'Po wybraniu „Usuń” (2 dotknięcia): czy jest pytanie, czy dymek „Cofnij”.', 2, { pytanie: await page.getByTestId('delete-ask').count(), wierszeGazety: await page.getByTestId('case-row').filter({ hasText: 'Wynieść stare gazety' }).count() })
      if (await page.getByTestId('delete-ask-yes').count()) {
        await page.getByTestId('delete-ask-yes').tap()
        await settled(page)
        await shot(page, F, '09-po-potwierdzeniu-usuniecia', 'Po potwierdzeniu usunięcia (3 dotknięcia).', 3, { wierszeGazety: await page.getByTestId('case-row').filter({ hasText: 'Wynieść stare gazety' }).count() })
      }
    }
  })
})

test('I: „Potwierdź (N)” minionych bloków', async ({ page }) => {
  const F = 'I Potwierdź'
  page.setDefaultTimeout(6000)
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await resetIds(page)
  await step('I1 potwierdź', async () => {
    const btn = page.getByTestId('confirm-past')
    const b = await boxOf(btn)
    await shot(page, F, '01-przed', `Wiersz budżetu: „Potwierdź (3)” (pole ${b!.w}×${b!.h}) i „▸” obok; przed dotknięciem.`, 0, { potwierdz: b, wiecej: await boxOf(page.getByTestId('confirm-past-more')), ...(await bands(page)) })
    await btn.tap()
    await settled(page)
    await synced(page)
    await shot(page, F, '02-po-potwierdz', 'Po dotknięciu „Potwierdź (3)” (1 dotknięcie od „Dziś”): co się zmieniło – bloki, napis, dymek (czy „Cofnij”).', 1, { tekst: await page.getByTestId('confirm-past-box').count() ? await page.getByTestId('confirm-past-box').textContent() : null })
  })
  await step('I2 rozwiń', async () => {
    const more = page.getByTestId('confirm-past-more')
    if (await more.count()) {
      await more.tap()
      await settled(page)
      await shot(page, F, '03-po-rozwiniecie', 'Po dotknięciu „▸” przy „Potwierdź” (2 dotknięcia): rozwinięte opcje.', 2, { pozycje: await roleItems(page) })
    }
  })
})
