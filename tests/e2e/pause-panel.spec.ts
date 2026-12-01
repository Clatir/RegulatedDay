/**
 * D714: „Pauza” in the panel of the block running in front (beside „Skończyłem” and „Zaparkuj”) – the bar's own action; the paused block's panel
 * gives „Wznów”, and „Pauza” is back once it runs again.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { logicalMinuteOf } from '../../src/shared/time/day'
import { launch, logicalToday, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('„Pauza” z panelu bloku, potem „Wznów” – blok biegnie znowu', async () => {
  // The block of 2 h from a few minutes ago must end before 04:00 (and the night's quiet – the bedtime 03:59 – has no „Pauza”).
  test.skip(logicalMinuteOf(logicalToday(), Date.now()) > 28 * 60 - 150, 'blok 2 h nie mieści się już w dobie logicznej (koniec o 04:00)')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-pause-'))
  const today = logicalToday()
  // A flexible block from a few minutes ago (5-minute steps), 2 h long – the panel's „Start” begins it now.
  const startMin = Math.max(4 * 60 + 5, Math.floor((logicalMinuteOf(today, Date.now()) - 10) / 5) * 5)
  seedAwake(dataDir, [{ id: 'p', categoryId: 'inne', startMin, durationMin: 120, fixed: false, name: 'Pisanie' }])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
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
