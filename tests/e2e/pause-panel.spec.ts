/**
 * D714: „Pauza” in the panel of the block running in front (beside „Skończyłem” and „Zaparkuj”) – the bar's own action; the paused block's panel
 * gives „Wznów”, and „Pauza” is back once it runs again.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { runDayAt, TEST_MINUTE } from '../helpers/testClock'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('„Pauza” z panelu bloku, potem „Wznów” – blok biegnie znowu', async () => {
  // The app's clock at 15:00 (ZT1): the block of 2 h from a few minutes ago ends before 04:00 (the night's quiet – the bedtime 03:59 – has no „Pauza”).
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-pause-'))
  const now = runDayAt()
  // A flexible block from a few minutes ago (5-minute steps), 2 h long – the panel's „Start” begins it now.
  const startMin = Math.floor((TEST_MINUTE - 10) / 5) * 5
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
      const pause = page.getByTestId('block-pause')
      await expect(pause).toHaveText('Pauza', { timeout: 15_000 })
      await pause.click()
      await expect(pause).toHaveCount(0, { timeout: 15_000 })
      await expect(start).toHaveText('Wznów', { timeout: 15_000 })
      await start.click()
      await expect(pause).toBeVisible({ timeout: 15_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
