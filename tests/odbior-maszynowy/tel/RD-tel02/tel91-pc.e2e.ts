// RD-tel02 TEL-9.1: „Dziś” on the computer – the handles, the rail of „Dzień” (warnings), Ctrl+\ twice, the state across a real restart, other
// screens, Ctrl+\ in a text field, the cards with questions stay, the desktop bar untouched.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launch } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'

const SHOTS = 'test-results/odbior-maszynowy/RD-tel02'
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png` })

const bars = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => ({ title: w.getTitle(), visible: w.isVisible(), b: w.getBounds() })))

test('TEL-9.1 chowanie paneli „Dziś” na komputerze: uchwyty, szyna z ostrzeżeniami, Ctrl+\\, restart, inne ekrany, pole tekstowe', async () => {
  const at = runDayAt(9 * 60 + 50)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-tel02-data-'))
  const userData = join(mkdtempSync(join(tmpdir(), 'rd-tel02-ud-')), 'userData')
  // Work far beyond the budget: the day's warnings.
  const blocks = [0, 1, 2, 3, 4, 5].map((k) => ({ id: `w${k}`, categoryId: 'analiza', name: `Praca ${k + 1}`, startMin: 10 * 60 + k * 120, durationMin: 120, fixed: false, origin: 'user' }))
  seedAwake(dataDir, blocks, { at })
  let { app, page, errors } = await launch({ userData, env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await expect(page.getByTestId('day-side')).toBeVisible({ timeout: 30_000 })
    await page.setViewportSize({ width: 1280, height: 800 }).catch(() => undefined)
    const warnings = await page.getByTestId('day-warnings').locator('li').count()
    console.log('WARNINGS in panel', warnings)
    const cards = await page.locator('[data-prompt-card="true"]').count()
    console.log('QUESTION CARDS', cards)
    const barsBefore = await bars(app)
    console.log('WINDOWS', JSON.stringify(barsBefore))
    await shot(page, 'TEL-9.1-widoczne')

    // (a) each handle on its own, then back.
    await page.getByTestId('top-hide').click()
    await expect(page.getByTestId('top-away')).toBeVisible()
    await page.getByTestId('top-show').click()
    await expect(page.getByTestId('app-name')).toBeVisible()
    await page.getByTestId('menu-hide').click()
    await expect(page.getByTestId('menu-away')).toBeVisible()
    await page.getByTestId('menu-show').click()
    await expect(page.getByTestId('side-menu')).toBeVisible()
    await page.getByTestId('day-side-hide').click()
    const rail = page.getByTestId('day-rail')
    await expect(rail).toBeVisible()
    await expect(rail).toContainText('Dzień')
    if (warnings > 0) await expect(page.getByTestId('day-rail-warnings')).toHaveText(String(warnings))
    console.log('RAIL', await rail.getAttribute('aria-label'))
    await shot(page, 'TEL-9.1-szyna-dzien')
    await rail.click()
    await expect(page.getByTestId('day-side')).toBeVisible()

    // (b) Ctrl+\ twice.
    await page.locator('body').click({ position: { x: 5, y: 790 } }).catch(() => undefined)
    await page.keyboard.press('Control+Backslash')
    await expect(page.getByTestId('top-away')).toBeVisible()
    await expect(page.getByTestId('menu-away')).toBeVisible()
    await expect(page.getByTestId('day-rail')).toBeVisible()
    await expect(page.getByTestId('day-title')).toBeVisible()
    // The cards with questions stay.
    expect(await page.locator('[data-prompt-card="true"]').count()).toBe(cards)
    await shot(page, 'TEL-9.1-ctrl-backslash-schowane')
    await page.keyboard.press('Control+Backslash')
    await expect(page.getByTestId('app-name')).toBeVisible()
    await expect(page.getByTestId('side-menu')).toBeVisible()
    await expect(page.getByTestId('day-side')).toBeVisible()
    // The desktop bar (another window) untouched.
    expect(await bars(app)).toEqual(barsBefore)

    // (e) Ctrl+\ in a text field does nothing.
    const field = page.locator('input[type="text"]:visible, input:not([type]):visible, textarea:visible').first()
    console.log('FIELD', await field.getAttribute('data-testid'), await field.getAttribute('placeholder'))
    await field.click()
    await expect(field).toBeFocused()
    await page.keyboard.press('Control+Backslash')
    await page.waitForTimeout(500)
    await expect(page.getByTestId('app-name')).toBeVisible()
    await expect(page.getByTestId('side-menu')).toBeVisible()
    await expect(page.getByTestId('day-side')).toBeVisible()
    await expect(page.getByTestId('top-away')).toHaveCount(0)
    await page.keyboard.press('Escape')

    // (c) hide the panel „Dzień” and the menu, close the app and open it again.
    await page.getByTestId('day-side-hide').click()
    await page.getByTestId('menu-hide').click()
    await expect(page.getByTestId('day-rail')).toBeVisible()
    await app.close()
    ;({ app, page, errors } = await launch({ userData, env: { RD_DATA_DIR: dataDir }, now: at }))
    await expect(page.getByTestId('day-rail')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('menu-away')).toBeVisible()
    await expect(page.getByTestId('app-name')).toBeVisible()
    await shot(page, 'TEL-9.1-po-restarcie')

    // (d) another screen shows everything.
    await page.keyboard.press('Control+Digit3')
    await expect(page.getByTestId('page-week')).toBeVisible()
    await expect(page.getByTestId('side-menu')).toBeVisible()
    await expect(page.locator('[data-panel-handle]')).toHaveCount(0)
    await shot(page, 'TEL-9.1-tydzien')
    await page.keyboard.press('Control+Digit1')
    await expect(page.getByTestId('day-rail')).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('TEL-14.2 komputer: blok obok „X” od 11:15 (zapis z telefonu: alongside, besideOf, besideMin 15) – ten sam układ', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-tel02-data-'))
  const blocks = [
    { id: 'x', categoryId: 'inne', name: 'X', startMin: 11 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'obok', categoryId: 'inne', name: 'Obok X', startMin: 11 * 60 + 15, durationMin: 60, fixed: false, origin: 'user', alongside: 'x', besideOf: 'x', besideMin: 15, besideStart: 11 * 60 + 15 }
  ]
  seedAwake(dataDir, blocks, { at })
  const { app, page, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    const x = page.getByTestId('block-x')
    await expect(x).toBeVisible({ timeout: 30_000 })
    await x.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const b = page.getByTestId('block-obok')
    await expect(b).toBeVisible()
    const xb = (await x.boundingBox())!
    const bb = (await b.boundingBox())!
    console.log('PC X', JSON.stringify(xb), 'OBOK', JSON.stringify(bb))
    // Beside: side by side, the new one starting a quarter of an hour below X's top.
    expect(bb.x).toBeGreaterThanOrEqual(xb.x + xb.width - 1)
    expect(bb.y).toBeGreaterThan(xb.y + 5)
    await page.screenshot({ path: `${SHOTS}/TEL-14.2-komputer.png` })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
