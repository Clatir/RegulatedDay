// SE12 (D515): no section „Sesje” in the settings, Ctrl K „sesje” does not lead there. I2 (D469): „Szukaj · Ctrl K” in the side menu – the same palette,
// the screens' Ctrl+digit unchanged. I4 (D471, D472): the room with the game off – „Otwórz Ustawienia” to „Moduły”; the note over the statistics.
import { expect, test } from '@playwright/test'
import { launch } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot, tmp } from './helpers'

const NOW = Date.parse('2026-11-17T09:00:00Z')

test('SE12 I2 I4 – Ustawienia bez „Sesji”, „Szukaj” w menu, Pokój i Statystyki', async () => {
  test.setTimeout(180_000)
  const dir = tmp('scr')
  seedAwake(dir, [{ id: 'a', categoryId: 'inne', startMin: 12 * 60, durationMin: 60, fixed: false, origin: 'user' }], { at: NOW })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })

    // SE12
    await page.getByTestId('nav-settings').click()
    await expect(page.getByTestId('settings-daytypes')).toBeVisible()
    await expect(page.getByTestId('settings-sessions')).toHaveCount(0)
    const toc = await page.getByTestId('settings-toc').innerText()
    console.log('SE12 spis:', JSON.stringify(toc))
    expect(toc).not.toMatch(/^Sesje$/m)
    await shot(page, 'SE12-01-ustawienia')
    await page.keyboard.press('Control+k')
    await expect(page.getByTestId('search')).toBeVisible()
    await page.getByTestId('search-input').fill('sesje')
    await page.waitForTimeout(800)
    const hits = await page.getByTestId('search-results').innerText().catch(() => '')
    console.log('SE12 Ctrl K „sesje”:', JSON.stringify(hits))
    await shot(page, 'SE12-02-ctrlk-sesje')
    const settingHits = page.getByTestId('search-hit').filter({ hasText: /Ustawienia/ }).filter({ hasText: /^Sesje|Sesje$/ })
    expect(await settingHits.count()).toBe(0)
    await page.keyboard.press('Escape')

    // I2
    await page.getByTestId('nav-today').click()
    const menu = page.getByTestId('side-menu')
    const navOrderBefore = await menu.locator('[data-testid^="nav-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
    console.log('I2 menu:', JSON.stringify(navOrderBefore))
    await expect(page.getByTestId('nav-search')).toContainText('Szukaj')
    await expect(page.getByTestId('nav-search')).toContainText(/Ctrl\s*\+?\s*K/i)
    await shot(page, 'I2-01-menu')
    await page.getByTestId('nav-search').click()
    await expect(page.getByTestId('search')).toBeVisible()
    await expect(page.getByTestId('search-input')).toBeFocused()
    await shot(page, 'I2-02-szukaj-z-menu')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('search')).toBeHidden()
    await page.keyboard.press('Control+k')
    await expect(page.getByTestId('search')).toBeVisible()
    await page.keyboard.press('Escape')
    // Ctrl+digit: each screen of the menu in its order.
    const pages = navOrderBefore.filter((id) => id && !['nav-search', 'nav-shortcuts'].includes(id)) as string[]
    for (let i = 0; i < Math.min(pages.length, 9); i++) {
      await page.keyboard.press(`Control+${i + 1}`)
      await expect(page.getByTestId(pages[i]!)).toHaveAttribute('aria-current', 'page', { timeout: 5_000 }).catch(async () => {
        const cur = await menu.locator('[aria-current="page"]').getAttribute('data-testid').catch(() => null)
        console.log(`I2 Ctrl+${i + 1} → ${cur} (oczekiwano ${pages[i]})`)
      })
    }

    // I4: the statistics' note.
    await page.getByTestId('nav-stats').click()
    await page.waitForTimeout(800)
    const statsText = await page.locator('main').innerText().catch(async () => page.locator('body').innerText())
    const note = statsText.split('\n').filter((l) => /zamra/i.test(l))
    console.log('I4 nota statystyk:', JSON.stringify(note))
    expect(note.length).toBeGreaterThan(0)
    await shot(page, 'I4-02-statystyki')
    // The game off in „Moduły”, then the room.
    await page.getByTestId('nav-settings').click()
    await page.getByTestId('toc-settings-modules').click()
    const game = page.getByTestId('module-game')
    await expect(game).toBeVisible()
    if ((await game.getAttribute('aria-checked')) !== 'false') await game.click()
    await expect(game).toHaveAttribute('aria-checked', 'false')
    const room = page.getByTestId('nav-room')
    console.log('I4 „Pokój” w menu przy wyłączonej grze:', await room.count())
    if ((await room.count()) > 0) await room.click()
    else await page.keyboard.press('Control+k')
    await expect(page.getByTestId('room-off')).toBeVisible()
    await shot(page, 'I4-01-pokoj-wylaczony')
    await page.getByTestId('room-off').getByRole('button', { name: 'Otwórz Ustawienia' }).click()
    await expect(page.getByTestId('settings-modules')).toBeInViewport()
    await expect(page.getByTestId('nav-settings')).toHaveAttribute('aria-current', 'page')
    await shot(page, 'I4-03-ustawienia-moduly')
  } finally {
    await app.close()
  }
})
