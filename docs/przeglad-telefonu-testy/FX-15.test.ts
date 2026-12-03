// FX-15 – docelowo: tests/e2e-mobile/ (np. tests/e2e-mobile/calendar-cells.spec.ts; importy jak z tego katalogu).
// Uruchomienie (po npm run build:mobile:e2e): npx playwright test -c playwright.mobile.config.ts tests/e2e-mobile/<plik> (WebKit: RD_PHONE_BROWSER=webkit)
// Na fa5417cc pada (375 px, grudzień 2026, dziś 3.12):
//   Chromium: Error: numer dnia zachodzi na kropkę energii – 22 dni 10–31, np. "2026-12-10: 185 > 182" (prawa krawędź numeru > lewa krawędź kropki month-energy-)
//   WebKit:   to samo, np. "2026-12-10: 182 > 177"
//   Druga asercja (gdy numer się nie nakłada): ucięte "+2 sesje" 47>33, "święto UK" 52>33, "skrócona sesja UK" 88>33 (scrollWidth > clientWidth).
// Druga asercja (nic nieucięte) to propozycja układu komórki – decyzja użytkownika; pierwsza (nakładanie) to błąd wyglądu.
import { expect, test, type Page } from '@playwright/test'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
let srv: PhoneServer

const BLOCKS = {
  today: [
    { id: 'b1', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'b2', categoryId: 'sesja', name: 'Sesja nauki', startMin: 27 * 60, durationMin: 90, fixed: true, origin: 'user' }
  ]
}

async function open(page: Page): Promise<string> {
  srv = await startPhoneServer()
  const { today } = seedDrive(srv.drive, FOLDER, BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  await page.addInitScript((cfg) => {
    ;(window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
  return today
}

test.afterEach(async () => {
  await srv?.close()
})

test('Kalendarz 375 px: numer dnia nie zachodzi na kropkę, tekst komórki nie jest ucięty', async ({ page }) => {
  const today = await open(page)
  await page.setViewportSize({ width: 375, height: 667 })
  await page.keyboard.press('Control+2')
  await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true')
  const month = today.slice(0, 7)
  const report = await page.evaluate((m) => {
    const overlaps: string[] = []
    const cut: string[] = []
    for (const cell of Array.from(document.querySelectorAll<HTMLElement>(`[data-testid^="day-${m}-"]`))) {
      const d = cell.dataset.testid!.slice(4)
      const num = cell.querySelector<HTMLElement>(':scope > span.num')
      const dot = cell.querySelector<HTMLElement>(`[data-testid="month-energy-${d}"]`)
      if (num && dot) {
        const a = num.getBoundingClientRect()
        const b = dot.getBoundingClientRect()
        if (a.right > b.left && b.right > a.left && a.bottom > b.top && b.bottom > a.top) overlaps.push(`${d}: ${Math.round(a.right)} > ${Math.round(b.left)}`)
      }
      for (const t of Array.from(cell.querySelectorAll<HTMLElement>('span'))) {
        if (t.children.length || !(t.textContent ?? '').trim()) continue
        if (t.scrollWidth > t.clientWidth + 1) cut.push(`${d}: „${t.textContent}” ${t.scrollWidth}>${t.clientWidth}`)
      }
    }
    return { overlaps, cut }
  }, month)
  console.log(JSON.stringify(report, null, 1))
  expect(report.overlaps, 'numer dnia zachodzi na kropkę energii').toEqual([])
  expect(report.cut, 'tekst komórki ucięty').toEqual([])
})
