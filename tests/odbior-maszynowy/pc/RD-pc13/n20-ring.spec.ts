/**
 * RD-pc13 – N20.1: the ring at the cause in „Dziś”, „Tydzień” and „3 dni” – tomorrow a heavy block (head 30/h for 2 h = 60 for the whole
 * block, D695) and a light one later; the day after only light blocks (no descent). Hover hint in the window; the focus from the keyboard.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { hm, mondayOf, shot, tmp, write } from './helpers'

const inWindow = async (page: Page, l: Locator) => {
  const b = (await l.boundingBox())!
  const v = page.viewportSize()!
  return b.x >= 0 && b.y >= 0 && b.x + b.width <= v.width && b.y + b.height <= v.height
}

test('N20.1 obwódka przy przyczynie: tylko drogi blok, podpowiedź w oknie, dzień bez zejścia bez obwódki, te same kafelki w „Dziś”, „Tydzień”, „3 dni”; fokus z klawiatury widoczny', async () => {
  const at = runDayAt()
  const dataDir = tmp('n20')
  const { today } = seedAwake(dataDir, [], { at })
  const tomorrow = addDays(today, 1)
  const after = addDays(today, 2)
  // Head 30/h for 2 h: 60 for the block (whole-block cost, D695) – below the reserve with the template's sessions of the day before it.
  write(dataDir, paths.day(tomorrow), {
    schema: 1,
    date: tomorrow,
    dayType: 'zwykly',
    wakeMin: 12 * 60,
    sessions: { londyn: 'no', ny: 'no' },
    blocks: [
      { id: 'heavy', categoryId: 'inne', startMin: hm(12, 15), durationMin: 120, fixed: false, name: 'Drogi', costs: { head: 90, emotions: 0, senses: 0, body: 0 } },
      { id: 'light', categoryId: 'inne', startMin: hm(17, 30), durationMin: 60, fixed: false, name: 'Lekki', costs: { head: 2, emotions: 0, senses: 0, body: 0 } }
    ]
  })
  write(dataDir, paths.day(after), {
    schema: 1,
    date: after,
    dayType: 'zwykly',
    wakeMin: 12 * 60,
    sessions: { londyn: 'no', ny: 'no' },
    blocks: [{ id: 'light2', categoryId: 'inne', startMin: hm(13), durationMin: 60, fixed: false, name: 'Lekki 2', costs: { head: 2, emotions: 0, senses: 0, body: 0 } }]
  })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // „Dziś” of tomorrow.
      await page.getByTestId('day-next').click()
      const heavy = page.getByTestId('block-heavy')
      await expect(heavy).toBeVisible({ timeout: 30_000 })
      await expect(heavy).toHaveAttribute('data-reserve-cause', 'head')
      await expect(page.getByTestId('block-light')).not.toHaveAttribute('data-reserve-cause', /.+/)
      expect(await page.locator('[data-reserve-cause]').count()).toBe(1)
      await heavy.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await heavy.hover()
      const hint = page.getByTestId('reserve-cause-heavy')
      await expect(hint.getByTestId('reserve-cause-text')).toHaveText(/^Tu głowa schodzi do rezerwy \(\d+ → \d+\)$/)
      expect(await inWindow(page, hint)).toBe(true)
      const ringColor = await heavy.evaluate((el) => {
        const ring = el.querySelector('[data-reserve-ring]') ?? el
        const s = getComputedStyle(ring as Element)
        return { outline: s.outlineColor + ' ' + s.outlineStyle, shadow: s.boxShadow, border: s.borderColor }
      })
      test.info().annotations.push({ type: 'ring', description: JSON.stringify(ringColor) })
      await shot(page, 'N20.1-1-dzis-hover')
      // Hint not while dragging: hold the light block and move it over the heavy one – no hint opens.
      await page.mouse.move(5, 5)
      await expect(hint).toHaveCount(0)
      const lb = (await page.getByTestId('block-light').boundingBox())!
      await page.mouse.move(lb.x + 20, lb.y + 10)
      await page.mouse.down()
      const hb = (await heavy.boundingBox())!
      for (let i = 1; i <= 8; i++) await page.mouse.move(lb.x + 20, lb.y + 10 + ((hb.y + 20 - lb.y) * i) / 8)
      await page.waitForTimeout(400)
      await expect(page.locator('[data-testid^="reserve-cause-"][data-testid$="heavy"]')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await page.mouse.up()
      // Focus from the keyboard: Tab (keyboard modality), then the heavy tile focused – visible ring and the hint.
      await page.keyboard.press('Tab')
      await heavy.focus()
      const focusStyle = await heavy.evaluate((el) => {
        const s = getComputedStyle(el)
        return { focusVisible: el.matches(':focus-visible'), outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, shadow: s.boxShadow }
      })
      test.info().annotations.push({ type: 'focus', description: JSON.stringify(focusStyle) })
      expect(focusStyle.focusVisible).toBe(true)
      expect(focusStyle.outline.startsWith('none') && focusStyle.shadow === 'none').toBe(false)
      await expect(hint).toBeVisible()
      await shot(page, 'N20.1-2-dzis-fokus')
      // The day after: no ring.
      await page.keyboard.press('Escape')
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-light2')).toBeVisible({ timeout: 15_000 })
      expect(await page.locator('[data-reserve-cause]').count()).toBe(0)
      await shot(page, 'N20.1-3-dzien-bez-zejscia')

      // „Tydzień”.
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('week')).toBeVisible()
      if (mondayOf(tomorrow) !== mondayOf(today)) await page.getByTestId('week-next').click()
      const wHeavy = page.getByTestId(`week-block-${tomorrow}-heavy`)
      await expect(wHeavy).toBeVisible({ timeout: 15_000 })
      await expect(wHeavy).toHaveAttribute('data-reserve-cause', 'head')
      await expect(page.getByTestId(`week-block-${tomorrow}-light`)).not.toHaveAttribute('data-reserve-cause', /.+/)
      if (mondayOf(after) === mondayOf(tomorrow)) await expect(page.getByTestId(`week-block-${after}-light2`)).not.toHaveAttribute('data-reserve-cause', /.+/)
      await wHeavy.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await wHeavy.hover()
      const wHint = page.locator('[data-testid^="reserve-cause-"]').filter({ has: page.getByTestId('reserve-cause-text') })
      await expect(wHint.getByTestId('reserve-cause-text')).toHaveText(/^Tu głowa schodzi do rezerwy \(\d+ → \d+\)$/)
      expect(await inWindow(page, wHint.first())).toBe(true)
      await shot(page, 'N20.1-4-tydzien-hover')
      // „3 dni”: the button of the view.
      await page.mouse.move(5, 5)
      const modes = page.getByTestId('week-modes').getByRole('button')
      const names = await modes.allTextContents()
      test.info().annotations.push({ type: 'modes', description: names.join(' | ') })
      await modes.filter({ hasText: '3 dni' }).click()
      const tHeavy = page.locator(`[data-testid$="${tomorrow}-heavy"]`).first()
      await expect(tHeavy).toBeVisible({ timeout: 15_000 })
      await expect(tHeavy).toHaveAttribute('data-reserve-cause', 'head')
      await expect(page.locator(`[data-testid$="${tomorrow}-light"]`).first()).not.toHaveAttribute('data-reserve-cause', /.+/)
      await tHeavy.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tHeavy.hover()
      await expect(wHint.getByTestId('reserve-cause-text')).toHaveText(/^Tu głowa schodzi do rezerwy \(\d+ → \d+\)$/)
      expect(await inWindow(page, wHint.first())).toBe(true)
      await shot(page, 'N20.1-5-3dni-hover')
      await page.mouse.move(5, 5)
      await modes.first().click()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
