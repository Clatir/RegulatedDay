// Paczka F (D989–D992, D994–D996): telefon, reszta miejsca – Kalendarz, „Więcej”, check-in, rytuał, „Zaplanuj”, karta bloku trwającego, koszt w „3 dni”.
// iPhone 13 (390×844, bezpieczne obszary 47/34 w Chromium), dane „rich” z `przegladPhone.ts`. Pomiary z tolerancją kilku px; bez CDP poza `openPhone` (Chromium).
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addDays } from '../../src/shared/time/zone'
import { closePhones, foldMorning, go, openPhone, type OpenOpts } from './przegladPhone'

test.afterEach(closePhones)

const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
type Box = { x: number; y: number; w: number; h: number; bottom: number; right: number }
const box = (page: Page, id: string, n = 0): Promise<Box> =>
  page.evaluate(
    ([testId, i]) => {
      const e = document.querySelectorAll(`[data-testid="${testId}"]`)[i as number]!
      const r = e.getBoundingClientRect()
      return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right }
    },
    [id, n] as const
  )
const navTop = async (page: Page): Promise<number> => (await box(page, 'phone-nav-panel')).y

/** Tekst 100 / 115 / 130 % z „Więcej → Telefon i synchronizacja” (jak `day-panels.spec.ts`). */
async function textSize(page: Page, label: string): Promise<void> {
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: label }).click()
}

// ---------------------------------------------------------------- D989 Kalendarz
test('Kalendarz: lista dzisiejszego dnia rozwinięta po wejściu; dotknięcie dnia nie przewija ekranu (D989)', async ({ page }) => {
  const { today } = await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'more')
  await page.getByTestId('phone-more-calendar').click()
  await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true')
  const peek = page.getByTestId('day-peek')
  await expect(peek).toBeVisible()
  await expect(peek).toHaveAttribute('data-date', today)
  const nav = await navTop(page)
  const title0 = await box(page, 'month-title')
  const peek0 = await box(page, 'day-peek')
  const prev0 = await box(page, 'month-prev')
  console.log('POMIAR kalendarz', JSON.stringify({ nav, title0, peek0 }))
  expect(peek0.y).toBeGreaterThan(0)
  expect(peek0.y).toBeLessThan(nav)
  // Dotknięcie innego dnia: lista się zmienia, nazwa miesiąca i „‹ ›” zostają na miejscu.
  const other = addDays(today, 2)
  await page.getByTestId(`day-${other}`).click()
  await expect(page.getByTestId('day-peek')).toHaveAttribute('data-date', other)
  await settle(page)
  const title1 = await box(page, 'month-title')
  expect(Math.abs(title1.y - title0.y)).toBeLessThanOrEqual(1)
  expect(Math.abs((await box(page, 'month-prev')).y - prev0.y)).toBeLessThanOrEqual(1)
  expect(title1.y).toBeGreaterThan(0)
  const scrolled = await page.evaluate(() => {
    for (let e: HTMLElement | null = document.querySelector('[data-testid="calendar"]'); e; e = e.parentElement) if (e.scrollTop > 0) return e.scrollTop
    return 0
  })
  expect(scrolled).toBe(0)
})

// ---------------------------------------------------------------- D990 „Więcej”
for (const density of ['dense', 'normal'] as const) {
  test(`„Więcej” (${density}): tytuł u góry, lista dosunięta do dołu nad belkę (D990)`, async ({ page }) => {
    await openPhone(page, { hour: 10.5, density })
    await foldMorning(page)
    await go(page, 'more')
    await settle(page)
    const nav = await navTop(page)
    const content = await box(page, 'phone-content')
    const title = await box(page, 'more-title')
    const first = await box(page, 'phone-more-calendar')
    const last = await box(page, 'phone-more-phone')
    console.log('POMIAR wiecej', density, JSON.stringify({ nav, contentY: content.y, title, first, lastBottom: last.bottom }))
    expect(title.y).toBeLessThan(content.y + 40)
    expect(title.bottom).toBeLessThan(first.y)
    // Lista przy belce: ostatnia pozycja kończy się przy jej górnej krawędzi, pierwsza leży daleko od góry treści (osiem pozycji po 44 px od dołu).
    expect(nav - last.bottom).toBeGreaterThanOrEqual(-1)
    expect(nav - last.bottom).toBeLessThanOrEqual(6)
    expect(first.y - content.y).toBeGreaterThan(250)
  })
}

test('„Więcej” przy tekście 130 %: lista dłuższa niż ekran – zwykłe przewijanie od góry, nic nie ucięte (D990)', async ({ page }) => {
  await openPhone(page, { hour: 10.5, viewport: { width: 390, height: 520 } })
  await foldMorning(page)
  await textSize(page, '130 %')
  await go(page, 'more')
  await settle(page)
  const m = await page.evaluate(() => {
    const s = document.querySelector('[data-testid="phone-more"]') as HTMLElement
    return { scrollH: s.scrollHeight, clientH: s.clientHeight, top: s.scrollTop }
  })
  console.log('POMIAR wiecej-130', JSON.stringify(m))
  expect(m.scrollH).toBeGreaterThan(m.clientH)
  // Od góry: tytuł i pierwsza pozycja widoczne (nie ucięte nad ekranem).
  const content = await box(page, 'phone-content')
  expect((await box(page, 'more-title')).y).toBeGreaterThanOrEqual(content.y - 1)
  expect((await box(page, 'phone-more-calendar')).y).toBeGreaterThanOrEqual(content.y - 1)
  // Do dołu: ostatnia pozycja się dosuwa nad belkę.
  await page.evaluate(() => ((document.querySelector('[data-testid="phone-more"]') as HTMLElement).scrollTop = 99999))
  await settle(page)
  const nav = await navTop(page)
  expect((await box(page, 'phone-more-phone')).bottom).toBeLessThanOrEqual(nav + 1)
  expect((await box(page, 'phone-more-phone')).bottom).toBeGreaterThanOrEqual(nav - 6)
})

// ---------------------------------------------------------------- D991 check-in
for (const density of ['dense', 'normal'] as const) {
  test(`Check-in (${density}): jedno pytanie = jeden wiersz, wiersz check-inu z pytaniami na jednym ekranie (D991, D1108)`, async ({ page }) => {
    await openPhone(page, { hour: 10.5, density })
    await expect(page.getByTestId('checkin')).toBeVisible()
    // D1108: „pytania ▸” unfolds the questions under the row; „Zatwierdź” of the list stays at the bottom of the screen.
    await page.getByTestId('checkin-unfold').click()
    await settle(page)
    const nav = await navTop(page)
    const ci = await box(page, 'checkin')
    const foot = await box(page, 'morning-foot')
    const skip = await box(page, 'checkin-skip')
    const rows: { name: Box; group: Box; radios: number[] }[] = []
    for (let i = 0; i < 8; i++) {
      const group = await box(page, `checkin-${i}`)
      const name = await box(page, `checkin-name-${i}`)
      const radios = await page.evaluate((id) => [...document.querySelectorAll(`[data-testid="${id}"] [role="radio"]`)].map((e) => Math.round(e.getBoundingClientRect().y)), `checkin-${i}`)
      rows.push({ name, group, radios })
    }
    console.log('POMIAR checkin', density, JSON.stringify({ nav, krokY: ci.y, krokH: ci.h, krokDol: ci.bottom, stopkaY: foot.y, stopkaDol: foot.bottom, pominDol: skip.bottom, wiersz0: rows[0]!.group.h, wiersz1: rows[1]!.group.h }))
    for (const [i, r] of rows.entries()) {
      // Odpowiedzi w rzędzie: trzy przyciski na jednej wysokości, wiersz nie wyższy niż przycisk (44) z zapasem.
      expect(r.radios, `pytanie ${i}`).toHaveLength(3)
      expect(new Set(r.radios).size, `pytanie ${i}: odpowiedzi w jednym rzędzie`).toBe(1)
      expect(r.group.h, `pytanie ${i}`).toBeLessThanOrEqual(48)
      expect(r.group.w, `pytanie ${i}`).toBeLessThanOrEqual(220)
    }
    // „Zatwierdź” stoi nad belką, a cały wiersz z pytaniami jest niższy niż ekran nad nim (było 1234 px, „Zapisz” 1400 px niżej).
    expect(foot.bottom).toBeLessThanOrEqual(nav + 1)
    expect(skip.bottom).toBeLessThanOrEqual(ci.bottom)
    expect(ci.h).toBeLessThan(600)
    await page.evaluate(() => document.querySelector('[data-testid="checkin"]')!.scrollIntoView({ block: 'start' }))
    await settle(page)
    expect((await box(page, 'checkin-skip')).bottom).toBeLessThanOrEqual((await box(page, 'morning-foot')).y)
  })
}

// ---------------------------------------------------------------- D992 rytuał
test('Rytuał: „Zamknij dzień · N do potwierdzenia” przyklejone u dołu nad belką, reszta karty przewija się pod nim (D992)', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 22 })
  const FOLDER = 'Dokumenty/Regulated Day'
  const item = Array.from(srv.drive.items.values()).find((i) => i.name === 'rd.json' && i.data)!
  const rd = JSON.parse(new TextDecoder().decode(item.data!)) as Record<string, unknown>
  srv.drive.put(`${FOLDER}/rd.json`, JSON.stringify({ ...rd, ritualFrom: addDays(today, -6), gameFrom: addDays(today, -6) }, null, 2))
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0')
  await go(page, 'today')
  await expect(page.getByTestId('ritual')).toHaveCount(1)
  // D1063: the card unfolded – long, so its bar of the close sticks over the menu.
  await page.getByTestId('ritual-unfold').click()
  const scrollTo = (js: string) => page.evaluate((code) => new Function('s', 'r', code)(document.querySelector('[data-testid="day-scroll"]'), document.querySelector('[data-testid="ritual"]')), js)
  // Początek karty przy górze widoku: koniec karty jest daleko niżej, pasek zamknięcia stoi przy belce.
  await scrollTo('s.scrollTop += r.getBoundingClientRect().top - s.getBoundingClientRect().top - 8')
  await settle(page)
  const nav = await navTop(page)
  const close = await box(page, 'ritual-close')
  const card = await box(page, 'ritual')
  const text = (await page.getByTestId('ritual-close').textContent()) ?? ''
  console.log('POMIAR rytual', JSON.stringify({ nav, kartaY: card.y, kartaDol: card.bottom, zamknijY: close.y, zamknijDol: close.bottom, text }))
  expect(card.bottom).toBeGreaterThan(nav + 20)
  expect(close.bottom).toBeLessThanOrEqual(nav + 1)
  expect(close.bottom).toBeGreaterThanOrEqual(nav - 20)
  // D1066: no count of the rows – they go as written, the card says so; D1097: the count is of the blocks taken by their plan.
  expect(text).toMatch(/^Zamknij dzień · \d+ według planu$/)
  // Dotknięcie trafia w przycisk, nie w to, co pod nim.
  const hit = await page.evaluate(([x, y]) => (document.elementFromPoint(x!, y!) as HTMLElement | null)?.closest('[data-testid]')?.getAttribute('data-testid'), [close.x + close.w / 2, close.y + close.h / 2] as const)
  expect(hit).toBe('ritual-close')
  // Koniec karty: przycisk zostaje na swoim miejscu na końcu i nadal nad belką.
  await scrollTo('s.scrollTop += r.getBoundingClientRect().bottom - s.getBoundingClientRect().bottom + 40')
  await settle(page)
  const end = await box(page, 'ritual-close')
  expect(end.bottom).toBeLessThanOrEqual((await navTop(page)) + 1)
})

// ---------------------------------------------------------------- D994 „Zaplanuj”
test('„Sprawy”: „Zaplanuj” otwiera arkusz od dołu, nigdy pod belką (D994)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'requests')
  // Ostatnia sprawa listy – tam formularz w wierszu lądował pod belką.
  const open = page.locator('[data-testid="case-plan-open"]:visible').last()
  expect(await page.locator('[data-testid="case-plan-open"]:visible').count()).toBeGreaterThan(3)
  await open.scrollIntoViewIfNeeded()
  await open.click()
  const sheet = page.getByTestId('case-plan-sheet')
  await expect(sheet).toBeVisible()
  await expect(sheet).toHaveAttribute('data-sheet', 'sheet')
  await settle(page)
  const s = await box(page, 'case-plan-sheet')
  const save = await box(page, 'case-plan-save')
  console.log('POMIAR zaplanuj', JSON.stringify({ sheet: s, save }))
  // Arkusz przy dolnej krawędzi ekranu, przycisk w całości na ekranie, nad paskiem „do domu” i trafialny. Pasek to env(safe-area-inset-bottom)
  // tej przeglądarki (Chromium z iPhone 13 – 34 px, WebKit na macOS – 0, T5330): przycisk stoi nad nim, z odstępem wiersza przycisków (10 px).
  const inset = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.cssText = 'position:fixed;bottom:0;height:env(safe-area-inset-bottom, 0px)'
    document.body.append(probe)
    const h = probe.getBoundingClientRect().height
    probe.remove()
    return h
  })
  expect(s.bottom).toBeGreaterThanOrEqual(844 - 1)
  expect(save.bottom).toBeLessThanOrEqual(s.bottom - Math.max(inset, 10) + 2)
  expect(save.y).toBeGreaterThan(0)
  const hit = await page.evaluate(([x, y]) => (document.elementFromPoint(x!, y!) as HTMLElement | null)?.closest('[data-testid]')?.getAttribute('data-testid'), [save.x + save.w / 2, save.y + save.h / 2] as const)
  expect(hit).toBe('case-plan-save')
  await page.getByTestId('case-plan-cancel').click()
  await expect(sheet).toHaveCount(0)
})

// ---------------------------------------------------------------- D995 karta bloku trwającego dłużej
test('Blok trwa dłużej: „Przesuń resztę +60 min” mieści się w przycisku i na ekranie (D995)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await page.getByTestId('block-r3').click()
  await expect(page.getByTestId('phone-block-panel')).toBeVisible()
  await page.getByTestId('block-timer-start').click()
  for (let i = 0; i < 3 && (await page.getByTestId('phone-sheet-close').count()); i++) {
    await page.getByTestId('phone-sheet-close').first().click()
    await settle(page)
  }
  const line = page.getByTestId('overrun-line')
  await expect(line).toBeVisible()
  const act = page.getByTestId('overrun-line-act')
  await expect(act).toHaveText('Przesuń resztę +60 min')
  const m = await page.evaluate(() => {
    const a = document.querySelector('[data-testid="overrun-line-act"]') as HTMLElement
    const l = document.querySelector('[data-testid="overrun-line"]') as HTMLElement
    const ra = a.getBoundingClientRect()
    const rl = l.getBoundingClientRect()
    return { aRight: ra.right, aLeft: ra.left, aBottom: ra.bottom, lRight: rl.right, lBottom: rl.bottom, textCut: a.scrollWidth > a.clientWidth + 1, vw: window.innerWidth }
  })
  console.log('POMIAR przesun', JSON.stringify(m))
  expect(m.textCut).toBe(false)
  expect(m.aRight).toBeLessThanOrEqual(m.vw)
  expect(m.aRight).toBeLessThanOrEqual(m.lRight + 0.5)
  expect(m.aBottom).toBeLessThanOrEqual(m.lBottom + 0.5)
  expect(m.lRight).toBeLessThanOrEqual(m.vw)
})

// ---------------------------------------------------------------- D996 „3 dni”: słupki zamiast ucinanych liczb
async function costLabels(page: Page): Promise<{ id: string; place: string | null; cut: boolean; tileW: number; labelRight: number; tileRight: number }[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-testid^="week-block-"][data-testid$="-cost"]')].filter((e) => e.dataset.place !== 'hover').map((e) => {
      const tile = e.closest('[data-tile-id]') as HTMLElement
      const r = e.getBoundingClientRect()
      const t = tile.getBoundingClientRect()
      return { id: e.dataset.testid!, place: e.getAttribute('data-place'), cut: e.scrollWidth > e.clientWidth + 1 || r.left < t.left - 0.5 || r.right > t.right + 0.5, tileW: Math.round(t.width), labelRight: r.right, tileRight: t.right }
    })
  )
}
for (const size of ['100 %', '130 %'] as const) {
  test(`„Tydzień · 3 dni” (${size}): liczby kosztu nie są ucięte – gdzie się nie mieszczą, stoją słupki pul (D996)`, async ({ page }) => {
    const opts: OpenOpts = { hour: 10.5 }
    await openPhone(page, opts)
    await foldMorning(page)
    if (size !== '100 %') await textSize(page, size)
    await go(page, 'week')
    await page.getByTestId('week-mode-3days').click()
    await expect(page.getByTestId('week-mode-3days')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('[data-testid^="week-block-"]').first()).toBeVisible()
    await settle(page)
    const labels = await costLabels(page)
    console.log('POMIAR 3dni', size, JSON.stringify(labels))
    expect(labels.length).toBeGreaterThan(0)
    for (const l of labels) expect(l.cut, `${l.id} (${l.place}, kafelek ${l.tileW} px)`).toBe(false)
    if (size === '130 %') expect(labels.some((l) => l.place === 'bars'), 'przy 130 % część kafelków ma słupki').toBe(true)
    for (const l of labels.filter((x) => x.place === 'bars')) {
      const bars = await page.evaluate((id) => document.querySelectorAll(`[data-testid="${id}"] [data-pool]`).length, l.id)
      expect(bars).toBe(4)
    }
  })
}

// ---------------------------------------------------------------- D993 pasek „Teraz”
type Line = { line: Box; open: Box; main: Box; openNeed: number; labelNeed: number; labelCut: boolean; mainPad: number }
/** The widths of the folded bar: the row, „Bez bloku ▾” with what it needs (its children, gaps, paddings), „Start: …” with its label. */
const lineBoxes = (page: Page): Promise<Line> =>
  page.evaluate(() => {
    const rect = (e: Element) => {
      const r = e.getBoundingClientRect()
      return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right }
    }
    const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement
    const open = q('bar-phone-open')
    const main = q('bar-phone-main')
    const label = main.querySelector('span') as HTMLElement
    const cs = getComputedStyle(open)
    const kids = [...open.children] as HTMLElement[]
    // The natural width of the children: the words span is cut (`truncate`), its `scrollWidth` is what it needs.
    const need = kids.reduce((sum, k) => sum + Math.max(k.scrollWidth, k.getBoundingClientRect().width), 0)
    const gaps = (kids.length - 1) * parseFloat(cs.columnGap || '0')
    const mcs = getComputedStyle(main)
    return {
      line: rect(q('bar-phone-line')),
      open: rect(open),
      main: rect(main),
      openNeed: need + gaps + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight),
      labelNeed: label.scrollWidth,
      labelCut: label.scrollWidth > label.clientWidth + 1,
      mainPad: parseFloat(mcs.paddingLeft) + parseFloat(mcs.paddingRight) + parseFloat(mcs.borderLeftWidth) + parseFloat(mcs.borderRightWidth)
    }
  })
/** The words of the two controls set by hand (the layout does not depend on whose they are): React keeps the text it drew. */
const sayInLine = (page: Page, words: { open?: string; main?: string }) =>
  page.evaluate((w) => {
    const set = (id: string, text: string | undefined, inner: string) => {
      if (text == null) return
      const el = document.querySelector(`[data-testid="${id}"]`) as HTMLElement
      ;(inner ? (el.querySelector(inner) as HTMLElement) : el).textContent = text
    }
    set('bar-phone-text', w.open, '')
    set('bar-phone-main', w.main, 'span')
  }, words)
async function startLine(page: Page): Promise<void> {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await expect(page.getByTestId('bar-phone-main')).toHaveAttribute('data-main', 'start')
  await expect(page.getByTestId('bar-phone-text')).toHaveText('Bez bloku')
  await settle(page)
}

test('Pasek „Teraz”: „Bez bloku ▾” ma szerokość swoich słów, nazwa „Start: …” dostaje resztę wiersza (D993)', async ({ page }) => {
  await startLine(page)
  const m = await lineBoxes(page)
  console.log('POMIAR pasek', JSON.stringify({ line: m.line.w, open: m.open.w, openNeed: m.openNeed, main: m.main.w, labelNeed: m.labelNeed, labelCut: m.labelCut }))
  // The word's button has a growth of 1 against the name's 100: a pixel or two of the room left, not the half of it.
  expect(m.open.w).toBeLessThanOrEqual(m.openNeed + 5)
  expect(m.main.w).toBeGreaterThanOrEqual(m.line.w * 0.6)
  expect(m.main.right).toBeLessThanOrEqual(m.line.right + 0.5)
  expect(m.main.x).toBeGreaterThanOrEqual(m.open.right - 0.5)
})

test('Pasek „Teraz”: krótka nazwa – przycisk „Start: …” ma szerokość swojego napisu, reszta wiersza zostaje „Bez bloku ▾” (D993)', async ({ page }) => {
  await startLine(page)
  await sayInLine(page, { main: 'Start: Mail' })
  await settle(page)
  const m = await lineBoxes(page)
  console.log('POMIAR pasek krotki', JSON.stringify({ line: m.line.w, open: m.open.w, main: m.main.w, labelNeed: m.labelNeed }))
  expect(m.labelCut).toBe(false)
  expect(m.main.w).toBeLessThanOrEqual(m.labelNeed + m.mainPad + 1)
  // The empty part of the row opens the bar, as before: it belongs to „Bez bloku ▾”.
  expect(m.open.right).toBeGreaterThanOrEqual(m.main.x - 8)
  expect(m.open.w).toBeGreaterThan(m.openNeed + 40)
})

test('Pasek „Teraz”: długa nazwa – ucięta wielokropkiem w granicach wiersza; długie słowa po lewej ustępują, przycisk nie wychodzi poza wiersz, także przy 130 % (D993)', async ({ page }) => {
  await startLine(page)
  await sayInLine(page, { main: 'Start: Analiza raportu kwartalnego z całego roku i jeszcze trochę' })
  await settle(page)
  const long = await lineBoxes(page)
  expect(long.labelCut).toBe(true)
  expect(long.main.right).toBeLessThanOrEqual(long.line.right + 0.5)
  await textSize(page, '130 %')
  await go(page, 'today')
  await settle(page)
  await sayInLine(page, { open: '⚠ Zaloguj się, żeby zsynchronizować dzień z komputerem', main: 'Start: Analiza raportu kwartalnego' })
  await settle(page)
  const big = await lineBoxes(page)
  console.log('POMIAR pasek 130', JSON.stringify({ line: big.line.w, open: big.open.w, main: big.main.w }))
  expect(big.main.right).toBeLessThanOrEqual(big.line.right + 0.5)
  expect(big.open.right).toBeLessThanOrEqual(big.main.x + 0.5)
  expect(big.main.w).toBeGreaterThanOrEqual(30)
})
