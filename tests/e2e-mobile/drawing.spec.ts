// D882 (FX-23, T4611): the two small glitches of the drawing on the phone at 375 px – the toggle „Usunięte · 30 dni” of an empty history not against
// the screen's edge; the row of the energy lanes' letters („G E B C”, „przyjęte”) opaque, so the lanes' dashed reserve lines do not cut through it.
// Run after `npm run build:mobile:e2e`; WebKit: RD_PHONE_BROWSER=webkit.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { LANES_PREFS } from './przegladPhone'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
let srv: PhoneServer
const BLOCKS = { today: [{ id: 'b1', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' }] }

async function open(page: Page): Promise<void> {
  srv = await startPhoneServer()
  seedDrive(srv.drive, FOLDER, BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  await page.addInitScript((cfg) => {
    ;(window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  // D1032: the lanes beside the axis are off by default – the letters of the lanes are drawn here.
  await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [LANES_PREFS[0], LANES_PREFS[1]])
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
  await page.setViewportSize({ width: 375, height: 667 })
}

test.afterEach(async () => {
  await srv?.close()
})

test('Historia pusta: przełącznik „Usunięte · 30 dni” nie przy krawędzi ekranu', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-history').click()
  const toggle = page.getByTestId('history-removed-toggle')
  await expect(toggle).toBeVisible()
  const box = (await toggle.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(8)
  expect(box.x + box.width).toBeLessThanOrEqual(375 - 8)
})

test('Pasy energii: wiersz liter ma pełne tło (kreski rezerwy nie przebijają między „G E B C”)', async ({ page }) => {
  await open(page)
  const letters = page.getByTestId('energy-letters').first()
  await expect(letters).toBeVisible()
  // Whatever colour syntax the engine gives (`rgba(…)`, `oklab(… / 0.85)`, `color(srgb … / 0.85)`): the alpha is what follows the slash, or 1.
  const css = await letters.evaluate((el) => getComputedStyle(el).backgroundColor)
  const slash = /\/\s*([\d.]+%?)\s*\)/.exec(css) ?? /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/.exec(css)
  const alpha = slash ? (slash[1]!.endsWith('%') ? Number.parseFloat(slash[1]!) / 100 : Number(slash[1])) : 1
  expect(css, css).not.toMatch(/transparent/)
  expect(alpha).toBe(1)
})
