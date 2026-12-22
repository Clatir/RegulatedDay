import { expect, test, type Page } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { NOW, TODAY, TOMORROW, blk, fileOf, plainDay, planned, shot, tmp } from './helpers'

async function grab(page: Page, testId: string) {
  const box = (await page.getByTestId(testId).boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + 10
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 12, { steps: 3 })
  return { x, y }
}

test('ZG10 przeciąganie grupy: z Ctrl – kopie grupy, Esc odwołuje i zostawia zaznaczenie, blok zaczęty zostaje i jest policzony', async () => {
  const dir = tmp('zg10')
  seedAwake(dir, [blk('s', 11, 45), blk('p1', 14), blk('p2', 16)], { at: NOW })
  plainDay(dir, TOMORROW, [blk('a', 18, 0, 30), blk('b', 19, 0, 30), blk('c', 21, 0, 30)], { wakeMin: 12 * 60 })
  const starts = (date: string) => planned(dir, date).map((b) => [b.id, b.startMin] as const)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 })
      const tile = (id: string) => page.getByTestId(`block-${id}`)
      const marked = page.locator('[data-testid^="block-"][data-marked="true"]')
      await expect(tile('s')).toBeVisible({ timeout: 30_000 })

      // Dziś: „s” zaczęty, zaznaczony razem z „p1”; przeciągnięcie „p1” o godzinę – „s” zostaje, policzony w linii.
      await tile('s').click()
      await page.getByTestId('block-timer-start').click({ timeout: 15_000 })
      await expect(page.getByTestId('block-pause')).toBeVisible({ timeout: 15_000 })
      await page.keyboard.press('Escape')
      await tile('s').click({ modifiers: ['Control'] })
      await tile('p1').click({ modifiers: ['Control'] })
      await expect(marked).toHaveCount(2)
      const g0 = await grab(page, 'block-p1')
      await page.mouse.move(g0.x, g0.y + 66, { steps: 6 })
      await page.mouse.up()
      await expect.poll(() => fileOf(dir, TODAY).blocks.find((b) => b.id === 'p1')?.startMin, { timeout: 15_000 }).toBe(15 * 60)
      expect(fileOf(dir, TODAY).blocks.find((b) => b.id === 's')?.startMin).toBe(11 * 60 + 45)
      const tline = page.getByTestId('group-line-today')
      console.log('ZG10 linia dziś (z zaczętym):', await tline.textContent())
      await expect(tline).toContainText('Przeniesiono 1 blok')
      await expect(tline).toContainText('już trwa')
      await shot(page, 'ZG10-1-zaczety-zostaje')
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => fileOf(dir, TODAY).blocks.find((b) => b.id === 'p1')?.startMin, { timeout: 15_000 }).toBe(14 * 60)
      await page.keyboard.press('Escape')

      // Jutro: Ctrl+klik A i B, przeciąganie A z Ctrl o godzinę – w trakcie kafelki kopii, po puszczeniu kopie, oryginały stoją.
      await page.getByTestId('day-next').click()
      await expect(tile('c')).toBeVisible({ timeout: 30_000 })
      await tile('a').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile('a').click({ modifiers: ['Control'] })
      await tile('b').click({ modifiers: ['Control'] })
      await expect(marked).toHaveCount(2)
      const g1 = await grab(page, 'block-a')
      await page.keyboard.down('Control')
      await page.mouse.move(g1.x, g1.y + 66, { steps: 6 })
      await expect(page.getByTestId('copy-ghost').first()).toBeVisible()
      console.log('ZG10 kafelki kopii w trakcie:', await page.getByTestId('copy-ghost').count())
      await shot(page, 'ZG10-2-kopia-w-trakcie')
      await page.mouse.up()
      await page.keyboard.up('Control')
      await expect.poll(() => planned(dir, TOMORROW).length, { timeout: 15_000 }).toBe(5)
      const after = starts(TOMORROW)
      console.log('ZG10 jutro po kopii:', after)
      expect(after).toEqual(expect.arrayContaining([['a', 18 * 60], ['b', 19 * 60], ['c', 21 * 60]]))
      expect(after.filter(([, s]) => s === 19 * 60).length).toBe(2)
      expect(after.filter(([, s]) => s === 20 * 60).length).toBe(1)
      const line = page.getByTestId('group-line-today')
      await expect(line).toContainText('Skopiowano 2 bloki')
      await shot(page, 'ZG10-3-skopiowano')
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => planned(dir, TOMORROW).length, { timeout: 15_000 }).toBe(3)

      // Esc w trakcie – nic się nie zmienia, zaznaczenie zostaje.
      await page.keyboard.press('Escape')
      await tile('a').click({ modifiers: ['Control'] })
      await tile('b').click({ modifiers: ['Control'] })
      await expect(marked).toHaveCount(2)
      const g2 = await grab(page, 'block-a')
      await page.mouse.move(g2.x, g2.y + 66, { steps: 6 })
      await expect(tile('b')).toHaveAttribute('data-group-moved', 'true')
      await shot(page, 'ZG10-4-w-trakcie-przerywane')
      await page.keyboard.press('Escape')
      await page.mouse.up()
      await page.waitForTimeout(1000)
      expect(starts(TOMORROW)).toEqual([['a', 18 * 60], ['b', 19 * 60], ['c', 21 * 60]])
      await expect(marked).toHaveCount(2)
      await shot(page, 'ZG10-5-po-esc')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
