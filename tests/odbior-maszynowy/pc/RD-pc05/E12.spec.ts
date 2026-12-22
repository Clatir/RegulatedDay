// RD-pc05 · E12.2: Ctrl+1…9 and Ctrl+, open the screens in the menu's order (the settings right under the history).
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot } from './shot'

test('E12.2 Ctrl+1…9 i Ctrl+, – strona na tej samej pozycji co w menu', async () => {
  const at = runDayAt(11 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc05-e122-'))
  seedAwake(dataDir, [{ id: 'a', categoryId: 'inne', startMin: 13 * 60, durationMin: 60, fixed: false, origin: 'user' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
      // The menu as shown: names and keys in order.
      const items = page.getByTestId('side-menu').locator('[data-testid^="nav-"]')
      const menu = await items.evaluateAll((els) => els.map((e) => ({ id: e.getAttribute('data-testid'), title: e.getAttribute('title') })))
      console.log('menu:', JSON.stringify(menu))
      const screens = menu.filter((m) => m.id !== 'nav-search' && m.id !== 'nav-shortcuts')
      expect(screens.map((m) => m.title)).toEqual([
        'Dziś (Ctrl+1)',
        'Kalendarz (Ctrl+2)',
        'Tydzień (Ctrl+3)',
        'Statystyki (Ctrl+4)',
        'Sprawy (Ctrl+5)',
        'Szablony (Ctrl+6)',
        'Rutyny (Ctrl+7)',
        'Pokój (Ctrl+8)',
        'Historia (Ctrl+9)',
        'Ustawienia (Ctrl+,)'
      ])
      await shot(page, 'E12.2-01-menu')
      // Each key opens the screen at its position: the menu marks it current.
      for (let i = 1; i <= 9; i++) {
        await page.locator('body').click({ position: { x: 640, y: 5 } }).catch(() => undefined)
        await page.keyboard.press(`Control+Digit${i}`)
        await expect(page.locator('[data-testid^="nav-"][aria-current="page"]')).toHaveAttribute('data-testid', screens[i - 1]!.id!)
      }
      await page.keyboard.press('Control+Comma')
      await expect(page.locator('[data-testid^="nav-"][aria-current="page"]')).toHaveAttribute('data-testid', 'nav-settings')
      await expect(page.getByTestId('settings-data')).toBeAttached()
      await shot(page, 'E12.2-02-ctrl-przecinek-ustawienia')
      await page.keyboard.press('Control+Digit4')
      await expect(page.locator('[data-testid^="nav-"][aria-current="page"]')).toHaveAttribute('data-testid', 'nav-stats')
      await shot(page, 'E12.2-03-ctrl4-statystyki')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
