import { expect, test } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { NOW, TOMORROW, TODAY, blk, plainDay, planned, shot, tmp } from './helpers'

test('ZG8 (D1079) jeden blok zaznaczony Ctrl+klikiem na osi (świeży start) – Del', async () => {
  const dir = tmp('zg8s')
  seedAwake(dir, [blk('x', 18), blk('y', 19)], { at: NOW })
  plainDay(dir, TOMORROW, [blk('a', 18), blk('b', 19)], { wakeMin: 12 * 60 })
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 })
      const tile = (id: string) => page.getByTestId(`block-${id}`)
      // Dziś (dzisiejsza oś)
      await expect(tile('x')).toBeVisible({ timeout: 30_000 })
      await tile('x').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile('x').click({ modifiers: ['Control'] })
      await expect(tile('x')).toHaveAttribute('data-marked', 'true')
      await page.keyboard.press('Delete')
      await page.waitForTimeout(1500)
      const todayAfter = planned(dir, TODAY).map((b) => b.id)
      console.log('ZG8s dziś po Del (Ctrl+klik x):', todayAfter, 'pytanie:', await page.getByTestId('delete-ask').count())
      await shot(page, 'ZG8-6-dzis-ctrl-jeden-del')
      // Jutro
      await page.keyboard.press('Escape')
      await page.getByTestId('day-next').click()
      await expect(tile('a')).toBeVisible({ timeout: 30_000 })
      await tile('a').click({ modifiers: ['Control'] })
      await expect(tile('a')).toHaveAttribute('data-marked', 'true')
      await page.keyboard.press('Delete')
      await page.waitForTimeout(1500)
      console.log('ZG8s jutro po Del (Ctrl+klik a):', planned(dir, TOMORROW).map((b) => b.id), 'pytanie:', await page.getByTestId('delete-ask').count())
      // Zwykły klik (panel) + Del
      await tile('b').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.keyboard.press('Delete')
      await page.waitForTimeout(1500)
      console.log('ZG8s jutro po Del (klik b):', planned(dir, TOMORROW).map((b) => b.id), 'pytanie:', await page.getByTestId('delete-ask').count())
      expect(todayAfter).toEqual(['y'])
    })
  } finally {
    await app.close()
  }
})
