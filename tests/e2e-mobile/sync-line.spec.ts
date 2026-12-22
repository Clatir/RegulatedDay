// P-23 (review X-5, T4462, D849): a long message of the sync (RootGoneError – 133 characters) stays within the screen – no horizontal scroll of
// the page; the line says the state short, the full text with its action stands under it, „×” closes it (D828, D832).
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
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

test('długi błąd synchronizacji (folder danych usunięty): krótki stan w linii, pełny tekst z przyciskiem pod nią, strona nie przewija się w bok', async ({ page }) => {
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
  // D849, D898: on the window's tab the state is short in the bar's row (its words its name); the whole text is the banner under the top, with an
  // action; both within the screen.
  await expect(page.getByTestId('phone-sync')).toHaveText('⚠\uFE0E Błąd')
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('aria-label', 'Błąd synchronizacji.')
  await expect(page.getByTestId('phone-header').getByTestId('phone-sync')).toBeVisible()
  const banner = page.getByTestId('phone-sync-message')
  await expect(banner).toBeVisible()
  expect((await banner.textContent())!.length, 'the full message').toBeGreaterThan(100)
  const b = (await banner.boundingBox())!
  expect(b.x + b.width).toBeLessThanOrEqual(m.cw)
  await expect(page.getByTestId('phone-sync-message-action')).toHaveText('Spróbuj ponownie')
  expect((await page.getByTestId('phone-sync-message-action').boundingBox())!.height).toBeGreaterThanOrEqual(40)
  await page.getByTestId('phone-sync-message-dismiss').click()
  await expect(banner).toHaveCount(0)
  await page.evaluate(() => window.scrollTo(1000, 0))
  expect(await page.evaluate(() => window.scrollX), 'strona przewinęła się w bok').toBe(0)
})

test('logowanie wygasło (D867): baner „Zaloguj ponownie” na każdym ekranie, bez „×”, jeden przycisk; po zalogowaniu znika', async ({ page }) => {
  await prepare(page)
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('block-pcblock')).toBeVisible()
  // OneDrive no longer takes the phone's tokens: the access token changed, the refresh token revoked.
  srv.drive.token = 'token-2'
  srv.drive.refresh.clear()
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-state', 'auth')
  const banner = page.getByTestId('phone-sync-message')
  // The phone's settings: the banner's button is the only „Zaloguj ponownie”.
  await expect(banner).toBeVisible()
  await expect(page.getByRole('button', { name: 'Zaloguj ponownie' })).toHaveCount(1)
  await expect(page.getByTestId('phone-sync-message-dismiss')).toHaveCount(0)
  for (const [nav, screen] of [
    ['phone-nav-more', 'phone-more'],
    ['phone-nav-today', 'page-today'],
    ['phone-nav-requests', 'page-requests']
  ] as const) {
    await page.getByTestId(nav).click()
    await expect(page.getByTestId(screen)).toBeVisible()
    await expect(banner, screen).toBeVisible()
    await expect(banner).toContainText('Logowanie do OneDrive wygasło')
  }
  await page.getByTestId('phone-sync-message-action').click()
  await expect(banner).toHaveCount(0)
  await expect(page.getByTestId('phone-sync')).not.toHaveAttribute('data-state', 'auth')
})

test('stan synchronizacji w wierszu paska „Teraz” (D898): „✓ 9:10” obok linii paska, bez osobnego wiersza; dotknięcie – ustawienia telefonu', async ({ page }) => {
  await prepare(page)
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('block-pcblock')).toBeVisible()
  const sync = page.getByTestId('phone-sync')
  await expect(sync).toHaveAttribute('data-state', 'idle', { timeout: 30_000 })
  await expect(sync).toHaveAttribute('data-pending', '0')
  await expect(sync).toHaveText(/^✓ \d{1,2}:\d{2}$/)
  await expect(sync).toHaveAttribute('aria-label', /^Zsynchronizowano o \d{2}:\d{2}\.$/)
  // In the bar's row, on the line's height; no row of the sync above it.
  const header = (await page.getByTestId('phone-header').boundingBox())!
  const line = (await page.getByTestId('bar-phone-line').boundingBox())!
  const s = (await sync.boundingBox())!
  expect(s.y).toBeGreaterThanOrEqual(header.y - 0.5)
  expect(s.y + s.height).toBeLessThanOrEqual(header.y + header.height + 0.5)
  expect(Math.abs(s.y + s.height / 2 - (line.y + line.height / 2))).toBeLessThanOrEqual(2)
  expect(s.x).toBeGreaterThanOrEqual(line.x + line.width - 0.5)
  await expect(page.getByTestId('phone-sync-away')).toHaveCount(0)
  expect(header.y, 'the bar right under the safe area').toBeLessThan(1)
  await sync.click()
  await expect(page.getByTestId('phone-sync-text')).toBeVisible()
  // The phone's settings: the line at the top as before – one `phone-sync` on the screen.
  await expect(page.getByTestId('phone-sync')).toHaveCount(1)
  await expect(page.getByTestId('phone-sync-away')).toBeVisible()
})
