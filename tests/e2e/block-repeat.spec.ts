/**
 * D1102: „Powtarzaj” in the block's menu – a series at once, without the panel; „Cofnij” takes the whole series back. A block of
 * requests: off with the reason.
 */
import { existsSync, mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('menu bloku (D1102): „Powtarzaj ▸ w dni robocze” zakłada serię, „Cofnij” ją zdejmuje', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-block-repeat-'))
  seedAwake(dataDir, [
    { id: 'rep', categoryId: 'inne', name: 'Do powtarzania', startMin: 14 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'req', categoryId: 'inne', name: 'Z prośbą', startMin: 16 * 60, durationMin: 30, fixed: false, origin: 'user', requests: ['r1'] }
  ])
  const series = () => (existsSync(join(dataDir, 'series')) ? readdirSync(join(dataDir, 'series')).filter((f) => f.endsWith('.json')) : [])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // The menu closes on a scroll: the tile in the view first.
      const rightClick = async (id: string) => {
        const block = page.getByTestId(`block-${id}`)
        await expect(block).toBeVisible({ timeout: 15_000 })
        await block.evaluate((el) => el.scrollIntoView({ block: 'center' }))
        await block.click({ button: 'right', position: { x: 12, y: 8 } })
      }
      await rightClick('req')
      await expect(page.getByTestId('block-menu-repeat')).toHaveAttribute('aria-disabled', 'true')
      await page.keyboard.press('Escape')
      await rightClick('rep')
      await page.getByTestId('block-menu-repeat').click()
      await page.getByTestId('block-menu-repeat-workdays').click()
      const toast = page.getByRole('status').filter({ hasText: 'Seria ustawiona: w dni robocze' })
      await expect(toast).toBeVisible({ timeout: 15_000 })
      await expect.poll(series).toHaveLength(1)
      await toast.getByRole('button', { name: 'Cofnij' }).click()
      await expect.poll(series, { timeout: 15_000 }).toHaveLength(0)
      await expect(page.locator('[data-block-title="Do powtarzania"]')).toBeVisible()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
