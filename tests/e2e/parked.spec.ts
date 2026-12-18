/**
 * D1040: „Zaparkuj” of a running block takes it off the axis to the list „Zaparkowane” beside it, with the rest of its minutes; „Zacznij” there goes on
 * with the same block – it runs again (its panel has „Pauza”), one tile, the list empty.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { logicalDayOf, logicalMinuteOf } from '../../src/shared/time/day'
import { runDayAt } from '../helpers/testClock'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('„Zaparkuj” biegnącego bloku – lista „Zaparkowane”, „Zacznij” – ten sam blok biegnie dalej', async () => {
  // The block of 2 h from a few minutes ago must end before 04:00 (and the night's quiet – the bedtime 03:59 – has no „Zaparkuj”): the app's clock at
  // 15:00 of the logical day (ZT1), whatever the hour CI runs at.
  const now = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-parked-'))
  const today = logicalDayOf(now)
  const startMin = Math.max(4 * 60 + 5, Math.floor((logicalMinuteOf(today, now) - 10) / 5) * 5)
  seedAwake(dataDir, [{ id: 'p', categoryId: 'inne', startMin, durationMin: 120, fixed: false, name: 'Pisanie' }], { at: now })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-p').click()
      const start = page.getByTestId('block-timer-start')
      await expect(start).toHaveText('Start', { timeout: 15_000 })
      await start.click()
      const park = page.getByTestId('block-park')
      await expect(park).toBeVisible({ timeout: 15_000 })
      await park.click()
      await expect(park).toHaveCount(0, { timeout: 15_000 })
      // The panel of the block closed – the side panel has the list with it.
      await page.keyboard.press('Escape')
      const side = page.getByTestId('day-side')
      await expect(side.getByText('Zaparkowane', { exact: true })).toBeVisible({ timeout: 15_000 })
      await expect(side.getByText(/reszta \d+ (min|h)/)).toBeVisible()
      await side.getByRole('button', { name: 'Zacznij', exact: true }).click()
      await expect(side.getByText('Zaparkowane', { exact: true })).toHaveCount(0, { timeout: 15_000 })
      // The same block runs again: one tile, its panel with „Pauza”.
      await expect(page.getByTestId('block-p')).toHaveCount(1)
      await page.getByTestId('block-p').click()
      await expect(page.getByTestId('block-pause')).toBeVisible({ timeout: 15_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
