// Docelowo: tests/e2e-mobile/ (np. dopisać do tel4.spec.ts albo jako osobny plik sync-line.spec.ts).
// Uruchomienie (po `npm run build:mobile:e2e`):
//   npx playwright test -c playwright.mobile.config.ts tests/e2e-mobile/sync-line.spec.ts
//   (silnik iPhone'a: RD_PHONE_BROWSER=webkit)
// Na fa5417cc pada (Chromium i WebKit, ekran 390 px – iPhone 13):
//   Error: linia synchronizacji wychodzi poza prawą krawędź ekranu
//   expect(received).toBeLessThanOrEqual(expected)  Expected: <= 390  Received: 640
// Pomiar: {"right":640,"width":628,"cw":390,"docW":640}; w WebKit window.scrollTo(1000, 0) daje scrollX = 250 –
// cała strona przewija się w bok o 250 px. Przyczyna: Shell.tsx SyncLine – przycisk `ml-auto shrink-0` z pełnym
// tekstem RootGoneError (133 znaki) w jednej linii, kontener bez `min-w-0`/`overflow-hidden`.
import { expect, test, type Page } from '@playwright/test'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
let srv: PhoneServer

async function prepare(page: Page): Promise<void> {
  srv = await startPhoneServer()
  seedDrive(srv.drive, FOLDER, { today: [{ id: 'pcblock', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' }] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  await page.addInitScript((cfg) => void (window.__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
}

test.afterEach(async () => {
  await srv?.close()
})

test('linia synchronizacji z długim błędem (folder danych usunięty) mieści się w ekranie, strona nie przewija się w bok', async ({ page }) => {
  await prepare(page)
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  await expect(page.getByTestId('block-pcblock')).toBeVisible()
  // Folder danych przeniesiony do Kosza na komputerze: następny przebieg kończy się RootGoneError.
  srv.drive.remove(FOLDER)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-state', 'error')
  await page.getByTestId('phone-nav-today').click()
  const m = await page.evaluate(() => {
    const r = document.querySelector('[data-testid="phone-sync"]')!.getBoundingClientRect()
    return { right: Math.round(r.right), cw: document.documentElement.clientWidth, docW: document.documentElement.scrollWidth }
  })
  expect(m.right, 'linia synchronizacji wychodzi poza prawą krawędź ekranu').toBeLessThanOrEqual(m.cw)
  expect(m.docW, 'strona szersza od ekranu (przewijanie w bok)').toBeLessThanOrEqual(m.cw)
  await page.evaluate(() => window.scrollTo(1000, 0))
  expect(await page.evaluate(() => window.scrollX), 'strona przewinęła się w bok').toBe(0)
})
