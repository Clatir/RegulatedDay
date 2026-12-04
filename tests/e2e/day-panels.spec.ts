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
    // Each handle on its panel's edge: the top's on its bottom edge, „Dzień”'s on its left one; the menu's beside its right one (its scrollbar is there – T4695).
    const head = (await page.getByTestId('top-frame').boundingBox())!
    const top = (await page.getByTestId('top-hide').boundingBox())!
    expect(Math.abs(top.y + top.height / 2 - (head.y + head.height))).toBeLessThanOrEqual(1)
    const menu = (await page.getByTestId('side-menu').boundingBox())!
    const menuHandle = (await page.getByTestId('menu-hide').boundingBox())!
    expect(Math.abs(menuHandle.x - (menu.x + menu.width))).toBeLessThanOrEqual(1)
    const side = (await page.getByTestId('day-side').boundingBox())!
    const sideHandle = (await page.getByTestId('day-side-hide').boundingBox())!
    expect(Math.abs(sideHandle.x + sideHandle.width / 2 - side.x)).toBeLessThanOrEqual(1)
    await shot(page, 'pc-widoczne')
    const axisWidth = (await page.getByTestId('day-scroll').boundingBox())!.width

    await page.getByTestId('top-hide').click()
    await expect(page.getByTestId('app-name')).toBeHidden()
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

test('uchwyty komputera poza paskami przewijania (menu bocznego i osi); z klawiatury fokus przechodzi na uchwyt po drugiej stronie', async () => {
  const { app, page, errors } = await launch({ data: true })
  try {
    await expect(page.getByTestId('day-side')).toBeVisible()
    const box = async (id: string) => (await page.getByTestId(id).boundingBox())!
    /** The element under (`x`, `y`) is inside the one of `id` – a press there takes it (its scrollbar too), not a handle. */
    const under = (x: number, y: number, id: string) => page.evaluate(([x, y, id]) => document.elementFromPoint(x, y)?.closest(`[data-testid="${id}"]`) != null, [x, y, id] as const)
    const scroll = await box('day-scroll')
    const menu = await box('side-menu')
    const sideHandle = await box('day-side-hide')
    const menuHandle = await box('menu-hide')
    // Beside the scrollbars, never over them: the axis' scrollbar at its right edge, the menu's at its own right edge.
    expect(sideHandle.x, 'the handle of „Dzień” right of the axis’ scrollbar').toBeGreaterThanOrEqual(scroll.x + scroll.width - 0.5)
    expect(menuHandle.x, 'the menu’s handle right of its scrollbar').toBeGreaterThanOrEqual(menu.x + menu.width - 0.5)
    expect(await under(scroll.x + scroll.width - 3, sideHandle.y + sideHandle.height / 2, 'day-scroll')).toBe(true)
    expect(await under(menu.x + menu.width - 3, menuHandle.y + menuHandle.height / 2, 'side-menu')).toBe(true)
    // Still on the panel's edge: the handle of „Dzień” touches its border, the menu's touches the menu.
    const side = await box('day-side')
    expect(sideHandle.x + sideHandle.width).toBeGreaterThan(side.x)
    expect(Math.abs(menuHandle.x - (menu.x + menu.width))).toBeLessThanOrEqual(1)

    // The keyboard: Enter on a handle – the panel goes and the focus is on the handle that brings it back (never the page, where Delete is the axis').
    await page.getByTestId('day-side-hide').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('day-rail')).toBeFocused()
    await expect(page.getByTestId('day-rail')).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('day-side-hide')).toBeFocused()
    await expect(page.getByTestId('day-side-hide')).toHaveAttribute('aria-expanded', 'true')
    await page.getByTestId('top-hide').focus()
    await page.keyboard.press('Space')
    await expect(page.getByTestId('top-show')).toBeFocused()
    // Ctrl+\ with the focus on the handle of the top away: the others go too (the focus stays), again – all back, the focus on the top's handle.
    await page.keyboard.press('Control+Backslash')
    await expect(page.getByTestId('menu-away')).toBeVisible()
    await expect(page.getByTestId('top-show')).toBeFocused()
    await page.keyboard.press('Control+Backslash')
    await expect(page.getByTestId('top-hide')).toBeFocused()
    await expect(page.getByTestId('app-name')).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
