/**
 * D883 (TELN4) on a computer: on „Dziś” the top of the window (the name and the bar „Teraz”), the side menu and the panel „Dzień” can be put away –
 * a square handle of 22 px with an arrow on each panel's edge; away, a strip of 16 px (the rail of „Dzień” 34 px with „Dzień”, the warnings and a
 * routine's dot) with the handle that brings it back. Ctrl+\ – all at once, again – all back. Other screens show everything; the state stays in
 * this window's storage across a reload. The desktop bar (D229) is another window – untouched. `RD_E2E_SHOTS=<folder>` saves the states.
 */
import { expect, test, type Page } from '@playwright/test'
import { launch } from './app'

const SHOTS = process.env.RD_E2E_SHOTS

async function shot(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/panels-${name}.png` })
}

test('„Dziś”: strzałki chowają górę okna, menu boczne i panel „Dzień”; inne ekrany bez zmian; Ctrl+\\ – wszystko naraz; stan zostaje po przeładowaniu', async () => {
  const { app, page, errors } = await launch({ data: true })
  try {
    await expect(page.getByTestId('day-side')).toBeVisible()
    for (const id of ['top-hide', 'menu-hide', 'day-side-hide']) {
      const box = (await page.getByTestId(id).boundingBox())!
      expect(Math.round(box.width), id).toBe(22)
      expect(Math.round(box.height), id).toBe(22)
    }
    // Each handle on its panel's edge: the top's on its bottom edge, the menu's on its right one, „Dzień”'s on its left one.
    const head = (await page.getByTestId('top-frame').boundingBox())!
    const top = (await page.getByTestId('top-hide').boundingBox())!
    expect(Math.abs(top.y + top.height / 2 - (head.y + head.height))).toBeLessThanOrEqual(1)
    const menu = (await page.getByTestId('side-menu').boundingBox())!
    const menuHandle = (await page.getByTestId('menu-hide').boundingBox())!
    expect(Math.abs(menuHandle.x + menuHandle.width / 2 - (menu.x + menu.width))).toBeLessThanOrEqual(1)
    const side = (await page.getByTestId('day-side').boundingBox())!
    const sideHandle = (await page.getByTestId('day-side-hide').boundingBox())!
    expect(Math.abs(sideHandle.x + sideHandle.width / 2 - side.x)).toBeLessThanOrEqual(1)
    await shot(page, 'pc-widoczne')
    const axisWidth = (await page.getByTestId('day-scroll').boundingBox())!.width

    await page.getByTestId('top-hide').click()
    await expect(page.getByTestId('app-name')).toHaveCount(0)
    expect(Math.round((await page.getByTestId('top-away').boundingBox())!.height)).toBe(16)
    await page.getByTestId('menu-hide').click()
    await expect(page.getByTestId('side-menu')).toHaveCount(0)
    expect(Math.round((await page.getByTestId('menu-away').boundingBox())!.width)).toBe(16)
    await page.getByTestId('day-side-hide').click()
    await expect(page.getByTestId('day-side')).toHaveCount(0)
    const rail = page.getByTestId('day-rail')
    expect(Math.round((await rail.boundingBox())!.width)).toBe(34)
    await expect(rail).toContainText('Dzień')
    // The axis takes the room (the menu 176 px, „Dzień” 320 px, less the strips).
    expect((await page.getByTestId('day-scroll').boundingBox())!.width).toBeGreaterThan(axisWidth + 400)
    // The day's row stays.
    await expect(page.getByTestId('day-title')).toBeVisible()
    await shot(page, 'pc-schowane')

    // Another screen (Ctrl+3 – „Tydzień”): the window as before.
    await page.keyboard.press('Control+Digit3')
    await expect(page.getByTestId('page-week')).toBeVisible()
    await expect(page.getByTestId('app-name')).toBeVisible()
    await expect(page.getByTestId('side-menu')).toBeVisible()
    await expect(page.locator('[data-panel-handle]')).toHaveCount(0)
    await page.keyboard.press('Control+Digit1')
    await expect(page.getByTestId('day-rail')).toBeVisible()
    await expect(page.getByTestId('top-away')).toBeVisible()

    // Kept in this window's storage.
    await page.reload()
    await expect(page.getByTestId('day-rail')).toBeVisible()
    await expect(page.getByTestId('menu-away')).toBeVisible()
    await expect(page.getByTestId('top-away')).toBeVisible()

    // Ctrl+\: all away → all back; again – all away (any shown → all go).
    await page.keyboard.press('Control+Backslash')
    await expect(page.getByTestId('app-name')).toBeVisible()
    await expect(page.getByTestId('side-menu')).toBeVisible()
    await expect(page.getByTestId('day-side')).toBeVisible()
    await page.getByTestId('menu-hide').click()
    await page.keyboard.press('Control+Backslash')
    await expect(page.getByTestId('top-away')).toBeVisible()
    await expect(page.getByTestId('menu-away')).toBeVisible()
    await expect(page.getByTestId('day-rail')).toBeVisible()

    // Back one by one by the handles of the strips.
    await page.getByTestId('top-show').click()
    await page.getByTestId('menu-show').click()
    await page.getByTestId('day-side-show').click()
    await expect(page.getByTestId('app-name')).toBeVisible()
    await expect(page.getByTestId('side-menu')).toBeVisible()
    await expect(page.getByTestId('day-side')).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('rd.dayPanels'))).toBeNull()
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
