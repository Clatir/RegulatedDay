// TELN3 group 3 (D862, D864, D874, D875, D876, D877, D878, D879) at 375 px: the day's „⋯” with „Cofnij ostatnią zmianę”, the calendar's list of a tapped day,
// the agenda's rows, the week's goals in one line / legend under „?” / „⋯”, the sign-out with „Anuluj”, a sprawa opened by a tap and its box „zrobione”, the folded morning plan.
// Run after `npm run build:mobile:e2e`; WebKit: RD_PHONE_BROWSER=webkit.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
let srv: PhoneServer
const BLOCKS = { today: [{ id: 'b1', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' }] }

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
  await page.setViewportSize({ width: 375, height: 667 })
  return today
}

test.afterEach(async () => {
  await srv?.close()
})

test('Dziś: plan poranny rozwinięty, gdy czeka check-in (D888), zwinięty „▸” ręką; „⋯” dnia ma „Cofnij ostatnią zmianę” (wyłączone przy pustym stosie)', async ({ page }) => {
  await open(page)
  const toggle = page.getByTestId('morning-toggle')
  // The check-in waits (D888): the card opens by itself; folded by hand it stays folded.
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(toggle).toContainText('▸')
  await page.getByTestId('day-menu').click()
  const item = page.getByTestId('day-undo-last-sheet').or(page.getByTestId('day-undo-last'))
  await expect(item.first()).toBeVisible()
  await expect(page.getByTestId('day-undo-last').first()).toBeDisabled()
})

test('Kalendarz: dotknięcie dnia pokazuje jego listę z „Otwórz dzień”', async ({ page }) => {
  const today = await open(page)
  await page.keyboard.press('Control+2')
  await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true')
  await page.getByTestId(`day-${today}`).tap()
  const peek = page.getByTestId('day-peek')
  await expect(peek).toBeVisible()
  await expect(peek.getByTestId('day-peek-row').first()).toContainText('Raport z komputera')
  // The cell stays a number and dots: no text of a block in it.
  await expect(page.getByTestId(`month-bar-${today}`).first()).toHaveText('')
  await peek.getByTestId('day-peek-open').tap()
  await expect(page.getByTestId('page-today')).toBeVisible()
})

test('Tydzień: cele w jednej linii, legenda i „Skopiuj tydzień do…” pod „⋯”; Agenda: nazwa na całą szerokość', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-week').click()
  await page.getByTestId('week-mode-week').click()
  await expect(page.getByTestId('week-copy')).toHaveCount(0)
  await page.getByTestId('week-menu').click()
  await page.getByTestId('week-copy').first().click()
  await expect(page.getByTestId('week-copy-next-1').first()).toBeVisible()
  await page.getByTestId('week-copy-menu-sheet').click({ position: { x: 187, y: 20 } })
  await expect(page.getByTestId('week-copy-menu-sheet')).toHaveCount(0)
  await expect(page.getByTestId('week-energy-legend')).toHaveCount(0)
  await page.getByTestId('week-mode-agenda').click()
  const row = page.getByTestId('agenda').locator('[data-testid^="agenda-block-"]').first()
  await expect(row).toBeVisible()
  const rowBox = (await row.boundingBox())!
  const nameBox = (await row.getByTestId('agenda-name').boundingBox())!
  // The row is the hour (48 px, 64 px on „Gęsta” – T4964) + the name + the length: the name has all the rest (was 150 px less).
  expect(nameBox.width).toBeGreaterThan(rowBox.width - 64 - 70)
})

test('Więcej → Telefon i synchronizacja: wylogowanie ma „Anuluj”', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-more').click()
  await expect(page.getByTestId('phone-more-phone')).toHaveText('Telefon i synchronizacja')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-signout').click()
  await expect(page.getByTestId('phone-signout-confirm')).toBeVisible()
  await page.getByTestId('phone-signout-cancel').click()
  await expect(page.getByTestId('phone-signout')).toBeVisible()
  await expect(page.getByTestId('phone-signout-confirm')).toHaveCount(0)
})

test('Sprawy: dotknięcie rozwija, pole „zrobione” w wierszu', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-title').fill('Kupić baterie')
  await page.getByTestId('quick-title').press('Enter')
  await page.getByTestId('phone-nav-requests').click()
  const row = page.getByTestId('case-row').first()
  await expect(row).toBeVisible()
  await expect(row.getByTestId('case-title')).toHaveCount(0)
  const box = (await row.getByTestId('case-done-check').boundingBox())!
  expect(box.width).toBeGreaterThanOrEqual(44)
  await row.getByTestId('case-title-text').tap()
  await expect(row.getByTestId('case-more')).toBeVisible()
  await expect(row.getByTestId('case-title')).toBeVisible()
  // D886: the list the sprawa stood on before „zrobione”.
  const listOf = async () => (await row.locator('xpath=ancestor::section[starts-with(@data-testid,"cases-")]').first().getAttribute('data-testid'))!
  const from = await listOf()
  await row.getByTestId('case-done-check').click()
  await expect(page.getByTestId('cases-done').getByTestId('case-row')).toHaveCount(1)
  await page.getByTestId('cases-done').getByTestId('case-done-check').click()
  await expect(page.getByTestId('cases-done').getByTestId('case-row')).toHaveCount(0)
  expect(await listOf()).toBe(from)
})
