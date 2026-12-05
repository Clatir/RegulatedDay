/**
 * Przegląd intuicyjności – komputer, grupa „pc-pasek”: pasek pulpitu, panel ikony, „Do skrzynki”, okno główne przy różnych
 * szerokościach i skalowaniu. Przechodzenie ekranów ze zrzutami i pomiarem (nie test regresji). Tylko z RD_PRZEGLAD=<folder>.
 */
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { logicalMinuteOf } from '../../src/shared/time/day'
import { dataOpen, launch, logicalToday, openBlock, settledBarBounds, viewPage, withMainLog } from './app'
import { PRZEGLAD, shot } from './przegladShot'
import { seedAwake } from './seedAwake'

test.skip(!PRZEGLAD, 'przegląd intuicyjności – tylko z RD_PRZEGLAD')
test.setTimeout(240_000)

const G = 'pc-pasek'
const BAR_TITLE = 'Regulated Day – pasek'
const PANEL_TITLE = 'Regulated Day – panel'

const win = (app: ElectronApplication, title: string) =>
  app.evaluate(({ BrowserWindow }, t) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === t)
    return w ? { visible: w.isVisible(), bounds: w.getBounds(), onTop: w.isAlwaysOnTop(), focusable: w.isFocusable() } : null
  }, title)

/** Rozmiar okna paska po ustaleniu się wysokości. */
async function barSize(app: ElectronApplication) {
  const b = await settledBarBounds(app)
  return { barWindow: { width: b.width, height: b.height } }
}

/** Zrzut strony paska z rozmiarem jego okna. */
async function barShot(app: ElectronApplication, bar: Page, name: string, opis: string, more: Record<string, unknown> = {}) {
  const size = await barSize(app)
  return shot(bar, G, name, opis, { ...size, ...more })
}

/** Opis kontrolek strony: napis, title, aria-label, rozmiar. */
const controls = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('button, [role="button"], input, [aria-label], [title]')]
      .filter((el) => el.getBoundingClientRect().width > 0)
      .map((el) => {
        const r = el.getBoundingClientRect()
        return {
          id: el.getAttribute('data-testid') ?? '',
          text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 50),
          aria: el.getAttribute('aria-label') ?? '',
          title: el.getAttribute('title') ?? '',
          w: Math.round(r.width),
          h: Math.round(r.height)
        }
      })
  )

// Notatki dopisują się do pliku: po nieudanym teście Playwright zaczyna nowy proces, a wcześniejsze notatki mają zostać.
const note = (k: string, v: unknown) => {
  const file = join(PRZEGLAD, G, '_notatki.json')
  mkdirSync(join(PRZEGLAD, G), { recursive: true })
  const was = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>) : {}
  writeFileSync(file, JSON.stringify({ ...was, [k]: v }, null, 1))
}

test('A0. Pasek bez folderu danych', async () => {
  const { app, page, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-desktop')).toBeVisible()
      await expect.poll(async () => (await win(app, BAR_TITLE))?.visible, { timeout: 30_000 }).toBe(true)
      await barShot(app, bar, '01-pasek-bez-folderu', 'Pasek pulpitu (strona paska) uruchomiony bez folderu danych (kreator pierwszego uruchomienia w oknie głównym): jedna linia.')
      note('A0-kontrolki', await controls(bar))
      note('A0-tekst', await bar.getByTestId('bar-desktop').innerText())
      await shot(page, G, '02-okno-glowne-bez-folderu', 'Okno główne bez folderu danych (kreator pierwszego uruchomienia).')
    })
  } finally {
    await app.close()
  }
})

/** Dzień testowy: blok do startu „teraz”, trzy późniejsze (w tym o długiej nazwie i 15-minutowy). */
function seedDay(dataDir: string) {
  const today = logicalToday()
  const now = logicalMinuteOf(today, Date.now())
  const start = Math.max(4 * 60 + 5, Math.floor((now - 10) / 5) * 5)
  seedAwake(dataDir, [
    { id: 'p', categoryId: 'inne', startMin: start, durationMin: 120, fixed: false, name: 'Pisanie raportu kwartalnego' },
    { id: 'z', categoryId: 'inne', startMin: start + 180, durationMin: 30, fixed: false, name: 'Zakupy spożywcze' },
    { id: 'd', categoryId: 'inne', startMin: start + 240, durationMin: 60, fixed: false, name: 'Przygotowanie bardzo długiej prezentacji dla zespołu projektowego o nowym kwartale' },
    { id: 'k', categoryId: 'inne', startMin: start + 320, durationMin: 15, fixed: false, name: 'Krótki telefon' }
  ])
  return { today, start }
}

test('A1. Pasek: dzień z blokami – stany', async () => {
  test.skip(logicalMinuteOf(logicalToday(), Date.now()) > 28 * 60 - 400, 'za późno w dobie logicznej')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-przeglad-pasek-'))
  seedDay(dataDir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      await expect.poll(async () => (await win(app, BAR_TITLE))?.visible, { timeout: 30_000 }).toBe(true)
      await expect(bar.getByTestId('bar-desktop')).toBeVisible()
      await dataOpen(page)
      await page.waitForTimeout(1500)
      note('A1-bez-biegnacego-tekst', await bar.getByTestId('bar-desktop').innerText())
      note('A1-bez-biegnacego-kontrolki', await controls(bar))
      await barShot(app, bar, '03-pasek-dzien-bez-biegnacego-bloku', 'Pasek pulpitu (strona paska) przy zasianym dniu z 4 blokami, żaden nie biegnie – po starcie aplikacji, bez żadnych kliknięć.')
      await shot(page, G, '04-okno-glowne-dzis-start', 'Okno główne „Dziś” 1400x900, zasiany dzień, nic nie biegnie.')

      const snap = async (key: string, file: string, opis: string) => {
        await page.waitForTimeout(900)
        note(`${key}-tekst`, (await bar.getByTestId('bar-desktop').innerText()).replace(/\n/g, ' | '))
        note(`${key}-kontrolki`, await controls(bar))
        await barShot(app, bar, file, opis)
      }
      // Hover na przycisku (podpowiedzi: pasek nie ma title – okno narzędziowe, D229).
      await bar.getByTestId('bar-start').hover()
      await barShot(app, bar, '05-pasek-hover-start', 'Pasek: kursor nad „Start: Pisanie raportu kwartalnego” (hover, czekanie na podpowiedź nie jest potrzebne – brak atrybutu title).', { titles: await bar.locator('[title]').count() })
      await bar.getByTestId('bar-drop').hover()
      await barShot(app, bar, '06-pasek-hover-woda', 'Pasek: kursor nad „💧 wypite”.')
      await bar.getByTestId('bar-close').hover()
      await expect(bar.getByTestId('bar-close-hint')).toBeVisible()
      note('A1-hint-x', await bar.getByTestId('bar-close-hint').innerText())
      await barShot(app, bar, '07-pasek-hover-krzyzyk', 'Pasek: kursor nad „×” – dymek „Schowaj pasek · Shift+× – zakończ aplikację” rysowany w stronie.')
      await bar.getByTestId('bar-open-main').hover()
      await barShot(app, bar, '08-pasek-hover-strzalka', 'Pasek: kursor nad „↗” (Otwórz okno główne) – czy pojawia się podpowiedź.')
      await bar.getByTestId('bar-drag').hover()
      await barShot(app, bar, '09-pasek-hover-uchwyt', 'Pasek: kursor nad uchwytem ⠿ (przeciągnij pasek).')
      await bar.locator('body').hover({ position: { x: 150, y: 30 } })
      await snap('A1-kursor-poza', '10-pasek-kursor-na-wolnym', 'Pasek: kursor na wolnym miejscu paska (uchwyt ⠿ pełny przy najechaniu na pasek).')

      // Menu „⋯”.
      await bar.getByTestId('bar-group-more').click()
      await expect(bar.getByTestId('bar-more-actions')).toBeVisible()
      await snap('A1-wiecej-nieb', '11-pasek-wiecej-bez-bloku', 'Pasek po kliknięciu „⋯” przy dniu bez biegnącego bloku.')
      await bar.getByTestId('bar-group-more').click()

      // Start z paska.
      await bar.getByTestId('bar-start').click()
      await expect(bar.getByTestId('bar-pause')).toBeVisible({ timeout: 15_000 })
      await snap('A1-trwa', '12-pasek-blok-trwa', 'Pasek po kliknięciu „Start: Pisanie raportu kwartalnego” – blok trwa (nazwa, czas, przyciski).')
      await shot(page, G, '13-okno-glowne-blok-trwa', 'Okno główne „Dziś” po starcie bloku z paska pulpitu.')
      await bar.getByTestId('bar-group-more').click()
      await snap('A1-trwa-wiecej', '14-pasek-trwa-wiecej', 'Pasek: blok trwa, rozwinięte „⋯”.')
      const cost = bar.getByTestId('bar-group-cost')
      if (await cost.count()) {
        await cost.click()
        await snap('A1-koszt', '15-pasek-koszt', 'Pasek: „Koszt ▸” rozwinięty w pasku.')
        await bar.getByTestId('bar-cost-done').click()
      }
      await bar.getByTestId('bar-group-more').click().catch(() => undefined)
      await snap('A1-trwa-po-koszcie', '16-pasek-trwa-po-koszcie', 'Pasek po zamknięciu kosztu.')
      if (await bar.getByTestId('bar-extend').count()) {
        await bar.getByTestId('bar-extend').click()
        await snap('A1-przedluz', '17-pasek-przedluz', 'Pasek: „Przedłuż” rozwinięte.')
        await bar.getByTestId('bar-extend').click()
      }
      await bar.getByTestId('bar-pause').click()
      await expect(bar.getByTestId('bar-pause')).toHaveCount(0, { timeout: 15_000 })
      await snap('A1-pauza', '18-pasek-pauza', 'Pasek po kliknięciu „Pauza”.')
      await shot(page, G, '19-okno-glowne-pauza', 'Okno główne „Dziś”: blok w pauzie.')
      const mainVisible = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')!.isVisible())
      const hideMain = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')!.hide())

      // Kliknięcie „↗”: okno główne.
      await hideMain()
      await bar.getByTestId('bar-open-main').click()
      await expect.poll(mainVisible, { timeout: 10_000 }).toBe(true)
      note('A1-strzalka', 'Klik „↗” pokazał okno główne (isVisible true).')
      // Dwuklik na wolnym miejscu paska (D560).
      await hideMain()
      const free = await bar.evaluate(() => {
        const row = document.querySelector('[data-testid="bar-desktop"]')!.getBoundingClientRect()
        return { x: row.x + row.width - 60, y: row.y + 8 }
      })
      await bar.mouse.dblclick(free.x, free.y)
      await page.waitForTimeout(1500)
      note('A1-dwuklik-wolne', { oknoGlowneWidoczne: await mainVisible() })
      await bar.mouse.click(free.x, free.y)
      await page.waitForTimeout(800)
      note('A1-pojedynczy-klik-wolne', { oknoGlowneWidoczne: await mainVisible() })
      if (!(await mainVisible())) await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')!.show())

      // Woda: informacja zwrotna po kliknięciu.
      await snap('A1-po-dwukliku', '19b-pasek-po-dwukliku', 'Pasek po klikach na wolnym miejscu (pojedynczy i podwójny), blok w pauzie.')
      if (await bar.getByTestId('bar-drop').count()) await bar.getByTestId('bar-drop').click()
      await page.waitForTimeout(600)
      note('A1-woda-po-kliknieciu', (await bar.getByTestId('bar-desktop').innerText()).replace(/\n/g, ' | '))
      await barShot(app, bar, '20-pasek-po-kliknieciu-wypite', 'Pasek zaraz po kliknięciu „💧 wypite” (pauza trwa) – czy jest potwierdzenie.')

      // Wznów i zakończ blok: „Jak poszło?”.
      await bar.getByTestId('bar-start').click()
      await expect(bar.getByTestId('bar-finished')).toBeVisible({ timeout: 15_000 })
      await bar.getByTestId('bar-finished').click()
      await page.waitForTimeout(1500)
      await snap('A1-po-skonczylem', '21-pasek-po-skonczylem', 'Pasek po „Skończyłem: Pisanie raportu kwartalnego”: linia „Jak poszło?” i/lub „Cofnij”.')
      note('A1-po-skonczylem-linie', await bar.locator('[data-testid^="bar-line-"], [data-testid="bar-question"], [data-testid="bar-note-click"]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-testid')}: ${(e as HTMLElement).innerText.replace(/\n/g, ' | ')}`)))
      await shot(page, G, '22-okno-glowne-po-skonczylem', 'Okno główne „Dziś” po zakończeniu bloku z paska.')
    })
  } finally {
    await app.close()
  }
})

test('A2. Pasek: ocena z biegu, rozwinięcia „⋯”, „Dalej”, „Koniec pracy”, linia przesunięcia', async () => {
  test.skip(logicalMinuteOf(logicalToday(), Date.now()) > 28 * 60 - 400, 'za późno w dobie logicznej')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-przeglad-pasek2-'))
  seedDay(dataDir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-start')).toBeVisible({ timeout: 30_000 })
      await dataOpen(page)
      const snap = async (key: string, file: string, opis: string) => {
        await page.waitForTimeout(900)
        note(`${key}-tekst`, (await bar.getByTestId('bar-desktop').innerText()).replace(/\n/g, ' | '))
        note(`${key}-kontrolki`, await controls(bar))
        await barShot(app, bar, file, opis)
      }
      await bar.getByTestId('bar-start').click()
      await expect(bar.getByTestId('bar-pause')).toBeVisible({ timeout: 15_000 })
      // Rozwinięcia „⋯”.
      await bar.getByTestId('bar-group-more').click()
      const more = bar.getByTestId('bar-group-more')
      const openMore = async () => {
        for (let i = 0; i < 3 && !(await bar.getByTestId('bar-more-actions').count()); i++) {
          await more.click()
          await page.waitForTimeout(500)
        }
        await expect(bar.getByTestId('bar-more-actions')).toBeVisible()
      }
      const sub = async (id: string, key: string, file: string, opis: string) => {
        await openMore()
        await bar.getByTestId(id).click()
        await snap(key, file, opis)
        note(`${key}-ukladanie`, `po rozwinięciu „⋯” ${(await bar.getByTestId('bar-more-actions').count()) ? 'zostaje' : 'znika'}; „⋯” aria-pressed=${await more.getAttribute('aria-pressed')}`)
      }
      await sub('bar-group-request', 'A2-prosba', '30-pasek-prosba', 'Pasek: „⋯” → „Prośba ▸” rozwinięte.')
      await sub('bar-group-signals', 'A2-sygnaly', '31-pasek-sygnaly', 'Pasek: „⋯” → „Sygnały ▸” rozwinięte.')
      await sub('bar-replan', 'A2-przestaw', '32-pasek-przestaw-plan', 'Pasek: „⋯” → „Przestaw plan” – warianty.')
      await openMore()
      await bar.getByTestId('bar-fewer').click()
      await snap('A2-mniej-pytan', '33-pasek-mniej-pytan', 'Pasek po kliknięciu „Mniej pytań” w „⋯”.')
      await openMore()
      if (await bar.getByTestId('bar-fewer').count()) await bar.getByTestId('bar-fewer').click()
      await openMore()
      await bar.getByTestId('bar-water').click()
      await snap('A2-wypite-w-menu', '34-pasek-wypite-w-menu', 'Pasek po kliknięciu „Wypite” w „⋯” – czy jest potwierdzenie.')
      if ((await more.getAttribute('aria-pressed')) === 'true') await more.click()

      // Ocena z biegu wymaga min. 1 min biegu: czekamy na odliczanie, nie na stałą chwilę.
      await expect
        .poll(async () => {
          const t = (await bar.getByTestId('bar-countdown').innerText()).split(':').map(Number)
          return t.length === 3 ? t[0]! * 3600 + t[1]! * 60 + t[2]! : 99999
        }, { timeout: 120_000, intervals: [2_000] })
        .toBeLessThan(2 * 3600 - 65)
      await bar.getByTestId('bar-finished').click()
      await expect(bar.getByTestId('bar-line-felt')).toBeVisible({ timeout: 15_000 }).catch(() => undefined)
      await snap('A2-jak-poszlo', '35-pasek-jak-poszlo', 'Pasek po „Skończyłem” bloku, który biegł ponad minutę: linie po zakończeniu.')
      const lines = await bar.locator('[data-testid^="bar-line-"]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-testid')}: ${(e as HTMLElement).innerText.replace(/\n/g, ' | ')}`))
      note('A2-linie', lines)
      const feltBtn = bar.getByRole('button', { name: /lżej/ })
      if (await feltBtn.count()) {
        await feltBtn.first().click()
        await snap('A2-po-ocenie', '36-pasek-po-ocenie', 'Pasek po kliknięciu „lżej” w linii „Jak poszło?”.')
      }
      // „Dalej”/Start następnego i „Koniec pracy”.
      await bar.getByTestId('bar-end-work').click()
      await snap('A2-koniec-pracy', '37-pasek-koniec-pracy', 'Pasek po kliknięciu „Koniec pracy”.')
      await shot(page, G, '38-okno-glowne-po-koncu-pracy', 'Okno główne po „Koniec pracy” z paska.')
    })
  } finally {
    await app.close()
  }
})

test('A3. Pasek: linia przesunięcia po przeciągnięciu w oknie głównym; długa nazwa i blok 15 min na pasku', async () => {
  test.skip(logicalMinuteOf(logicalToday(), Date.now()) > 28 * 60 - 400, 'za późno w dobie logicznej')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-przeglad-pasek3-'))
  seedDay(dataDir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-start')).toBeVisible({ timeout: 30_000 })
      await dataOpen(page)
      const snap = async (key: string, file: string, opis: string) => {
        await page.waitForTimeout(900)
        note(`${key}-tekst`, (await bar.getByTestId('bar-desktop').innerText()).replace(/\n/g, ' | '))
        await barShot(app, bar, file, opis)
      }
      // Przeciągnięcie bloku „Zakupy spożywcze” w dół na „Przygotowanie…”: przesunięcie sąsiada.
      const z = page.getByTestId('block-z')
      await z.scrollIntoViewIfNeeded()
      const d = page.getByTestId('block-d')
      const zb = (await z.boundingBox())!
      const db = (await d.boundingBox())!
      note('A3-geometria', { z: zb, d: db })
      await page.mouse.move(zb.x + 14, zb.y + zb.height / 2)
      await page.mouse.down()
      await page.mouse.move(zb.x + 14, zb.y + zb.height / 2 + 10, { steps: 4 })
      await page.mouse.move(zb.x + 14, zb.y + zb.height / 2 + 143, { steps: 15 })
      await page.mouse.up()
      await page.waitForTimeout(1500)
      await shot(page, G, '40-okno-glowne-po-przeciagnieciu', 'Okno główne „Dziś” po przeciągnięciu bloku „Zakupy spożywcze” w dół o ok. 130 min, na „Krótki telefon”.')
      await snap('A3-po-przeciagnieciu', '41-pasek-po-przeciagnieciu', 'Pasek po przeciągnięciu bloku w oknie głównym: linia „Przesunięto N bloków · Cofnij”, jeśli jest.')
      // Długa nazwa na pasku: start bloku „Przygotowanie…”.
      await openBlock(page.getByTestId('block-d'))
      const start = page.getByTestId('block-timer-start')
      await expect(start).toBeVisible({ timeout: 15_000 })
      await shot(page, G, '42-okno-glowne-panel-dlugiej-nazwy', 'Okno główne: panel bloku o długiej nazwie („Przygotowanie bardzo długiej prezentacji…”).')
      await start.click()
      await expect(bar.getByTestId('bar-pause')).toBeVisible({ timeout: 15_000 })
      await snap('A3-dluga-nazwa', '43-pasek-dluga-nazwa', 'Pasek: biegnie blok o bardzo długiej nazwie (czy jest ucięta, co z „Dalej”).')
      note('A3-dluga-nazwa-ucieta', await bar.getByTestId('bar-block').evaluate((e) => ({ scrollW: e.scrollWidth, clientW: e.clientWidth, text: (e as HTMLElement).innerText })))
      // Blok 15 min: start.
      await bar.getByTestId('bar-finished').click()
      await page.waitForTimeout(800)
      const k = bar.getByTestId('bar-start')
      if (await k.count()) note('A3-po-dlugim-start', await k.innerText())
      await snap('A3-po-dlugim', '44-pasek-po-dlugim', 'Pasek po „Skończyłem” długo nazwanego bloku.')
    })
  } finally {
    await app.close()
  }
})

test('B. Panel ikony (zasobnik): stany i przyciski', async () => {
  test.skip(logicalMinuteOf(logicalToday(), Date.now()) > 28 * 60 - 400, 'za późno w dobie logicznej')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-przeglad-panel-'))
  seedDay(dataDir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-start')).toBeVisible({ timeout: 30_000 })
      await dataOpen(page)
      const mainWin = (fn: string) => app.evaluate(({ BrowserWindow }, f) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Regulated Day Test')!
        if (f === 'hide') w.hide()
        if (f === 'show') w.show()
        if (f === 'focus') w.focus()
        return w.isVisible()
      }, fn)
      const panelState = () => win(app, PANEL_TITLE)
      const openPanel = async () => {
        await page.evaluate(() => window.rd.barAction('openPanel'))
        await expect.poll(async () => (await panelState())?.visible, { timeout: 10_000 }).toBe(true)
        const p = await viewPage(app, 'panel')
        await expect(p.getByTestId('panel')).toBeVisible()
        await p.waitForTimeout(900)
        return p
      }
      const pshot = async (p: Page, key: string, file: string, opis: string) => {
        const st = await panelState()
        note(`${key}-tekst`, (await p.getByTestId('panel').innerText()).replace(/\n/g, ' | '))
        note(`${key}-kontrolki`, await controls(p))
        await shot(p, G, file, opis, { panelWindow: st ? { width: st.bounds.width, height: st.bounds.height, x: st.bounds.x, y: st.bounds.y } : null })
      }
      let p = await openPanel()
      await pshot(p, 'B-bez-bloku', '50-panel-bez-bloku', 'Panel ikony (strona panelu) otwarty z okna głównego (window.rd.barAction(\'openPanel\') – odpowiednik kliknięcia ikony), dzień bez biegnącego bloku.')
      await p.getByTestId('bar-group-more').click({ timeout: 3_000 }).catch(() => undefined)
      // Hover na stopce.
      await p.getByTestId('panel-quit').hover()
      await pshot(p, 'B-hover-zakoncz', '51-panel-hover-zakoncz', 'Panel: kursor nad „⏻ Zakończ aplikację” (stopka).')
      await p.getByTestId('panel-close').hover()
      await pshot(p, 'B-hover-x', '52-panel-hover-krzyzyk', 'Panel: kursor nad „×” w nagłówku (czy jest podpowiedź o Shift).')
      // Esc.
      await p.keyboard.press('Escape')
      await expect.poll(async () => (await panelState())?.visible).toBe(false)
      note('B-esc', 'Esc w panelu chowa panel (okno panelu niewidoczne).')
      // Blok trwa.
      await bar.getByTestId('bar-start').click()
      await expect(bar.getByTestId('bar-pause')).toBeVisible({ timeout: 15_000 })
      p = await openPanel()
      await pshot(p, 'B-trwa', '53-panel-blok-trwa', 'Panel ikony po starcie bloku z paska: blok trwa.')
      // Menu „⋯” w panelu.
      await p.getByTestId('bar-group-more').click()
      await pshot(p, 'B-trwa-wiecej', '54-panel-blok-trwa-wiecej', 'Panel: blok trwa, rozwinięte „⋯”.')
      await p.getByTestId('bar-group-more').click()
      // Pauza w panelu.
      await p.getByTestId('bar-pause').click()
      await expect(p.getByTestId('bar-pause')).toHaveCount(0, { timeout: 15_000 })
      await pshot(p, 'B-pauza', '55-panel-pauza', 'Panel ikony: blok w pauzie (po „Pauza” w panelu).')
      // Klik obok (focus na okno główne).
      await mainWin('focus')
      await page.waitForTimeout(1500)
      note('B-klik-obok', { panelWidocznyPoFokusieOknaGlownego: (await panelState())?.visible })
      if (!(await panelState())?.visible) p = await openPanel()
      // „Zamknij panel ×” (D558).
      await p.getByTestId('panel-close').click()
      await expect.poll(async () => (await panelState())?.visible).toBe(false)
      note('B-krzyzyk', 'Klik „×” panelu chowa panel; aplikacja działa dalej (okno główne i pasek widoczne).')
      p = await openPanel()
      // Klik na wolnym miejscu panelu (D558): okno główne.
      await mainWin('hide')
      const free = p.getByTestId('panel-bar').getByText('Bez bloku').first()
      if (await free.count()) await free.click()
      await page.waitForTimeout(1200)
      note('B-wolne-miejsce', { oknoGlowneWidoczne: await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Regulated Day Test')!.isVisible()), panelWidoczny: (await panelState())?.visible })
      await mainWin('show')
      p = (await panelState())?.visible ? p : await openPanel()
      // „Otwórz okno główne” w stopce.
      await mainWin('hide')
      await p.getByTestId('panel-open-main').click()
      await page.waitForTimeout(1200)
      note('B-otworz-glowne', { oknoGlowneWidoczne: await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Regulated Day Test')!.isVisible()), panelWidoczny: (await panelState())?.visible })
      if (!(await panelState())?.visible) p = await openPanel()
      // „Pasek pulpitu: schowaj”.
      await p.getByTestId('panel-bar-toggle').click()
      await expect.poll(async () => (await win(app, BAR_TITLE))?.visible).toBe(false)
      await p.waitForTimeout(900)
      await pshot(p, 'B-pasek-schowany', '56-panel-pasek-schowany', 'Panel po „▣ Pasek pulpitu: schowaj”: pasek schowany, panel mówi to linią „Pasek pulpitu schowany · Pokaż pasek”.')
      note('B-schowaj-pasek', { panelWidoczny: (await panelState())?.visible })
      await p.getByTestId('panel-bar-toggle').click()
      await expect.poll(async () => (await win(app, BAR_TITLE))?.visible, { timeout: 30_000 }).toBe(true)
      // Aplikacja zakończona z panelu – nie klikamy (kończyłoby test).
    })
  } finally {
    await app.close()
  }
})

test('C. „Do skrzynki”: okienko szybkiego wpisu i pole w pasku okna głównego', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-przeglad-quick-'))
  seedDay(dataDir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-quick')).toBeVisible({ timeout: 30_000 })
      await dataOpen(page)
      const QUICK = 'Regulated Day – do skrzynki'
      const qwin = () => win(app, QUICK)
      const tasks = () => {
        try {
          return readdirSync(join(dataDir, 'requests')).map((n) => JSON.parse(readFileSync(join(dataDir, 'requests', n), 'utf8')) as Record<string, unknown>).filter((r) => r.kind === 'task').map((r) => String(r.title))
        } catch {
          return []
        }
      }
      // Kliknięcie „+ Skrzynka” w pasku pulpitu: okienko.
      await bar.getByTestId('bar-quick').click()
      await expect.poll(async () => (await qwin())?.visible, { timeout: 10_000 }).toBe(true)
      note('C-klik-pasek', { okienkoWidoczne: true, bounds: (await qwin())!.bounds, naWierzchu: (await qwin())!.onTop })
      const q = await viewPage(app, 'quick' as 'bar').catch(async () => {
        for (const p of app.windows()) if ((await p.evaluate(() => document.documentElement.dataset.view).catch(() => null)) === 'quick') return p
        throw new Error('brak okna quick')
      })
      await expect(q.getByTestId('quick-title')).toBeVisible()
      const qshot = async (key: string, file: string, opis: string) => {
        const st = await qwin()
        note(`${key}-tekst`, (await q.getByTestId('quick').innerText()).replace(/\n/g, ' | '))
        await shot(q, G, file, opis, { quickWindow: st ? { width: st.bounds.width, height: st.bounds.height, widoczne: st.visible } : null })
      }
      await qshot('C-puste', '60-quick-puste', 'Okienko „Do skrzynki” otwarte kliknięciem „+ Skrzynka” w pasku pulpitu: puste pole, podpowiedź w polu.')
      note('C-kontrolki', await controls(q))
      // Podgląd dat.
      await q.getByTestId('quick-title').fill('Zadzwonić do serwisu !jutro @pt 30m')
      await expect(q.getByTestId('quick-preview')).toBeVisible()
      await qshot('C-podglad', '61-quick-podglad', 'Okienko: wpisano „Zadzwonić do serwisu !jutro @pt 30m” – pod polem podgląd rozpoznanych słów.')
      // Enter na pustym.
      await q.getByTestId('quick-title').fill('')
      await q.getByTestId('quick-title').press('Enter')
      await page.waitForTimeout(600)
      await qshot('C-enter-puste', '62-quick-enter-na-pustym', 'Okienko: Enter przy pustym polu.')
      note('C-enter-puste-okno', await qwin())
      // Wklejona lista.
      await q.getByTestId('quick-title').evaluate((el) => {
        const dt = new DataTransfer()
        dt.setData('text/plain', 'Kupić baterie\nOddać książki do biblioteki\nUmówić przegląd rowerów')
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
      })
      await page.waitForTimeout(500)
      await qshot('C-lista', '63-quick-wklejona-lista', 'Okienko: wklejono 3 linie – pytanie „Dodać 3 spraw?”.')
      await q.getByTestId('quick-title').press('Escape')
      await page.waitForTimeout(500)
      await qshot('C-lista-esc', '64-quick-po-esc-listy', 'Okienko po Esc na pytaniu o listę: czy to jeden tytuł, czy okno zamknięte.')
      note('C-lista-esc-okno', await qwin())
      await q.getByTestId('quick-title').fill('Zamówić filtr do wody')
      // Enter z tekstem: okno się chowa; co widać.
      await q.getByTestId('quick-title').press('Enter')
      await expect.poll(() => tasks()).toContain('Zamówić filtr do wody')
      await page.waitForTimeout(500)
      note('C-po-enter', { okno: await qwin(), polePoZapisie: await q.getByTestId('quick-title').inputValue().catch(() => null), tekst: (await q.getByTestId('quick').innerText().catch(() => '')).replace(/\n/g, ' | ') })
      // Okno schowane: jego strony nie da się sfotografować – zapis nie ma żadnego widocznego potwierdzenia (patrz notatka C-po-enter).
      // Gdzie to widać: Sprawy.
      await page.getByTestId('nav-requests').click({ timeout: 3_000 }).catch(() => undefined)
      // Esc na nowo otwartym.
      await page.evaluate(() => undefined)
      await app.evaluate(({ BrowserWindow }, t) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === t)!
        w.setAlwaysOnTop(true, 'floating')
        w.show()
        w.focus()
        w.webContents.send('rd:onQuickShown')
      }, QUICK)
      await q.getByTestId('quick-title').fill('nie zapisuj')
      await q.keyboard.press('Escape')
      await expect.poll(async () => (await qwin())?.visible).toBe(false)
      note('C-esc', { zapisane: tasks() })
      // Pole „+ Skrzynka” w pasku okna głównego.
      const mainBar = page.getByTestId('bar-main')
      await mainBar.getByTestId('bar-quick').click()
      await expect(mainBar.getByTestId('bar-quick-title')).toBeVisible()
      await mainBar.getByTestId('bar-quick-title').fill('Kupić kawę')
      await shot(page, G, '66-okno-glowne-pasek-skrzynka', 'Okno główne: pasek okna z rozwiniętym polem „+ Skrzynka” (wpisano „Kupić kawę”).')
      await mainBar.getByTestId('bar-quick-title').press('Enter')
      await page.waitForTimeout(800)
      await shot(page, G, '67-okno-glowne-pasek-po-zapisie', 'Okno główne: pasek okna zaraz po Enter w polu „+ Skrzynka”.')
      note('C-pasek-okna-po-enter', { tekst: (await mainBar.innerText()).replace(/\n/g, ' | '), zapisane: tasks() })
    })
  } finally {
    await app.close()
  }
})

/** Ekrany okna głównego przy danym rozmiarze ekranu (RD_WORK_AREA = piksele logiczne) i skalowaniu. */
async function screensAt(o: { prefix: string; w: number; h: number; scale?: number; bar?: boolean; label: string }) {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-przeglad-szer-'))
  seedDay(dataDir)
  const args = o.scale ? [`--force-device-scale-factor=${o.scale}`] : []
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir, RD_WORK_AREA: `${o.w}x${o.h}` }, args })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await dataOpen(page)
      await page.waitForTimeout(1200)
      const mainB = await app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Regulated Day Test')!
        return { bounds: w.getBounds(), content: w.getContentBounds() }
      })
      const dims = await page.evaluate(() => ({ innerW: window.innerWidth, innerH: window.innerHeight, dpr: window.devicePixelRatio }))
      note(`${o.prefix}-okno`, { ...mainB, ...dims })
      const where = `${o.label}; okno ${mainB.content.width}x${mainB.content.height}, dpr ${dims.dpr}`
      const nav = async (id: string) => {
        await page.getByTestId(`nav-${id}`).click()
        await page.waitForTimeout(900)
      }
      await shot(page, G, `${o.prefix}-01-dzis`, `„Dziś” (${where}); zasiany dzień: długa nazwa bloku, blok 15 min; bez otwartego panelu bloku.`)
      if (o.bar) {
        const bar = await viewPage(app, 'bar')
        await expect.poll(async () => (await win(app, BAR_TITLE))?.visible, { timeout: 30_000 }).toBe(true)
        await barShot(app, bar, `${o.prefix}-02-pasek-pulpitu`, `Pasek pulpitu (${where}), dzień bez biegnącego bloku.`, { dims: await bar.evaluate(() => ({ innerW: window.innerWidth, dpr: window.devicePixelRatio })) })
        await bar.getByTestId('bar-start').click()
        await expect(bar.getByTestId('bar-pause')).toBeVisible({ timeout: 15_000 })
        await barShot(app, bar, `${o.prefix}-03-pasek-blok-trwa`, `Pasek pulpitu (${where}), blok trwa.`)
        await bar.getByTestId('bar-group-more').click()
        await barShot(app, bar, `${o.prefix}-04-pasek-wiecej`, `Pasek pulpitu (${where}), blok trwa, rozwinięte „⋯”.`)
        await bar.getByTestId('bar-group-more').click()
      }
      const d = page.getByTestId('block-d')
      await d.scrollIntoViewIfNeeded()
      await openBlock(d)
      await expect(page.getByTestId('block-timer-start').or(page.getByTestId('block-pause'))).toBeVisible({ timeout: 15_000 })
      await page.waitForTimeout(600)
      await shot(page, G, `${o.prefix}-05-dzis-panel-dlugiej-nazwy`, `„Dziś” (${where}) z otwartym panelem bloku o długiej nazwie.`)
      const k = page.getByTestId('block-k')
      await k.scrollIntoViewIfNeeded()
      await openBlock(k)
      await page.waitForTimeout(700)
      await shot(page, G, `${o.prefix}-06-dzis-panel-15-min`, `„Dziś” (${where}) z otwartym panelem bloku 15 min („Krótki telefon”).`)
      await page.keyboard.press('Escape')
      await nav('week')
      await shot(page, G, `${o.prefix}-07-tydzien`, `„Tydzień” (${where}).`)
      await nav('requests')
      await shot(page, G, `${o.prefix}-08-sprawy`, `„Sprawy” (${where}).`)
      await nav('settings')
      await shot(page, G, `${o.prefix}-09-ustawienia`, `„Ustawienia” (${where}).`)
      await nav('stats')
      await page.waitForTimeout(1200)
      await shot(page, G, `${o.prefix}-10-statystyki`, `„Statystyki” (${where}).`)
    })
  } finally {
    await app.close()
  }
}

test.describe('E. Okno główne przy różnych szerokościach', () => {
  test.skip(logicalMinuteOf(logicalToday(), Date.now()) > 28 * 60 - 400, 'za późno w dobie logicznej')
  for (const w of [860, 1024, 1280, 1600]) {
    test(`E ${w}x800`, async () => {
      await screensAt({ prefix: `e${w}`, w, h: 800, label: `szerokość ${w} px, wysokość 800` })
    })
  }
})

test.describe('F. Skalowanie i mały ekran', () => {
  test.skip(logicalMinuteOf(logicalToday(), Date.now()) > 28 * 60 - 400, 'za późno w dobie logicznej')
  test('F 125% (1920x1080 → 1536x824)', async () => {
    await screensAt({ prefix: 'f125', w: 1536, h: 824, scale: 1.25, bar: true, label: 'skalowanie 125%, ekran 1920x1080' })
  })
  test('F 150% (1920x1080 → 1280x680)', async () => {
    await screensAt({ prefix: 'f150', w: 1280, h: 680, scale: 1.5, bar: true, label: 'skalowanie 150%, ekran 1920x1080' })
  })
  test('F laptop 1366x768 100%', async () => {
    await screensAt({ prefix: 'f1366', w: 1366, h: 720, bar: true, label: 'ekran 1366x768 (obszar roboczy 1366x720), 100%' })
  })
})
