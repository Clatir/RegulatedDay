// FX-16 – docelowo: tests/e2e-mobile/ (np. tests/e2e-mobile/steps-phone.spec.ts; importy jak z tego katalogu).
// Uruchomienie: npx playwright test -c playwright.mobile.config.ts tests/e2e-mobile/<plik> (WebKit: RD_PHONE_BROWSER=webkit)
// Na fa5417cc pada:
//   Chromium: expect(received).toBeGreaterThanOrEqual(expected) Expected: >= 200 Received: 85
//   WebKit:   expect(received).toBeGreaterThanOrEqual(expected) Expected: >= 200 Received: 77
//   (pomiar wiersza WebKit: row 343, ↑ 44, ↓ 44, pole wyboru 44, nazwa 77, czas 64, × 44; tekst 19 znaków ma scrollWidth 150 przy clientWidth 75)
// Próg 200 px to propozycja znaleziska (decyzja o układzie – użytkownik), nie reguła specyfikacji.
import { expect, test } from '@playwright/test'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
let srv: PhoneServer
const BLOCKS = {
  today: [{ id: 'b1', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' }]
}

test.afterEach(async () => {
  await srv?.close?.()
})

test('FX-16: szerokość pola nazwy kroku na 375 px', async ({ page }) => {
  srv = await startPhoneServer()
  seedDrive(srv.drive, FOLDER, BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  await page.addInitScript((cfg) => {
    ;(window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
  await page.setViewportSize({ width: 375, height: 667 })
  const tile = page.getByTestId('block-b1')
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  const panel = page.getByTestId('phone-block-panel')
  await panel.getByTestId('step-add').scrollIntoViewIfNeeded()
  await panel.getByPlaceholder(/krok/i).first().fill('Kupić mleko i chleb')
  await panel.getByPlaceholder(/krok/i).first().press('Enter')
  await expect(panel.getByTestId('step')).toHaveCount(1)
  const w = async (id: string) => (await panel.getByTestId(id).first().boundingBox())!.width
  const row = await w('step')
  const parts = { row, up: await w('step-up'), down: await w('step-down'), tick: await w('step-tick'), title: await w('step-title'), min: await w('step-min'), remove: await w('step-remove') }
  expect(parts.title).toBeGreaterThanOrEqual(200)
})
