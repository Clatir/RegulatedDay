// P-23 (review X-5, T4462, D849): a long message of the sync (RootGoneError – 133 characters) stays within the screen – no horizontal scroll of
// the page; the line says the state short, the full text with its action stands under it, „×” closes it (D828, D832).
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
  // D849: the line is short; the whole text is the banner under it, with an action; both within the screen.
  await expect(page.getByTestId('phone-sync')).toHaveText('Błąd synchronizacji.')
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
