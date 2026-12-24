// Przegląd intuicyjności, telefon: każdy ekran w stanie codziennym z pomiarem pasów (grupa zrzutów „tel-ekrany”).
// Poza CI – tylko z RD_PRZEGLAD. Pomocniki pomiarów są lokalne (wspólnych nie zmieniamy).
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PRZEGLAD, mergeRows, shot } from '../e2e/przegladShot'
import { addDays } from '../../src/shared/time/zone'
import { bands, closePhones, foldMorning, go, openPhone } from './przegladPhone'

test.skip(!PRZEGLAD, 'przegląd intuicyjności – tylko z RD_PRZEGLAD')
test.afterEach(closePhones)

const GROUP = 'tel-ekrany'
const index: { file: string; screen: string; opis: string; nums: string }[] = []

test.afterAll(() => {
  const dir = join(PRZEGLAD, GROUP)
  mkdirSync(dir, { recursive: true })
  const rows = mergeRows(join(dir, '_index.json'), index, (r) => r.file).sort((a, b) => a.file.localeCompare(b.file))
  const md = ['# tel-ekrany – zrzuty ekranów telefonu (iPhone 13: 390×844, bezpieczne obszary 47/34, dane „rich”)', '', 'Każdy zrzut ma obok JSON (pas `bands`, kontrolki z polem dotyku `hitW`/`hitH`, ucięte teksty, kontrast).', '', '| plik | ekran | opis | najważniejsze liczby |', '|---|---|---|---|', ...rows.map((r) => `| ${r.file}.png | ${r.screen} | ${r.opis.replace(/\|/g, '/')} | ${r.nums.replace(/\|/g, '/')} |`), ''].join('\n')
  writeFileSync(join(dir, 'INDEX.md'), md)
})

type Rec = Record<string, unknown>

/** Pomiar układu ekranu: dolne menu, obszar treści, wiersze treści (selektor `rows`) w widocznym obszarze. */
async function layout(page: Page, rows?: string, scroller?: string): Promise<Rec> {
  return page.evaluate(
    ([rowSel, scrollSel]) => {
      const r = (el: Element | null) => (el ? el.getBoundingClientRect() : null)
      const nav = r(document.querySelector('[data-testid="phone-nav-panel"]') ?? document.querySelector('[data-testid="phone-nav-away"]'))
      const navTop = nav ? Math.round(nav.top) : window.innerHeight
      const content = r(document.querySelector('[data-testid="phone-content"]'))
      const out: Rec = { viewportH: window.innerHeight, navTop, navH: nav ? Math.round(nav.height) : 0, contentTop: content ? Math.round(content.top) : 0, contentBottom: content ? Math.round(content.bottom) : 0 }
      if (scrollSel) {
        const s = document.querySelector(scrollSel) as HTMLElement | null
        if (s) {
          const b = s.getBoundingClientRect()
          Object.assign(out, { scrollerTop: Math.round(b.top), scrollerH: Math.round(b.height), scrollTop: Math.round(s.scrollTop), scrollMax: Math.round(s.scrollHeight - s.clientHeight) })
        }
      }
      if (rowSel) {
        const list = [...document.querySelectorAll(rowSel)].map((e) => e.getBoundingClientRect()).filter((b) => b.height > 0)
        const vis = list.filter((b) => b.top >= (content?.top ?? 0) - 1 && b.bottom <= navTop + 1)
        Object.assign(out, {
          rowsTotal: list.length,
          rowsVisible: vis.length,
          rowH: list[0] ? Math.round(list[0].height) : null,
          firstRowY: list[0] ? Math.round(list[0].top) : null,
          rowYs: vis.slice(0, 20).map((b) => Math.round(b.top)),
          lastVisibleBottom: vis.length ? Math.round(vis[vis.length - 1]!.bottom) : null
        })
        if (vis.length) out.emptyBelowLastRow = navTop - Math.round(vis[vis.length - 1]!.bottom)
      }
      return out
    },
    [rows ?? '', scroller ?? '']
  )
}

let seq = 0
async function S(page: Page, name: string, screen: string, opis: string, nums: Rec = {}, key?: string): Promise<void> {
  const file = name
  const extra = { ...(await bands(page)), ...nums }
  await shot(page, GROUP, file, opis, extra)
  const short = Object.entries(nums)
    .filter(([, v]) => v !== null && v !== undefined && typeof v !== 'object')
    .map(([k, v]) => `${k}=${String(v)}`)
    .join(', ')
  index.push({ file, screen, opis, nums: short })
  seq++
  void key
}

const flat = (o: Rec): Rec => o

async function todayMetrics(page: Page): Promise<Rec> {
  const base = await layout(page, undefined, '[data-testid="day-scroll"]')
  const more = await page.evaluate(() => {
    const r = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect() ?? null
    const axis = r('timeline-axis')
    const nav = (document.querySelector('[data-testid="phone-nav-panel"]') ?? document.querySelector('[data-testid="phone-nav-away"]'))!.getBoundingClientRect()
    const content = r('phone-content')!
    const hoursEl = document.querySelector('[data-testid="timeline-hours"]') as HTMLElement | null
    const labels = hoursEl ? (hoursEl.innerText || '').split('\n').map((x) => x.trim()).filter(Boolean) : []
    const pxPerHour = axis && labels.length ? axis.height / labels.length : null
    const visTop = Math.max(axis?.top ?? 0, content.top)
    const visBottom = Math.min(axis?.bottom ?? 0, nav.top)
    const visH = axis ? Math.max(0, visBottom - visTop) : 0
    const blocks = [...document.querySelectorAll('[data-testid]')].filter((e) => /^block-[a-z]+\d+$/.test(e.getAttribute('data-testid')!)).map((e) => e.getBoundingClientRect())
    const blocksVisible = blocks.filter((b) => b.bottom > visTop && b.top < visBottom).length
    return {
      axisTopY: axis ? Math.round(axis.top) : null,
      aboveAxisPx: axis ? Math.round(axis.top - content.top) : null,
      axisVisibleH: Math.round(visH),
      hourLabels: labels.length,
      pxPerHour: pxPerHour ? Math.round(pxPerHour * 10) / 10 : null,
      hoursVisible: pxPerHour ? Math.round((visH / pxPerHour) * 10) / 10 : null,
      blocksTotal: blocks.length,
      blocksVisible,
      navPanelH: Math.round(nav.height),
      contentH: Math.round(content.height),
      firstHourLabel: labels[0] ?? null,
      lastHourLabel: labels[labels.length - 1] ?? null
    }
  })
  return { ...flat(base), ...more }
}

async function scrollDay(page: Page, where: 'start' | 'now' | 'end'): Promise<void> {
  await page.evaluate((w) => {
    const s = document.querySelector('[data-testid="day-scroll"]') as HTMLElement
    const now = document.querySelector('[data-testid="marker-teraz"]')
    if (w === 'start') s.scrollTop = 0
    else if (w === 'end') s.scrollTop = s.scrollHeight
    else if (now) s.scrollTop += now.getBoundingClientRect().top - s.getBoundingClientRect().top - s.clientHeight / 2
  }, where)
  await page.waitForTimeout(0)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}

/** Pomiar każdego przycisku dolnego menu: x, szerokość, środek; środek „+” względem środka ekranu. */
async function navMetrics(page: Page): Promise<Rec> {
  return page.evaluate(() => {
    const vw = window.innerWidth
    const out: Rec = {}
    const btns: Record<string, unknown> = {}
    for (const id of ['today', 'week', 'quick', 'requests', 'search', 'more']) {
      const el = document.querySelector(`[data-testid="phone-nav-${id}"]`)
      if (!el) continue
      const b = el.getBoundingClientRect()
      btns[id] = { x: Math.round(b.x * 10) / 10, w: Math.round(b.width * 10) / 10, centerX: Math.round((b.x + b.width / 2) * 10) / 10, y: Math.round(b.y), h: Math.round(b.height) }
    }
    const q = document.querySelector('[data-testid="phone-nav-quick"] > span')?.getBoundingClientRect()
    const panel = document.querySelector('[data-testid="phone-nav-panel"]')?.getBoundingClientRect()
    Object.assign(out, { viewportW: vw, buttons: btns, plusCircle: q ? { x: Math.round(q.x * 10) / 10, w: Math.round(q.width), h: Math.round(q.height), centerX: Math.round((q.x + q.width / 2) * 10) / 10 } : null, screenCenterX: vw / 2, plusOffsetFromScreenCenter: q ? Math.round((q.x + q.width / 2 - vw / 2) * 10) / 10 : null, navPanel: panel ? { y: Math.round(panel.y), h: Math.round(panel.height) } : null })
    return out
  })
}

const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

test('Dziś (Gęsta): góra rozwinięta i schowana, przewinięcia, menu', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await S(page, '01-dzis-plan-poranny', 'Dziś', 'Start ekranu „Dziś”: plan poranny rozwinięty (czeka check-in), zasłania cały ekran. Bez żadnych kroków po zalogowaniu.', await todayMetrics(page))
  await foldMorning(page)
  await settle(page)
  await S(page, '02-dzis-gora-rozwinieta', 'Dziś', 'Dziś po zwinięciu planu porannego (▸ w jego nagłówku); góra ekranu (pasek „Teraz” i ⌃ w wierszu daty) rozwinięta, początek dnia.', await todayMetrics(page))
  await page.getByTestId('phone-top-hide').click()
  await expect(page.getByTestId('phone-top-show')).toBeVisible()
  await settle(page)
  await S(page, '03-dzis-gora-schowana', 'Dziś', 'Dziś po dotknięciu ⌃ „Schowaj górę ekranu” w wierszu daty: pasek „Teraz” i synchronizacja schowane, początek dnia.', await todayMetrics(page))
  await scrollDay(page, 'now')
  await S(page, '04-dzis-teraz-gora-schowana', 'Dziś', 'Dziś, góra schowana, oś przewinięta na „teraz” (10:30).', await todayMetrics(page))
  await scrollDay(page, 'end')
  await S(page, '05-dzis-koniec-dnia', 'Dziś', 'Dziś, góra schowana, przewinięte na koniec dnia (do końca strony).', await todayMetrics(page))
  await scrollDay(page, 'start')
  await page.getByTestId('phone-top-show').click()
  await expect(page.getByTestId('phone-top-hide')).toBeVisible()
  await settle(page)
  await scrollDay(page, 'now')
  await S(page, '06-dzis-teraz-gora-rozwinieta', 'Dziś', 'Dziś po dotknięciu ⌄ (góra wróciła), oś przewinięta na „teraz”.', await todayMetrics(page))
  await scrollDay(page, 'end')
  await S(page, '07-dzis-koniec-gora-rozwinieta', 'Dziś', 'Dziś, góra rozwinięta, przewinięte na koniec dnia.', await todayMetrics(page))
  await scrollDay(page, 'start')
  // z góry: pas pul i wiersz budżetu z bliska
  const clipTop = await page.getByTestId('day-head').boundingBox()
  void clipTop
  await page.screenshot({ path: join(PRZEGLAD, GROUP, '08-dzis-gora-z-bliska.png'), clip: { x: 0, y: 40, width: 390, height: 260 } })
  // schowane menu
  await page.getByTestId('phone-nav-hide').click()
  await expect(page.getByTestId('phone-nav-show')).toBeVisible()
  await settle(page)
  await S(page, '09-dzis-menu-schowane', 'Dziś', 'Dziś po dotknięciu kreski ⌄ (phone-nav-hide) nad dolnym menu: menu schowane, okrągły przycisk w prawym dolnym rogu.', { ...(await todayMetrics(page)), showBtn: await page.getByTestId('phone-nav-show').boundingBox() })
  await page.getByTestId('phone-top-hide').click()
  await settle(page)
  await scrollDay(page, 'now')
  await S(page, '10-dzis-gora-i-menu-schowane', 'Dziś', 'Dziś z górą i menu schowanymi (maksimum miejsca na oś), na „teraz”.', await todayMetrics(page))
  await page.getByTestId('phone-nav-show').click()
  await expect(page.getByTestId('phone-nav')).toBeVisible()
  await page.getByTestId('phone-top-show').click()
  await settle(page)
  await scrollDay(page, 'start')
  // dolne menu z bliska
  await settle(page)
  const nm = await navMetrics(page)
  const np = (await page.getByTestId('phone-nav-panel').boundingBox())!
  await page.screenshot({ path: join(PRZEGLAD, GROUP, '20-menu-dolne-z-bliska.png'), clip: { x: 0, y: np.y - 4, width: 390, height: 844 - np.y + 4 } })
  await shot(page, GROUP, '21-menu-dolne', 'Dolne menu na ekranie „Dziś” (kreska schowania, 5 miejsc + „+”, bezpieczny obszar 34 px). Pomiar każdego przycisku w polu „buttons”.', { ...nm, ...(await bands(page)) })
  index.push({ file: '20-menu-dolne-z-bliska', screen: 'Dolne menu', opis: 'Wycinek (clip) dolnych ~90 px ekranu „Dziś”.', nums: '' })
  index.push({ file: '21-menu-dolne', screen: 'Dolne menu', opis: 'Pomiar przycisków: x, szerokość, środek; środek „+” względem środka ekranu.', nums: `plusOffsetFromScreenCenter=${nm.plusOffsetFromScreenCenter}, navPanel h=${(nm.navPanel as { h: number }).h}` })
  index.push({ file: '08-dzis-gora-z-bliska', screen: 'Dziś', opis: 'Wycinek (clip) góry „Dziś”: wiersz daty, budżet, wszystkodzienne.', nums: '' })
})

/** Znajduje przewijany element treści (największy, który się przewija) i oznacza go atrybutem; zwraca selektor. */
async function tagScroller(page: Page): Promise<string | undefined> {
  const found = await page.evaluate(() => {
    document.querySelectorAll('[data-przeglad-scroll]').forEach((e) => e.removeAttribute('data-przeglad-scroll'))
    const root = document.querySelector('[data-testid="phone-content"]')!
    let best: HTMLElement | null = null
    for (const e of root.querySelectorAll<HTMLElement>('*')) {
      const s = getComputedStyle(e)
      if (!/(auto|scroll)/.test(s.overflowY) || e.clientHeight < 150 || e.getBoundingClientRect().width < 200) continue
      if (e.scrollHeight > e.clientHeight + 4 && (!best || e.clientHeight > best.clientHeight)) best = e
    }
    if (best) best.setAttribute('data-przeglad-scroll', '1')
    return !!best
  })
  return found ? '[data-przeglad-scroll="1"]' : undefined
}

/** Zrzut góry ekranu i (gdy się przewija) po przewinięciu o jeden ekran. */
async function twoShots(page: Page, name: string, screen: string, opis: string, rows?: string, extra: Rec = {}): Promise<void> {
  await settle(page)
  const sc = await tagScroller(page)
  await S(page, name, screen, `${opis} (góra ekranu)`, { ...(await layout(page, rows, sc)), ...extra })
  if (sc) {
    const max = await page.evaluate((s) => { const e = document.querySelector(s) as HTMLElement; return e.scrollHeight - e.clientHeight }, sc)
    if (max > 20) {
      await page.evaluate((s) => { const e = document.querySelector(s) as HTMLElement; e.scrollTop += e.clientHeight - 40 }, sc)
      await settle(page)
      await S(page, `${name}-b`, screen, `${opis} (po przewinięciu o jeden ekran)`, { ...(await layout(page, rows, sc)), ...extra })
    }
    await page.evaluate((s) => { (document.querySelector(s) as HTMLElement).scrollTop = 0 }, sc)
    await settle(page)
  }
}

test('Tydzień: tryby tydzień / 3 dni / agenda', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'week')
  await settle(page)
  await twoShots(page, '30-tydzien-3-dni', 'Tydzień', 'Tydzień w trybie domyślnym „3 dni”, dotknięcie „Tydzień” w dolnym menu', '[data-testid^="week-col-"]')
  await page.getByTestId('week-mode-week').click()
  await settle(page)
  await twoShots(page, '32-tydzien-tydzien', 'Tydzień', 'Tydzień w trybie „Tydzień” (week-mode-week)', '[data-testid^="week-col-"]')
  await page.getByTestId('week-mode-agenda').click()
  await settle(page)
  await twoShots(page, '34-tydzien-agenda', 'Tydzień', 'Tydzień w trybie „Agenda” (week-mode-agenda)', '[data-testid^="agenda-block-"]')
})

test('Kalendarz, Miesiąc i lista dnia', async ({ page }) => {
  const { today } = await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'more')
  await settle(page)
  await twoShots(page, '70-wiecej', 'Więcej', 'Ekran „Więcej” po dotknięciu „Więcej” w dolnym menu', '[data-testid^="phone-more-"]')
  await page.getByTestId('phone-more-calendar').click()
  await expect(page.getByTestId('page-calendar')).toBeVisible()
  await settle(page)
  await twoShots(page, '40-kalendarz', 'Kalendarz (Miesiąc)', 'Kalendarz z „Więcej → Kalendarz”: siatka miesiąca', '[data-testid^="day-2"]')
  await page.getByTestId(`day-${today}`).click()
  await expect(page.getByTestId('day-peek')).toBeVisible()
  await settle(page)
  await twoShots(page, '42-kalendarz-podglad-dnia', 'Kalendarz (podgląd dnia)', 'Dotknięcie dzisiejszej komórki siatki: podgląd dnia (day-peek)', '[data-testid="day-peek-row"]')
})


test('Sprawy: listy, prośby, szybki wpis, rozwinięta sprawa', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'requests')
  await settle(page)
  const ROWS = '[data-testid="case-row"]'
  await twoShots(page, '50-sprawy-listy', 'Sprawy (Listy)', 'Ekran „Sprawy”, widok „Listy”, po dotknięciu „Sprawy” w dolnym menu', ROWS)
  // sekcje list
  await page.getByTestId('case-title-text').first().click()
  await settle(page)
  await S(page, '52-sprawy-rozwinieta', 'Sprawy (rozwinięta sprawa)', 'Dotknięcie tytułu (case-title-text) pierwszej sprawy: rozwinięta sprawa', await layout(page, ROWS))
  await page.getByTestId('case-menu').first().click()
  await settle(page)
  await S(page, '53-sprawy-menu-sprawy', 'Sprawy (menu „…” sprawy)', 'Dotknięcie „…” (case-menu) przy pierwszej sprawie', await layout(page, ROWS))
  await page.keyboard.press('Escape')
  await settle(page)
  await page.getByTestId('case-new').click()
  await settle(page)
  await S(page, '54-sprawy-nowe-zadanie', 'Sprawy (+ Zadanie)', 'Dotknięcie „+ Zadanie”', await layout(page, ROWS))
  await page.keyboard.press('Escape')
  await page.getByTestId('request-new').click()
  await settle(page)
  await S(page, '55-sprawy-nowa-prosba', 'Sprawy (+ Prośba)', 'Dotknięcie „+ Prośba”', await layout(page, ROWS))
  await page.keyboard.press('Escape')
  await page.getByTestId('cases-view-matrix').click()
  await settle(page)
  await twoShots(page, '56-sprawy-macierz', 'Sprawy (Macierz)', 'Dotknięcie „Macierz” (cases-view-matrix)', '[data-testid="matrix-card"]')
  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('phone-quick-sheet')).toBeVisible()
  await settle(page)
  await S(page, '58-szybki-wpis', 'Szybki wpis („+” w menu)', 'Dotknięcie „+” w dolnym menu: arkusz „Szybki wpis”', await layout(page))
})

test('Szukaj: puste, z wynikami, bez wyników', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'search')
  await settle(page)
  await twoShots(page, '60-szukaj-puste', 'Szukaj', 'Dotknięcie „Szukaj” w dolnym menu: puste pole', '[data-testid="search-hit"]')
  await page.getByTestId('search-input').fill('an')
  await expect(page.getByTestId('search-hit').first()).toBeVisible()
  await settle(page)
  await twoShots(page, '61-szukaj-wyniki', 'Szukaj', 'Wpisane „an”: wyniki', '[data-testid="search-hit"]')
  await page.getByTestId('search-input').fill('zzzqqq')
  await expect(page.getByTestId('search-empty')).toBeVisible()
  await settle(page)
  await twoShots(page, '63-szukaj-brak-wynikow', 'Szukaj', 'Wpisane „zzzqqq”: brak wyników', '[data-testid="search-hit"]')
})

const MORE: { id: string; page: string; name: string; label: string; rows?: string }[] = [
  { id: 'stats', page: 'page-stats', name: '72-statystyki', label: 'Statystyki' },
  { id: 'templates', page: 'page-templates', name: '73-szablony', label: 'Szablony' },
  { id: 'routines', page: 'page-routines', name: '74-rutyny', label: 'Rutyny' },
  { id: 'room', page: 'page-room', name: '75-pokoj', label: 'Pokój' },
  { id: 'history', page: 'page-history', name: '76-historia', label: 'Historia' },
  { id: 'settings', page: 'page-settings', name: '77-ustawienia', label: 'Ustawienia' }
]

for (const m of MORE) {
  test(`Więcej → ${m.label}`, async ({ page }) => {
    await openPhone(page, { hour: 10.5 })
    await foldMorning(page)
    await go(page, 'more')
    await page.getByTestId(`phone-more-${m.id}`).click()
    await expect(page.getByTestId(m.page)).toBeVisible()
    await settle(page)
    await twoShots(page, m.name, m.label, `„Więcej → ${m.label}”`)
    if (m.id === 'settings') {
      const sc = await tagScroller(page)
      for (let k = 2; k <= 3 && sc; k++) {
        await page.evaluate((s) => { const e = document.querySelector(s) as HTMLElement; e.scrollTop += e.clientHeight - 40 }, sc)
        await settle(page)
        await S(page, `${m.name}-${String.fromCharCode(97 + k - 1)}`, m.label, `Ustawienia, przewinięte o ${k} ekrany`, await layout(page, undefined, sc))
      }
    }
  })
}

test('Więcej → Telefon i synchronizacja', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await expect(page.getByTestId('phone-settings')).toBeVisible()
  await settle(page)
  await twoShots(page, '78-telefon-i-synchronizacja', 'Telefon i synchronizacja', '„Więcej → Telefon i synchronizacja”')
})

test('Rytuał zamknięcia i niezamknięte dni', async ({ page }) => {
  // rd.json z „ritualFrom” (komputer zapisuje je raz), żeby rytuał i lista niezamkniętych dni były włączone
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
  await expect(page.getByTestId('page-today')).toBeVisible()
  await expect(page.locator('[data-morning-row^="day:"]').first()).toBeVisible()
  await settle(page)
  const at = async (id: string, off = 0) => {
    await page.evaluate(([id, off]) => {
      const s = document.querySelector('[data-testid="day-scroll"]') as HTMLElement
      const e = document.querySelector(`[data-testid="${id}"]`)!
      s.scrollTop += e.getBoundingClientRect().top - s.getBoundingClientRect().top - (off as number)
    }, [id, off] as const)
    await settle(page)
  }
  const num = async (): Promise<Rec> => ({ ...(await layout(page, undefined, '[data-testid="day-scroll"]')), ...((await page.evaluate(() => { const h = (id: string) => Math.round(document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect().height ?? 0); return { morningPlanH: h('morning-plan'), checkinH: h('checkin'), ritualH: h('ritual') } })) as Rec) })
  await S(page, '90-dzis-niezamkniete-dni', 'Dziś (plan poranny z niezamkniętymi dniami)', 'Dziś o 22:00 z włączonym rytuałem: lista „do decyzji” planu porannego z wierszami niezamkniętych dni (D1110)', await num())
  await at('morning-plan', 8)
  await S(page, '91-dzis-plan-poranny-check-in', 'Dziś (plan poranny)', 'Przewinięte do planu porannego: wiersz „Jak się czujesz? · jak zwykle · krótko spałem · pytania ▸” (D1108)', await num())
  await page.getByTestId('checkin-unfold').click()
  await settle(page)
  await at('checkin-3', 120)
  await S(page, '92-dzis-check-in-przewiniety', 'Dziś (check-in)', 'Check-in, środek karty (pytania o objawy)', await num())
  await at('checkin-skip', 300)
  await S(page, '93-dzis-check-in-przyciski', 'Dziś (check-in)', 'Koniec pytań check-inu: „Pomiń pytania dziś”, „Zatwierdź” listy u dołu ekranu', await num())
  await at('ritual', 8)
  await S(page, '94-dzis-rytual', 'Dziś (rytuał zamknięcia)', 'Przewinięte do początku rytuału zamknięcia: zwinięta karta – skutek, „Jak minął dzień?”, „Pokaż wszystkie wydarzenia ▸” (D1063)', await num())
  await page.getByTestId('ritual-unfold').click()
  await settle(page)
  const feel = page.getByTestId('ritual-feel').first()
  if (await feel.count()) {
    await at('ritual-feel', 8)
    await S(page, '95-dzis-rytual-jak-minal-dzien', 'Dziś (rytuał: karta „Jak minął dzień?”)', 'Karta „Jak minął dzień?” w rytuale', await num())
  }
  await page.evaluate(() => { const s = document.querySelector('[data-testid="day-scroll"]') as HTMLElement; const r = document.querySelector('[data-testid="ritual"]')!.getBoundingClientRect(); s.scrollTop += r.bottom - s.getBoundingClientRect().bottom + 40 })
  await settle(page)
  await S(page, '96-dzis-rytual-koniec', 'Dziś (rytuał: koniec)', 'Koniec rytuału: przycisk „Zamknij dzień”', await num())
  const unf = page.getByTestId('ritual-silent-unfold')
  if (await unf.count()) {
    await unf.first().scrollIntoViewIfNeeded()
    await unf.first().click()
    await settle(page)
    await S(page, '97-dzis-rytual-rozwin-bloki', 'Dziś (rytuał: „Rozwiń bloki”)', 'Po dotknięciu „Rozwiń bloki”', await num())
  }
})

test('Zwykła: Dziś, Sprawy, Tydzień, menu – porównanie z „Gęstą”', async ({ page }) => {
  await openPhone(page, { hour: 10.5, density: 'normal' })
  await foldMorning(page)
  await settle(page)
  await S(page, '80-zwykla-dzis-gora', 'Dziś („Zwykła”)', '„Zwykła” gęstość: Dziś po zwinięciu planu porannego, początek dnia, góra rozwinięta', await todayMetrics(page))
  await scrollDay(page, 'now')
  await S(page, '81-zwykla-dzis-teraz', 'Dziś („Zwykła”)', '„Zwykła”: Dziś, oś przewinięta na „teraz”', await todayMetrics(page))
  const nm = await navMetrics(page)
  await S(page, '82-zwykla-menu-dolne', 'Dolne menu („Zwykła”)', '„Zwykła”: dolne menu, pomiary przycisków', nm)
  await go(page, 'requests')
  await settle(page)
  await twoShots(page, '83-zwykla-sprawy', 'Sprawy („Zwykła”)', '„Zwykła”: Sprawy', '[data-testid="case-row"]')
  await go(page, 'week')
  await settle(page)
  await twoShots(page, '85-zwykla-tydzien', 'Tydzień („Zwykła”)', '„Zwykła”: Tydzień (3 dni)', '[data-testid^="week-col-"]')
})
