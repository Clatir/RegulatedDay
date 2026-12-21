// Przegląd intuicyjności, telefon: warunki trudne – największa czcionka, mały i duży telefon, bezpieczne obszary, długie nazwy,
// puste stany, brak sieci i błędy, dostępność (grupa zrzutów „tel-warunki”). Poza CI – tylko z RD_PRZEGLAD.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PRZEGLAD, mergeRows, shot, type Audit } from '../e2e/przegladShot'
import { paths } from '../../src/shared/data/paths'
import { newRequest } from '../../src/shared/model/requests'
import { addDays } from '../../src/shared/time/zone'
import { startPhoneServer, seedDrive } from './server'
import { closePhones, foldMorning, go, openPhone } from './przegladPhone'

test.skip(!PRZEGLAD, 'przegląd intuicyjności – tylko z RD_PRZEGLAD')
test.afterEach(closePhones)

const G = 'tel-warunki'
const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'

interface Row { file: string; warunek: string; opis: string; odbiega: string }
const index: Row[] = []

test.afterAll(() => {
  const dir = join(PRZEGLAD, G)
  mkdirSync(dir, { recursive: true })
  const rows = mergeRows(join(dir, '_index.json'), index, (r) => r.file).sort((a, b) => a.file.localeCompare(b.file))
  const md = ['# tel-warunki – telefon w warunkach trudnych', '', 'Chromium z emulacją iPhone 13 (WebKit niezainstalowany). Domyślnie: 390×844, bezpieczne obszary 47/34, „Gęsta”, dane „rich”, zegar zamrożony 10:30. Każdy PNG ma obok JSON (kontrolki, ucięte teksty, kontrast, fokus).', '', '| plik | warunek | opis | co odbiega (pomiar) |', '|---|---|---|---|', ...rows.map((r) => `| ${r.file}.png | ${r.warunek} | ${r.opis.replace(/\|/g, '/')} | ${r.odbiega.replace(/\|/g, '/')} |`), ''].join('\n')
  writeFileSync(join(dir, 'INDEX.md'), md)
})

const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

/** Elementy widoczne wystające poza ekran w poziomie albo szersze od niego. */
const overflow = (page: Page) =>
  page.evaluate(() => {
    const vw = window.innerWidth
    const out: string[] = []
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      if (r.width === 0 || r.height === 0 || s.visibility === 'hidden' || s.display === 'none') continue
      if (r.top > window.innerHeight || r.bottom < 0) continue
      if (el.closest('[data-tile-id]') && !el.hasAttribute('data-tile-id')) continue
      if (r.right > vw + 1 || r.left < -1) out.push(`${el.getAttribute('data-testid') ?? el.tagName.toLowerCase()}:${Math.round(r.left)}..${Math.round(r.right)}`)
    }
    return { docScrollW: document.documentElement.scrollWidth, innerW: vw, sideOverflow: out.slice(0, 8) }
  })

/** Krótkie streszczenie pomiaru do INDEX.md. */
function sum(a: Audit, ov: { docScrollW: number; innerW: number; sideOverflow: string[] }): string {
  const small = a.controls.filter((c) => !c.disabled && (c.hitW < 44 || c.hitH < 44))
  const noName = a.controls.filter((c) => !c.name)
  const parts = [`okno ${a.viewport.w}×${a.viewport.h}`, `kontrolki ${a.controls.length}, pole <44: ${small.length}`, `bez nazwy: ${noName.length}`, `ucięte: ${a.clipped.length}`, `kontrast<4,5: ${a.lowContrast.length}`]
  if (ov.docScrollW > ov.innerW) parts.push(`SZERSZE niż ekran: ${ov.docScrollW}>${ov.innerW}`)
  if (ov.sideOverflow.length) parts.push(`wystaje: ${ov.sideOverflow.slice(0, 3).join(', ')}`)
  if (a.viewport.scrollH > a.viewport.h + 2) parts.push(`dokument wyższy niż okno: ${a.viewport.scrollH}>${a.viewport.h}`)
  return parts.join('; ')
}

async function S(page: Page, name: string, warunek: string, opis: string, extra: Record<string, unknown> = {}): Promise<Audit> {
  await settle(page)
  const ov = await overflow(page)
  const a = await shot(page, G, name, `[${warunek}] ${opis}`, { warunek, overflow: ov, ...extra })
  index.push({ file: name, warunek, opis, odbiega: sum(a, ov) })
  return a
}

const box = (page: Page, id: string) => page.getByTestId(id).first().boundingBox()

/** Dotknięcie kafelka bloku przy lewej krawędzi (tam nie ma uchwytów) i czekanie na arkusz. */
async function openBlock(page: Page, id: string): Promise<void> {
  const t = page.getByTestId(`block-${id}`)
  await t.scrollIntoViewIfNeeded()
  const b = (await t.boundingBox())!
  await t.click({ position: { x: 10, y: Math.round(b.height / 2) } })
  await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
}
async function closeSheet(page: Page): Promise<void> {
  await page.getByTestId('phone-sheet-close').click()
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
}
async function setTextSize(page: Page, label: string): Promise<void> {
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await expect(page.getByTestId('phone-settings')).toBeVisible()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: label }).click()
}
const synced = (page: Page) => expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 30_000 })

/** Wysokość i odległości menu dolnego od krawędzi ekranu. */
const navMetrics = (page: Page) =>
  page.evaluate(() => {
    const vh = window.innerHeight
    const panel = document.querySelector('[data-testid="phone-nav-panel"]')?.getBoundingClientRect()
    const out: Record<string, unknown> = { viewportH: vh, panelBottom: panel ? Math.round(panel.bottom) : null, panelTop: panel ? Math.round(panel.top) : null, panelH: panel ? Math.round(panel.height) : null, panelPadBottom: panel ? getComputedStyle(document.querySelector('[data-testid="phone-nav-panel"]')!).paddingBottom : null }
    const btns: Record<string, unknown> = {}
    for (const id of ['today', 'week', 'quick', 'requests', 'search', 'more']) {
      const el = document.querySelector(`[data-testid="phone-nav-${id}"]`)
      if (!el) continue
      const r = el.getBoundingClientRect()
      btns[id] = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottomGap: Math.round(vh - r.bottom) }
    }
    out.buttons = btns
    const hdr = document.querySelector('[data-testid="phone-header"]')?.getBoundingClientRect()
    out.header = hdr ? { top: Math.round(hdr.top), h: Math.round(hdr.height) } : null
    return out
  })

// ───────────────────────── 1. Największy rozmiar tekstu ─────────────────────────
test('1. największy rozmiar tekstu 130 %: Dziś, panel bloku, menu, Sprawy, Tydzień, Więcej, szybki wpis', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await setTextSize(page, '130 %')
  const w130 = await page.evaluate(() => ({ innerW: window.innerWidth, meta: document.querySelector('meta[name="viewport"]')?.getAttribute('content') }))
  await S(page, '01-tekst130-telefon-i-synchronizacja', 'tekst 130 %', 'Więcej → Telefon i synchronizacja, „Rozmiar tekstu” ustawiony na 130 % (największy). Okno układu zwęża się do szerokości ekranu ÷ 1,3.', { ...w130, ...(await navMetrics(page)) })
  await go(page, 'today')
  await expect(page.getByTestId('block-r3')).toBeVisible()
  await S(page, '02-tekst130-dzis-gora', 'tekst 130 %', 'Dziś przy 130 %: góra, nagłówek z datą, linia „Teraz”, początek osi. Plan poranny zwinięty wcześniej.', { ...(await navMetrics(page)) })
  await page.getByTestId('block-r4').scrollIntoViewIfNeeded()
  await S(page, '03-tekst130-dzis-dlugi-blok', 'tekst 130 %', 'Dziś przy 130 % po przewinięciu do bloku z długą nazwą „Przygotowanie prezentacji…” (60 min) i menu dolnego.', { ...(await navMetrics(page)) })
  await openBlock(page, 'r4')
  await S(page, '04-tekst130-panel-bloku', 'tekst 130 %', 'Panel bloku (arkusz od dołu) dla bloku z długą nazwą przy 130 %: dotknięcie kafelka „Przygotowanie prezentacji…”.', {})
  await page.getByTestId('phone-block-sheet').evaluate((el) => { const s = el.querySelector('[data-phone-sheet]') ?? el; const sc = [...s.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 5 && getComputedStyle(e).overflowY !== 'visible'); if (sc) sc.scrollTop = 9999 })
  await S(page, '05-tekst130-panel-bloku-dol', 'tekst 130 %', 'Panel bloku przy 130 % po przewinięciu na dół (przyciski na końcu: Usuń itp.).', {})
  await closeSheet(page)
  await go(page, 'requests')
  await S(page, '06-tekst130-sprawy', 'tekst 130 %', 'Sprawy przy 130 % (dotknięcie „Sprawy” w menu).', { ...(await navMetrics(page)) })
  await go(page, 'week')
  await S(page, '07-tekst130-tydzien', 'tekst 130 %', 'Tydzień przy 130 % (tryb „3 dni”).', { ...(await navMetrics(page)) })
  await page.getByTestId('week-mode-week').click()
  await S(page, '08-tekst130-tydzien-tydzien', 'tekst 130 %', 'Tydzień, tryb „Tydzień” (7 kolumn) przy 130 %.', {})
  await go(page, 'more')
  await S(page, '09-tekst130-wiecej', 'tekst 130 %', 'Więcej przy 130 %.', { ...(await navMetrics(page)) })
  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('phone-quick-sheet')).toBeVisible()
  await S(page, '10-tekst130-szybki-wpis', 'tekst 130 %', 'Arkusz szybkiego wpisu („+” w menu) przy 130 %, bez klawiatury.', {})
  await page.getByTestId('quick-title').fill('Zamówić prezent urodzinowy dla kogoś bliskiego !jutro')
  await S(page, '11-tekst130-szybki-wpis-tekst', 'tekst 130 %', 'Szybki wpis przy 130 % z długim wpisanym tekstem i podglądem.', {})
  await page.getByTestId('phone-quick-close').click()
  await go(page, 'today')
  await S(page, '12-tekst130-dzis-menu-z-dolu', 'tekst 130 %', 'Dziś przy 130 % po powrocie z arkusza – dolne menu.', { ...(await navMetrics(page)) })
})

test('1b. rozmiar tekstu 115 % i 100 % – porównanie menu i Dziś', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  const m100 = await navMetrics(page)
  await S(page, '13-tekst100-dzis', 'tekst 100 % (punkt odniesienia)', 'Dziś przy 100 % – odniesienie do 115 i 130 %.', m100)
  await setTextSize(page, '115 %')
  await go(page, 'today')
  await S(page, '14-tekst115-dzis', 'tekst 115 %', 'Dziś przy 115 %.', await navMetrics(page))
})

// ───────────────────────── 2. Mały telefon ─────────────────────────
test('2. mały telefon 375×667 bez bezpiecznych obszarów', async ({ page }) => {
  await openPhone(page, { hour: 10.5, viewport: { width: 375, height: 667 }, insets: null })
  await S(page, '20-maly-dzis-plan-poranny', 'iPhone SE 375×667', 'Dziś zaraz po zalogowaniu: plan poranny rozwinięty.', await navMetrics(page))
  await foldMorning(page)
  await S(page, '21-maly-dzis', 'iPhone SE 375×667', 'Dziś po zwinięciu planu porannego.', await navMetrics(page))
  const tileH = await page.getByTestId('block-r3').evaluate((el) => el.getBoundingClientRect().height)
  await openBlock(page, 'r3')
  const sheetBox = await page.getByTestId('phone-block-sheet').locator('[data-phone-sheet]').boundingBox()
  await S(page, '22-maly-panel-bloku', 'iPhone SE 375×667', 'Panel bloku „Analiza raportu kwartalnego” po dotknięciu kafelka.', { tileH, sheetBox })
  await closeSheet(page)
  // arkusz „+” z symulowaną klawiaturą
  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('phone-quick-sheet')).toBeVisible()
  await S(page, '23-maly-szybki-wpis', 'iPhone SE 375×667', 'Arkusz „+” bez klawiatury.', {})
  await page.evaluate(() => {
    const d = document.createElement('div')
    d.id = 'kbd-sim'
    d.style.cssText = 'position:fixed;bottom:0;left:0;right:0;height:260px;background:#2b2b2b;color:#ddd;z-index:99999;display:flex;align-items:center;justify-content:center;font:14px sans-serif'
    d.textContent = 'klawiatura iOS – symulacja'
    document.body.appendChild(d)
  })
  await page.getByTestId('quick-title').fill('Kupić baterie do pilota !jutro')
  const geo = await page.evaluate(() => {
    const kb = document.getElementById('kbd-sim')!.getBoundingClientRect()
    const r = (id: string) => { const e = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect(); return e ? { top: Math.round(e.top), bottom: Math.round(e.bottom), h: Math.round(e.height) } : null }
    return { kbdTop: Math.round(kb.top), sheet: r('phone-quick-sheet'), title: r('quick-title'), save: r('quick-save'), preview: r('quick-preview'), close: r('phone-quick-close') }
  })
  await S(page, '24-maly-szybki-wpis-klawiatura', 'iPhone SE 375×667 + klawiatura 260 px (symulacja nakładką)', 'Arkusz „+” z wpisanym tekstem i nakładką 260 px u dołu. Nakładka nie zmienia układu (jak klawiatura iOS w WKWebView bez zmiany okna).', geo)
  await page.evaluate(() => document.getElementById('kbd-sim')?.remove())
  await page.getByTestId('phone-quick-close').click()
  await go(page, 'requests')
  await S(page, '25-maly-sprawy', 'iPhone SE 375×667', 'Sprawy.', await navMetrics(page))
  await go(page, 'week')
  await S(page, '26-maly-tydzien', 'iPhone SE 375×667', 'Tydzień (3 dni).', await navMetrics(page))
  await page.getByTestId('week-mode-week').click()
  await S(page, '27-maly-tydzien-tydzien', 'iPhone SE 375×667', 'Tydzień, tryb „Tydzień”.', {})
  await go(page, 'more')
  await S(page, '28-maly-wiecej', 'iPhone SE 375×667', 'Więcej.', await navMetrics(page))
})

// ───────────────────────── 3. Duży telefon ─────────────────────────
test('3. duży telefon 430×932', async ({ page }) => {
  await openPhone(page, { hour: 10.5, viewport: { width: 430, height: 932 }, insets: { top: 59, bottom: 34 } })
  await foldMorning(page)
  await S(page, '30-duzy-dzis', 'iPhone Pro Max 430×932, obszary 59/34', 'Dziś po zwinięciu planu porannego.', await navMetrics(page))
  await go(page, 'requests')
  await S(page, '31-duzy-sprawy', 'iPhone Pro Max 430×932', 'Sprawy: 12 zadań i 3 prośby; ile miejsca zostaje pod listą.', await navMetrics(page))
  await go(page, 'week')
  await S(page, '32-duzy-tydzien', 'iPhone Pro Max 430×932', 'Tydzień (3 dni).', await navMetrics(page))
})

// ───────────────────────── 4. Bezpieczne obszary ─────────────────────────
test('4. bezpieczne obszary: z i bez; poziomo', async ({ page }) => {
  await openPhone(page, { hour: 10.5, insets: { top: 47, bottom: 34 } })
  await foldMorning(page)
  const withInsets = await navMetrics(page)
  await S(page, '40-obszary-z-dzis', 'iPhone 13 z obszarami 47/34', 'Dziś z bezpiecznymi obszarami (góra 47, dół 34).', { ...withInsets, css: await page.evaluate(() => ({ envTop: getComputedStyle(document.querySelector('[data-testid="phone-shell"]')!).paddingTop })) })
  await page.getByTestId('phone-nav-hide').click()
  await expect(page.getByTestId('phone-nav-show')).toBeVisible()
  await S(page, '41-obszary-z-menu-schowane', 'iPhone 13 z obszarami 47/34', 'Dziś po schowaniu menu („kreska” ⌄): okrągły przycisk w rogu; odległość od paska domowego.', { showBtn: await box(page, 'phone-nav-show') })
  await page.getByTestId('phone-nav-show').click()
  await closePhones()
})

test('4b. bez bezpiecznych obszarów (iPhone 13 w przeglądarce)', async ({ page }) => {
  await openPhone(page, { hour: 10.5, insets: null })
  await foldMorning(page)
  await S(page, '42-obszary-bez-dzis', 'iPhone 13 bez obszarów (insets 0)', 'Dziś bez bezpiecznych obszarów – porównanie góry i dolnego menu z zrzutem 40.', await navMetrics(page))
  await page.getByTestId('phone-nav-hide').click()
  await S(page, '43-obszary-bez-menu-schowane', 'iPhone 13 bez obszarów', 'Menu schowane, bez obszarów.', { showBtn: await box(page, 'phone-nav-show') })
})

test('4c. poziomo 844×390', async ({ page }) => {
  await openPhone(page, { hour: 10.5, viewport: { width: 844, height: 390 }, insets: null })
  await S(page, '44-poziomo-dzis-plan-poranny', 'poziomo 844×390', 'Dziś zaraz po zalogowaniu (plan poranny rozwinięty) w orientacji poziomej.', await navMetrics(page))
  await foldMorning(page)
  await S(page, '45-poziomo-dzis', 'poziomo 844×390', 'Dziś poziomo po zwinięciu planu porannego.', await navMetrics(page))
  await openBlock(page, 'r3')
  await S(page, '46-poziomo-panel-bloku', 'poziomo 844×390', 'Panel bloku poziomo.', { sheetBox: await page.getByTestId('phone-block-sheet').locator('[data-phone-sheet]').boundingBox() })
})

// ───────────────────────── 5. Długie nazwy ─────────────────────────
const LONG = 'Przygotowanie kompletnej dokumentacji projektowej wraz z załącznikami dla zespołu'
test('5. długie nazwy: blok, zadanie, prośba, wyszukiwanie, dymek po usunięciu', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  // blok 15 min z długą nazwą – przez panel bloku: kafelek „Poranny przegląd poczty” (15 min)
  await openBlock(page, 'r1')
  const nm = page.getByTestId('block-name')
  await nm.fill(LONG)
  await nm.press('Enter')
  await S(page, '50-dlugie-panel-bloku-15min', 'długa nazwa (82 znaki)', `Panel bloku 15-minutowego po wpisaniu nazwy o długości ${LONG.length} znaków w pole „Nazwa” (kafelek r1).`, { len: LONG.length })
  await closeSheet(page)
  const t15 = await page.getByTestId('block-r1').evaluate((el) => ({ h: Math.round(el.getBoundingClientRect().height), text: (el.textContent ?? '').slice(0, 120) }))
  await page.getByTestId('block-r1').scrollIntoViewIfNeeded()
  await S(page, '51-dlugie-kafelek-15min', 'długa nazwa (82 znaki)', 'Oś Dziś: kafelek 15 min z nazwą 82 znaki (pierwszy na osi).', { tile15: t15 })
  await page.getByTestId('block-r4').scrollIntoViewIfNeeded()
  const t60 = await page.getByTestId('block-r4').evaluate((el) => ({ h: Math.round(el.getBoundingClientRect().height), text: (el.textContent ?? '').slice(0, 140) }))
  await S(page, '52-dlugie-kafelek-60min', 'długa nazwa (76 znaków)', 'Oś Dziś: kafelek 60 min „Przygotowanie prezentacji na spotkanie zespołu projektowego – wersja robocza”.', { tile60: t60 })
  await openBlock(page, 'r4')
  await S(page, '53-dlugie-panel-bloku-60min', 'długa nazwa (76 znaków)', 'Panel bloku z długą nazwą w polu „Nazwa” (dotknięcie kafelka r4).', {})
  await closeSheet(page)
  // zadanie ok. 90 znaków przez „+”
  const TASK = 'Uzupełnić dokumentację projektu dotyczącą migracji danych z poprzedniego systemu do nowego środowiska produkcyjnego'
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-title').fill(TASK)
  await S(page, '54-dlugie-szybki-wpis', 'długa nazwa (113 znaków)', 'Arkusz „+” z tytułem o 113 znakach – podgląd i pole.', { len: TASK.length })
  await page.getByTestId('quick-title').press('Enter')
  await expect(page.getByTestId('phone-quick-sheet')).toHaveCount(0)
  await S(page, '55-dlugie-dymek-dodano', 'długa nazwa (113 znaków)', 'Dymek „Dodano do Skrzynki: …” po zapisie długiego tytułu.', { toast: await page.locator('[data-toast]').first().boundingBox({ timeout: 500 }).catch(() => null), toastText: await page.locator('[data-toast]').first().textContent({ timeout: 500 }).catch(() => null) })
  // prośba z długą notatką – przez dysk + sync
  const NOTE = 'Prośba o pomoc przy przenoszeniu regału z garażu na piętro, razem z kartonami i książkami, najlepiej w sobotę przed południem, jeśli pogoda pozwoli i jeśli ktoś będzie miał wolną chwilę'
  srv.drive.put(`${FOLDER}/${paths.record('request', 'q9')}`, JSON.stringify(newRequest('q9', Date.now() + 500, { person: null, estimateMin: 45, note: NOTE }), null, 2))
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await synced(page)
  await go(page, 'requests')
  await expect(page.getByText(NOTE.slice(0, 40), { exact: false }).first()).toBeVisible({ timeout: 20_000 })
  await page.getByText(NOTE.slice(0, 40), { exact: false }).first().scrollIntoViewIfNeeded()
  await S(page, '56-dlugie-sprawy-prosba', 'długa notatka prośby (' + NOTE.length + ' znaków) i długi tytuł zadania', 'Sprawy z dopisaną prośbą o długiej notatce oraz zadaniem o 113 znakach (przewinięte do prośby).', { noteLen: NOTE.length })
  await page.getByTestId('case-title-text').filter({ hasText: 'Uzupełnić dokumentację' }).first().scrollIntoViewIfNeeded()
  const rowBox = await page.getByTestId('case-row').filter({ hasText: 'Uzupełnić dokumentację' }).first().boundingBox()
  await S(page, '57-dlugie-sprawy-zadanie', 'długi tytuł zadania', 'Wiersz sprawy z tytułem 113 znaków; wysokość wiersza w polu rowBox.', { rowBox })
  // wyszukiwanie
  await go(page, 'search')
  await page.getByTestId('search-input').fill('Uzupe')
  await expect(page.getByTestId('search-hit').first()).toBeVisible()
  await S(page, '58-dlugie-wyszukiwanie', 'długa nazwa', 'Szukaj: wpisane „Uzupe” – wynik z długim tytułem.', {})
  await page.getByTestId('search-input').fill('Przygotowanie kompletnej')
  await expect(page.getByTestId('search-hit').first()).toBeVisible()
  await S(page, '59-dlugie-wyszukiwanie-blok', 'długa nazwa (82 znaki)', 'Szukaj: „Przygotowanie kompletnej” – wynik: blok o długiej nazwie (po zmianie nazwy w kroku 50).', {})
  // usunięcie bloku z długą nazwą → dymek
  await page.getByTestId('search-close').click()
  await go(page, 'today')
  await openBlock(page, 'r1')
  await page.getByTestId('block-remove').scrollIntoViewIfNeeded()
  await page.getByTestId('block-remove').click()
  if (await page.getByTestId('delete-ask-yes').count()) {
    await S(page, '60-dlugie-pytanie-o-usuniecie', 'długa nazwa (82 znaki)', 'Pytanie przy „Usuń” w panelu bloku z długą nazwą.', {})
    await page.getByTestId('delete-ask-yes').click()
  }
  await page.locator('[data-toast]').first().waitFor({ timeout: 10_000 }).catch(() => undefined)
  if (await page.getByTestId('phone-block-sheet').count()) await closeSheet(page).catch(() => undefined)
  await S(page, '61-dlugie-dymek-po-usunieciu', 'długa nazwa (82 znaki)', 'Dymek po usunięciu bloku z długą nazwą (z „Cofnij”, jeśli jest).', { toast: await page.locator('[data-toast]').first().boundingBox({ timeout: 500 }).catch(() => null), toastText: await page.locator('[data-toast]').first().textContent({ timeout: 500 }).catch(() => null), today })
})

// ───────────────────────── 6. Puste stany ─────────────────────────
test('6. puste stany', async ({ page }) => {
  await openPhone(page, { seed: 'empty', hour: 10.5 })
  await S(page, '70-puste-dzis', 'dane puste', 'Dziś bez bloków, zaraz po zalogowaniu (plan poranny może być rozwinięty).', await navMetrics(page))
  if ((await page.getByTestId('morning-toggle').count()) > 0) {
    await foldMorning(page)
    await S(page, '71-puste-dzis-zwiniete', 'dane puste', 'Dziś bez bloków po zwinięciu planu porannego.', await navMetrics(page))
  }
  await go(page, 'requests')
  await S(page, '72-puste-sprawy', 'dane puste', 'Sprawy bez zadań i próśb.', await navMetrics(page))
  await go(page, 'week')
  await S(page, '73-puste-tydzien', 'dane puste', 'Tydzień bez bloków.', await navMetrics(page))
  await page.getByTestId('week-mode-agenda').click()
  await S(page, '74-puste-tydzien-agenda', 'dane puste', 'Tydzień, tryb „Agenda” bez bloków.', {})
  await go(page, 'search')
  await page.getByTestId('search-input').fill('zzzqqq')
  await expect(page.getByTestId('search-empty')).toBeVisible()
  await S(page, '75-puste-szukaj-brak-wynikow', 'dane puste', 'Szukaj: „zzzqqq” – brak wyników.', { navPointTarget: await page.evaluate(() => { const b = document.querySelector('[data-testid="phone-nav-more"]')!.getBoundingClientRect(); const e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return e?.closest('[data-testid]')?.getAttribute('data-testid') ?? e?.tagName }) })
  await page.getByTestId('search-close').click()
  await go(page, 'more')
  for (const [id, pg, nm] of [['stats', 'page-stats', '76-puste-statystyki'], ['history', 'page-history', '77-puste-historia'], ['room', 'page-room', '78-puste-pokoj'], ['routines', 'page-routines', '79-puste-rutyny']] as const) {
    await page.getByTestId(`phone-more-${id}`).click()
    await expect(page.getByTestId(pg)).toBeVisible()
    await S(page, nm, 'dane puste', `Więcej → ${id}: bez danych.`, {})
    await go(page, 'more')
  }
  await page.getByTestId('phone-more-calendar').click()
  await expect(page.getByTestId('page-calendar')).toBeVisible()
  await S(page, '80-puste-kalendarz', 'dane puste', 'Więcej → Kalendarz: miesiąc bez bloków.', {})
})

// ───────────────────────── 7. Błędy i sieć ─────────────────────────
test('7a. brak sieci: stan synchronizacji, zapis bez sieci, powrót sieci', async ({ page }) => {
  const { srv } = await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await S(page, '90-siec-ok-dzis', 'sieć działa (odniesienie)', 'Dziś, synchronizacja bez zaległości – pasek z kropką.', { sync: await syncState(page) })
  srv.drive.offline = true
  // zmiana: nowa sprawa przez „+”
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-title').fill('Kupić klej do drewna')
  await page.getByTestId('quick-title').press('Enter')
  await expect(page.getByTestId('phone-quick-sheet')).toHaveCount(0)
  await S(page, '91-siec-brak-po-zapisie', 'brak sieci (offline)', 'Zaraz po zapisie sprawy „Kupić klej do drewna” przez „+” przy braku sieci (drive.offline = true): dymek i pasek.', { sync: await syncState(page) })
  await expect.poll(async () => Number(await page.getByTestId('phone-sync').getAttribute('data-pending')), { timeout: 20_000 }).toBeGreaterThan(0)
  await S(page, '92-siec-brak-zaleglosc', 'brak sieci (offline)', 'Dziś po chwili: pasek synchronizacji ze zmianą w kolejce.', { sync: await syncState(page) })
  // zmiana bloku offline
  await openBlock(page, 'r3')
  await page.getByTestId('block-name').fill('Analiza raportu – wersja poprawiona')
  await page.getByTestId('block-name').press('Enter')
  await S(page, '93-siec-brak-panel-bloku', 'brak sieci (offline)', 'Panel bloku po zmianie nazwy bez sieci: czy jest jakikolwiek sygnał, że zapis czeka.', { sync: await syncState(page) })
  await closeSheet(page)
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await settle(page)
  await S(page, '94-siec-brak-telefon-i-synchronizacja', 'brak sieci (offline)', 'Więcej → Telefon i synchronizacja po dotknięciu „Synchronizuj teraz” bez sieci.', { sync: await syncState(page) })
  await go(page, 'today')
  await S(page, '95-siec-brak-dzis-po-proba', 'brak sieci (offline)', 'Dziś po nieudanej próbie synchronizacji.', { sync: await syncState(page) })
  srv.drive.offline = false
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await synced(page)
  await go(page, 'today')
  await S(page, '96-siec-wrocila', 'sieć wróciła', 'Dziś po powrocie sieci i „Synchronizuj teraz”: pasek bez zaległości.', { sync: await syncState(page) })
})

const syncState = (page: Page) =>
  page.evaluate(() => {
    const s = document.querySelector('[data-testid="phone-sync"]')
    const msg = document.querySelector('[data-testid="phone-sync-message"]')
    const r = s?.getBoundingClientRect()
    return { text: (s?.textContent ?? '').replace(/\s+/g, ' ').trim(), attrs: s ? Object.fromEntries([...s.attributes].map((a) => [a.name, a.value])) : null, message: (msg?.textContent ?? '').replace(/\s+/g, ' ').trim(), box: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null }
  })

test('7b. odrzucone pole: godzina „99”, długość „0”', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await openBlock(page, 'r3')
  const start = page.getByTestId('block-start')
  const before = await start.inputValue()
  await start.fill('99')
  await S(page, '97-blad-godzina-99-wpisana', 'pole odrzucone', 'Panel bloku: w polu godziny startu wpisane „99” (jeszcze w polu).', { before })
  await page.getByTestId('block-name').click()
  await S(page, '98-blad-godzina-99-po-opuszczeniu', 'pole odrzucone', 'Po opuszczeniu pola godziny z wpisanym „99” (dotknięcie pola nazwy): gdzie stoi komunikat, co jest w polu.', { startAfter: await start.inputValue(), hint: await page.getByTestId('block-draft-hint').textContent({ timeout: 500 }).catch(() => null), hint2: await page.getByTestId('step-time-hint').textContent({ timeout: 500 }).catch(() => null) })
  const dur = page.getByTestId('block-duration')
  await dur.fill('0')
  await page.getByTestId('block-name').click()
  await S(page, '99-blad-dlugosc-0', 'pole odrzucone', 'Panel bloku po wpisaniu długości „0” i opuszczeniu pola.', { durAfter: await dur.inputValue() })
  await start.fill('2500')
  await page.getByTestId('block-name').click()
  await S(page, '99b-blad-godzina-2500', 'pole odrzucone', 'Godzina „2500” w polu startu po opuszczeniu pola.', { startAfter: await start.inputValue() })
})

test('7c. pierwszy start: ekran logowania i wyboru folderu przed połączeniem', async ({ page }) => {
  const srv = await startPhoneServer()
  try {
  seedDrive(srv.drive, FOLDER, { today: [] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  await page.addInitScript((cfg) => void ((window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  await page.setViewportSize({ width: 390, height: 844 })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 47, bottom: 34, left: 0, right: 0 } } as never)
  await page.goto(`${srv.url}/index.html`)
  await expect(page.getByTestId('phone-signin')).toBeVisible()
  await S(page, '100-start-logowanie', 'pierwszy start', 'Pierwszy ekran po uruchomieniu (przed logowaniem): przycisk „phone-signin”.', {})
  await page.getByTestId('phone-signin').click()
  await expect(page.getByTestId('phone-folder-connect')).toBeVisible()
  await S(page, '101-start-wybor-folderu', 'pierwszy start', 'Po „Zaloguj”: ekran wyboru folderu OneDrive, przed „phone-folder-connect”.', {})
  await page.getByTestId('phone-folder-connect').click()
  await settle(page)
  await S(page, '102-start-po-polaczeniu', 'pierwszy start', 'Tuż po „Połącz” z folderem (pierwsza synchronizacja / Dziś).', {})
  await expect(page.getByTestId('page-today')).toBeVisible()
  await S(page, '103-start-dzis-pierwszy', 'pierwszy start', 'Pierwsze „Dziś” po połączeniu (puste dane).', {})
  } finally {
    // Serwer tego testu nie jest na liście `closePhones` – zamyka się także po nieudanym kroku.
    await srv.close()
  }
})

// ───────────────────────── 8. Dostępność ─────────────────────────
test('8. dostępność: atrybuty, fokus, tryby kolorów', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  const doc = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    viewport: document.querySelector('meta[name="viewport"]')?.getAttribute('content'),
    colorScheme: document.querySelector('meta[name="color-scheme"]')?.getAttribute('content'),
    title: document.title,
    rootColorScheme: getComputedStyle(document.documentElement).colorScheme,
    textSizeAdjust: getComputedStyle(document.documentElement).getPropertyValue('-webkit-text-size-adjust'),
    bodyFont: getComputedStyle(document.body).fontFamily,
    bodyFontSizePx: getComputedStyle(document.body).fontSize,
    userZoomAllowed: false
  }))
  const aud: Record<string, unknown> = { doc }
  const A1 = await S(page, '110-dost-dzis-plan-poranny', 'dostępność', 'Dziś zaraz po starcie (plan poranny rozwinięty) – do audytu kontrolek.', { doc })
  await foldMorning(page)
  const A2 = await S(page, '111-dost-dzis', 'dostępność', 'Dziś po zwinięciu planu porannego – audyt kontrolek.', {})
  aud.nav = await page.evaluate(() => {
    const nav = document.querySelector('[data-testid="phone-nav"]')
    const items = [...document.querySelectorAll('[data-testid^="phone-nav-"]')].filter((e) => ['today', 'week', 'quick', 'requests', 'search', 'more'].includes(e.getAttribute('data-testid')!.replace('phone-nav-', '')))
    return {
      navTag: nav?.tagName, navRole: nav?.getAttribute('role'), navLabel: nav?.getAttribute('aria-label'),
      items: items.map((e) => ({ id: e.getAttribute('data-testid'), tag: e.tagName.toLowerCase(), role: e.getAttribute('role'), ariaCurrent: e.getAttribute('aria-current'), ariaSelected: e.getAttribute('aria-selected'), ariaPressed: e.getAttribute('aria-pressed'), label: e.getAttribute('aria-label'), text: (e.textContent ?? '').trim() }))
    }
  })
  // menu dolne na innym ekranie – aria-current
  await go(page, 'requests')
  aud.navOnRequests = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="phone-nav-"]')].map((e) => `${e.getAttribute('data-testid')}:${e.getAttribute('aria-current') ?? '-'}/${e.getAttribute('aria-selected') ?? '-'}`))
  const A3 = await S(page, '112-dost-sprawy', 'dostępność', 'Sprawy – audyt kontrolek.', {})
  await go(page, 'today')
  await openBlock(page, 'r3')
  const A4 = await S(page, '113-dost-panel-bloku', 'dostępność', 'Panel bloku – audyt kontrolek.', {})
  aud.blockSheet = await page.evaluate(() => {
    const s = document.querySelector('[data-testid="phone-block-sheet"]')
    const d = s?.querySelector('[role="dialog"]') ?? s?.closest('[role="dialog"]') ?? s
    return { tag: d?.tagName, role: d?.getAttribute('role'), ariaModal: d?.getAttribute('aria-modal'), ariaLabel: d?.getAttribute('aria-label'), ariaLabelledby: d?.getAttribute('aria-labelledby') }
  })
  await closeSheet(page)
  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('phone-quick-sheet')).toBeVisible()
  const A5 = await S(page, '114-dost-szybki-wpis', 'dostępność', 'Arkusz „+” – audyt kontrolek.', {})
  aud.quick = await page.evaluate(() => {
    const s = document.querySelector('[data-testid="phone-quick-sheet"]')
    const d = s?.matches('[role="dialog"]') ? s : s?.querySelector('[role="dialog"]') ?? s?.closest('[role="dialog"]')
    const inp = document.querySelector('[data-testid="quick-title"]')
    return { sheetRole: d?.getAttribute('role') ?? null, ariaModal: d?.getAttribute('aria-modal') ?? null, ariaLabel: d?.getAttribute('aria-label') ?? null, inputLabel: inp?.getAttribute('aria-label') ?? null, inputPlaceholder: inp?.getAttribute('placeholder') ?? null, inputType: inp?.getAttribute('type') ?? inp?.tagName, inputFont: inp ? getComputedStyle(inp).fontSize : null, inert: [...document.querySelectorAll('[inert]')].map((e) => e.getAttribute('data-testid') ?? e.tagName), ariaHidden: [...document.querySelectorAll('[aria-hidden="true"]')].map((e) => e.getAttribute('data-testid') ?? e.tagName).slice(0, 8) }
  })
  // pułapka fokusu: Tab 14 razy – czy fokus wychodzi poza arkusz
  const trail: string[] = []
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab')
    trail.push(await page.evaluate(() => { const a = document.activeElement; const inSheet = !!a?.closest('[data-testid="phone-quick-sheet"], [data-testid="phone-quick-backdrop"]'); return `${a?.getAttribute('data-testid') ?? a?.tagName}${inSheet ? '' : ' (POZA arkuszem)'}` }))
  }
  aud.focusTrail = trail
  await page.keyboard.press('Escape')
  aud.escClosesQuick = (await page.getByTestId('phone-quick-sheet').count()) === 0
  // zbiorczo z JSON-ów
  const pick = (a: Audit) => ({ bezNazwy: a.controls.filter((c) => !c.name).map((c) => `${c.tag}[${c.testId}] ${c.box.w}×${c.box.h}`), malePole: a.controls.filter((c) => !c.disabled && (c.hitW < 44 || c.hitH < 44)).map((c) => `${c.testId || c.tag}:"${c.name.slice(0, 20)}" pole ${c.hitW}×${c.hitH}`), kontrast: a.lowContrast.map((l) => `"${l.text}" ${l.ratio}:1 ${l.color} na ${l.background} ${l.fontPx}px`) })
  aud.screens = { dzisPlanPoranny: pick(A1), dzis: pick(A2), sprawy: pick(A3), panelBloku: pick(A4), szybkiWpis: pick(A5) }
  // tryby kolorów
  await page.emulateMedia({ colorScheme: 'light' })
  await go(page, 'today')
  const light = await page.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, fg: getComputedStyle(document.body).color, shellBg: getComputedStyle(document.querySelector('[data-testid="phone-shell"]')!).backgroundColor }))
  await S(page, '115-dost-dzis-tryb-jasny', 'emulateMedia colorScheme: light', 'Dziś po przełączeniu systemu na tryb jasny.', { light })
  await page.emulateMedia({ colorScheme: 'dark' })
  const dark = await page.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, fg: getComputedStyle(document.body).color }))
  await S(page, '116-dost-dzis-tryb-ciemny', 'emulateMedia colorScheme: dark', 'Dziś w trybie ciemnym.', { dark })
  await page.emulateMedia({ forcedColors: 'active' }).catch(() => undefined)
  await S(page, '117-dost-dzis-kolory-wymuszone', 'forced-colors: active', 'Dziś przy wymuszonych kolorach (wysoki kontrast systemu, jeśli emulacja dostępna).', {})
  await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'reduce' })
  writeFileSync(join(PRZEGLAD, G, 'dostepnosc.json'), JSON.stringify(aud, null, 1))
})
