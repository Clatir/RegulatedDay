/**
 * Paczka H przeglądu intuicyjności (1.61.0), część komputera:
 * - UX-PC-7 (D1009): „Tydzień” przy 1280 i 860 px – żadna godzina kafelka nie jest ucięta („08:0…”): jest cała albo jej nie ma;
 * - UX-PC-16 (D1010): „Dziś” w oknie węższym niż 1000 px – panel bloku jest nakładką nad osią (oś zostaje na całą szerokość), szersze okno – kolumna jak dotąd
 *   (UX1.4: oś tej samej szerokości przy panelu bloku i panelu „Dzień”);
 * - UX-PC-17 (D1011): oś „Dziś” jest jednym przystankiem Tab, ↑ / ↓ przechodzą między blokami (fokus i zaznaczenie razem), Enter otwiera panel; po Esc Tab
 *   idzie do kosztu bloku z obrysem (1.61.0-DW.3).
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { defaultTemplates, firstComputerRecords } from '../../src/shared/model/defaults'
import { DEFAULT_GENERAL, rdFrom } from '../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { paths } from '../../src/shared/data/paths'
import { launch, logicalToday, openBlock, withMainLog } from './app'

const write = (dir: string, rel: string, value: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}

/** Zasiew: dziś dwa krótkie bloki równolegle o 5:00 (koszt tylko po najechaniu), dwa bloki równolegle o 6:00 (wąskie kafelki) i pięć bloków jeden po drugim z różnymi nazwami. */
function seed(dir: string): { today: string } {
  const today = logicalToday()
  const zwykly = { ...DEFAULT_SETTINGS.dayTypes.zwykly, bedtimeMin: 27 * 60 + 59 }
  const settings = { ...DEFAULT_SETTINGS, dayTypes: { ...DEFAULT_SETTINGS.dayTypes, zwykly } }
  const records = firstComputerRecords({ settings, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} }, Date.now(), 'seed')
  for (const r of records) write(dir, r.rel, r.value)
  const b = (id: string, h: number, m: number, dur: number, cat: string, extra: Record<string, unknown> = {}) => ({ id, categoryId: cat, startMin: h * 60 + m, durationMin: dur, fixed: false, ...extra })
  const sessions = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
  write(dir, paths.day(today), {
    schema: 1,
    date: today,
    dayType: 'zwykly',
    wakeMin: 4 * 60,
    sessions,
    blocks: [b('h1', 5, 0, 15, 'analiza', { name: 'Krótki pierwszy' }), b('h2', 5, 0, 15, 'nauka', { name: 'Krótki drugi', alongside: 'h1' }), b('p1', 6, 0, 90, 'analiza', { name: 'Raport miesięczny' }), b('p2', 6, 0, 90, 'nauka', { name: 'Kurs angielskiego', alongside: 'p1' }), b('a1', 8, 0, 60, 'analiza', { name: 'Raport tygodniowy' }), b('a2', 9, 30, 60, 'nauka', { name: 'Kurs angielskiego' }), b('a3', 11, 0, 60, 'projekty', { name: 'Ogród na balkonie' }), b('a4', 13, 0, 60, 'inne', { name: 'Rozmowa kwartalna' }), b('a5', 15, 0, 60, 'analiza', { name: 'Przegląd notatek' })]
  })
  return { today }
}

async function start(width: number): Promise<{ app: Awaited<ReturnType<typeof launch>>['app']; page: Page; userData: string; today: string }> {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-intuicyjnosc-'))
  const days = seed(dataDir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir, RD_WORK_AREA: `${width}x800` } })
  return { app, page, userData, ...days }
}

for (const width of [1280, 860]) {
  test(`UX-PC-7 (D1009): „Tydzień” przy ${width} px – godzina kafelka jest cała albo jej nie ma`, async () => {
    const { app, page, userData, today } = await start(width)
    try {
      await withMainLog(userData, async () => {
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await page.getByTestId('nav-week').click()
        await expect(page.getByTestId('week')).toBeVisible()
        await expect(page.getByTestId(`week-block-${today}-a1`)).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId(`week-block-${today}-p2`)).toBeAttached()
        // Wąska szerokość: obok siebie tło szerokości kolumny; wszystkie wiersze godzin sprawdzone naraz.
        await expect
          .poll(async () =>
            page.evaluate(() => {
              const rows = [...document.querySelectorAll<HTMLElement>('[data-testid^="week-hours-"]')]
              const hidden = rows.filter((r) => r.querySelector('[data-tile-time]')?.hasAttribute('data-hidden')).length
              // Godzina pokazana: wiersz nie wystaje poza swoją szerokość (nie ma „08:0…”).
              const cut = rows.filter((r) => !r.querySelector('[data-tile-time]')?.hasAttribute('data-hidden') && r.scrollWidth > r.clientWidth + 1).map((r) => r.getAttribute('data-testid'))
              return { rows: rows.length, hidden, cut }
            })
          )
          .toMatchObject({ cut: [] })
        // Dwa kafelki obok siebie są za wąskie na godzinę – ustępuje, a wiersze zostają (kafelek niesie nazwę).
        await expect(page.locator(`[data-testid="week-hours-${today}-p2"] [data-tile-time][data-hidden="true"]`)).toHaveCount(1)
        // Godzina zawsze w podpowiedzi kafelka.
        await expect(page.getByTestId(`week-block-${today}-p2`)).toHaveAttribute('title', /06:00–07:30/)
        // Nagłówek dnia: regeneracja z minimum w nawiasie, granica z kreską zamiast „brak danych”.
        await expect(page.getByTestId(`week-regen-${today}`)).toHaveText(/^regeneracja\s\d+\smin(\s✓)?\s\(minimum\s\d+\)$/)
      })
    } finally {
      await app.close()
    }
  })
}

test('UX-PC-16 (D1010): „Dziś” w oknie węższym niż 1000 px – panel bloku to nakładka nad osią, w szerokim oknie kolumna', async () => {
  for (const width of [860, 1280]) {
    const { app, page, userData } = await start(width)
    try {
      await withMainLog(userData, async () => {
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        const win = await page.evaluate(() => window.innerWidth)
        const axisBox = async () => (await page.getByTestId('timeline-axis').boundingBox())!
        const closedAxis = await axisBox()
        await page.getByTestId('block-a2').scrollIntoViewIfNeeded()
        await openBlock(page.getByTestId('block-a2'))
        const editor = page.getByTestId('block-editor')
        await expect(editor).toBeVisible()
        const panel = (await editor.boundingBox())!
        const axis = await axisBox()
        if (width < 1000) {
          // Oś na całą szerokość pod spodem: co najmniej 55 % okna (kolumna bloków bez menu i pasów energii; bez nakładki 193 px = 22 %), szersza niż przy panelu bocznym „Dzień”, a panel nad jej prawą częścią.
          expect(axis.width).toBeGreaterThanOrEqual(0.55 * win)
          expect(axis.width).toBeGreaterThanOrEqual(closedAxis.width - 1)
          expect(axis.x + axis.width).toBeGreaterThan(panel.x + 20)
          expect(panel.x + panel.width).toBeLessThanOrEqual(win + 1)
          // Nad osią w osi z: klik w jej miejsce pod panelem trafia w panel.
          const top = await page.evaluate(([x, y]) => (document.elementFromPoint(x, y) as HTMLElement | null)?.closest('[data-testid="block-editor"]') != null, [panel.x + 40, panel.y + 40] as const)
          expect(top).toBe(true)
          // Inny blok widoczny obok nakładki przełącza panel.
          await openBlock(page.getByTestId('block-a3'))
          await expect(page.getByTestId('block-a3')).toHaveAttribute('data-selected', 'true')
          await expect(page.getByTestId('block-a2')).not.toHaveAttribute('data-selected', 'true')
          await expect(editor).toBeVisible()
          // Esc zamyka panel; wraca panel boczny „Dzień” (kolumna, jak dotąd).
          await page.keyboard.press('Escape')
          await expect(editor).toHaveCount(0)
          await expect(page.getByTestId('day-side')).toBeVisible()
          // „Zamknij” też.
          await openBlock(page.getByTestId('block-a2'))
          await expect(editor).toBeVisible()
          await page.getByTestId('block-editor-close').click()
          await expect(editor).toHaveCount(0)
          // Bez otwartego bloku – panel boczny „Dzień” jak dotąd, kolumna obok osi (oś jak przed otwarciem bloku).
          const side = (await page.getByTestId('day-side').boundingBox())!
          const resting = await axisBox()
          expect(resting.x + resting.width).toBeLessThanOrEqual(side.x + 1)
          expect(Math.abs(resting.width - closedAxis.width)).toBeLessThan(2)
        } else {
          // Szerokie okno: panel jest kolumną, która zabiera osi miejsce.
          expect(axis.x + axis.width).toBeLessThanOrEqual(panel.x + 1)
          // UX1.4: tyle samo co panel „Dzień” – panel tej samej szerokości, oś (i przewijany dzień) nie zmienia szerokości przy otwarciu i zamknięciu bloku.
          const dayScroll = async () => (await page.getByTestId('day-scroll').boundingBox())!.width
          const openScroll = await dayScroll()
          expect(Math.abs(axis.width - closedAxis.width)).toBeLessThan(1)
          await page.keyboard.press('Escape')
          await expect(editor).toHaveCount(0)
          const side = (await page.getByTestId('day-side').boundingBox())!
          expect(Math.abs(side.width - panel.width)).toBeLessThan(1)
          expect(Math.abs((await dayScroll()) - openScroll)).toBeLessThan(1)
          expect(Math.abs((await axisBox()).width - closedAxis.width)).toBeLessThan(1)
        }
      })
    } finally {
      await app.close()
    }
  }
})

test('UX-PC-17 (D1011): oś „Dziś” to jeden przystanek Tab; ↑ / ↓ przechodzą między blokami, Enter otwiera panel', async () => {
  const { app, page, userData } = await start(1280)
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-a1')).toBeVisible({ timeout: 30_000 })
      // Roving: dokładnie jeden kafelek ma tabindex 0, reszta -1.
      const stops = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-axis="true"] [data-tile-id]')].map((t) => `${t.dataset.tileId}:${t.tabIndex}`))
      await expect.poll(async () => (await stops()).filter((s) => s.endsWith(':0')).length).toBe(1)
      // Tab od wejścia na „Dziś” (od ostatniego kroku menu bocznego; karta planu porannego zwinięta, jak po porannym zatwierdzeniu) dochodzi do osi w rozsądnej liczbie kroków.
      await page.getByTestId('morning-toggle').click()
      await page.getByTestId('menu-hide').focus()
      let steps = 0
      for (; steps < 25; steps++) {
        await page.keyboard.press('Tab')
        if (await page.evaluate(() => document.activeElement?.closest('[data-axis="true"]') != null && document.activeElement?.hasAttribute('data-tile-id'))) break
      }
      expect(steps).toBeLessThan(20)
      const focused = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.tileId ?? null)
      const first = (await focused())!
      expect(first).toMatch(/^[aph]\d$/)
      // Z kafelka-przystanku najwyżej dwa Taby (jego koszt, potem wyjście) i fokus jest poza osią – nie przechodzi po kolejnych blokach ani ich kosztach.
      // W osi dokładnie jeden koszt jest przystankiem Tab i należy do kafelka-przystanku (klik myszą działa na każdym).
      const stopCosts = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-axis="true"] [data-cost-of]')].filter((c) => c.tabIndex >= 0).map((c) => c.closest<HTMLElement>('[data-tile-id]')?.dataset.tileId))
      expect(await stopCosts()).toEqual([first])
      const inAxis = () => page.evaluate(() => document.activeElement?.closest('[data-axis="true"]') != null)
      let tabs = 0
      do {
        await page.keyboard.press('Tab')
        tabs++
      } while ((await inAxis()) && tabs < 5)
      expect(tabs).toBeLessThanOrEqual(2)
      expect(await inAxis()).toBe(false)
      // Wstecz: Shift+Tab, aż fokus będzie na kafelku osi (najpierw koszt przystanku, jeśli ma – fokus z klawiatury go pokazuje – potem kafelek).
      for (let k = 0; k < tabs && (await focused()) == null; k++) await page.keyboard.press('Shift+Tab')
      expect(await focused()).toBe(first)
      // ↓ zaznacza następny blok i niesie fokus; panel otwarty na nim.
      await page.getByTestId('block-a2').focus()
      await page.keyboard.press('ArrowDown')
      await expect(page.getByTestId('block-a3')).toHaveAttribute('data-selected', 'true')
      expect(await focused()).toBe('a3')
      // Z przystankiem przechodzi jego koszt.
      expect(await stopCosts()).toEqual(['a3'])
      await expect(page.getByTestId('block-editor')).toBeVisible()
      // ↑ wraca; fokus i zaznaczenie idą razem; kafelek z fokusem ma tabindex 0.
      await page.keyboard.press('ArrowUp')
      await expect(page.getByTestId('block-a2')).toHaveAttribute('data-selected', 'true')
      expect(await focused()).toBe('a2')
      expect((await stops()).filter((s) => s.endsWith(':0'))).toEqual(['a2:0'])
      // Na końcu listy strzałka nic nie zmienia.
      await page.getByTestId('block-a5').focus()
      await page.keyboard.press('ArrowDown')
      expect(await focused()).toBe('a5')
      // Ctrl+strzałka i Shift+strzałka nie przechodzą (Shift rozszerza zaznaczenie – skrót zaznaczenia zostaje).
      await page.getByTestId('block-a2').focus()
      await page.keyboard.press('Control+ArrowDown')
      expect(await focused()).toBe('a2')
      // Enter otwiera panel bloku z fokusem (zamknięty Esc, potem znowu Enter).
      // T5851: fokus przewijał dzień pod nieruchomą myszą i pasy B+ wjeżdżały pod nią – samo wejście otwierało okienko, a jego Esc zamykał je zamiast panelu.
      expect(await page.getByTestId('band-tip').count()).toBe(0)
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      await page.getByTestId('block-a4').focus()
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('block-a4')).toHaveAttribute('data-selected', 'true')
      await expect(page.getByTestId('block-editor')).toBeVisible()
      // 1.61.0-DW.3: Esc zamyka panel, obrys zostaje na bloku – następny Tab idzie do jego kosztu (nie do bloku najbliższego „teraz”), kolejny poza oś.
      // Dwa bloki: przystanek z reguły (trwający / pierwszy od teraz) nie może być oboma.
      const costFocused = () => page.evaluate(() => (document.activeElement?.hasAttribute('data-cost-of') ? (document.activeElement.closest<HTMLElement>('[data-tile-id]')?.dataset.tileId ?? null) : null))
      for (const id of ['a4', 'a2']) {
        if (id !== 'a4') {
          await page.getByTestId(`block-${id}`).focus()
          await page.keyboard.press('Enter')
          await expect(page.getByTestId('block-editor')).toBeVisible()
        }
        await page.keyboard.press('Escape')
        await expect(page.getByTestId('block-editor')).toHaveCount(0)
        expect(await focused()).toBe(id)
        await page.keyboard.press('Tab')
        expect(await costFocused()).toBe(id)
        await page.keyboard.press('Tab')
        expect(await inAxis()).toBe(false)
      }
    })
  } finally {
    await app.close()
  }
})

test('UX-PC-17 (D1011): kafelek obok drugiego (koszt widoczny tylko po najechaniu) – Tab z kafelka-przystanku dochodzi do jego kosztu, drugi Tab wychodzi z osi', async () => {
  const { app, page, userData } = await start(1280)
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const tile = page.getByTestId('block-h2')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      // Zaznaczony blok jest przystankiem osi.
      await openBlock(tile)
      await expect(tile).toHaveAttribute('data-selected', 'true')
      const cost = page.getByTestId('block-h2-cost')
      await expect(cost).toHaveAttribute('data-place', 'hover')
      // Klik myszą daje kafelkowi fokus, ale nie pokazuje kosztu: po odsunięciu myszy etykieta jest ukryta (bez ręcznego blur).
      await page.mouse.move(2, 2)
      await expect(cost).toHaveCSS('opacity', '0')
      // Fokus z klawiatury (Shift+Tab poza kafelek i Tab z powrotem) pokazuje koszt.
      await page.keyboard.press('Shift+Tab')
      await expect(tile).not.toBeFocused()
      await page.keyboard.press('Tab')
      await expect(tile).toBeFocused()
      await expect(cost).toHaveCSS('opacity', '1')
      await page.keyboard.press('Tab')
      await expect(cost).toBeFocused()
      await expect(cost).toHaveCSS('opacity', '1')
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => document.activeElement?.closest('[data-axis="true"]') != null)).toBe(false)
    })
  } finally {
    await app.close()
  }
})
