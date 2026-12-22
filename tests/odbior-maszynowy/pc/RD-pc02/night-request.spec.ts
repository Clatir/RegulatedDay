// RD-pc02: E5b.4 – a request started from the bar in the night's quiet before 04:00, „Koniec” after 04:00.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { seed, shot } from './helpers'

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

test('E5b.4: „Prośba ▸” w ciszy nocnej przed 04:00, po 04:00 pasek na nowym dniu z prośbą, „Koniec” w dniu startu', async () => {
  test.setTimeout(400_000)
  // 03:58:45 of the night after the logical day.
  const at = runDayAt(27 * 60 + 58) + 45_000
  const day = logicalDayOf(at)
  const next = addDays(day, 1)
  const dataDir = seed(at, { blocks: [] })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).toBe(day)
      expect(await page.evaluate(async () => (await window.rd.widget()).night)).toBe(true)
      const bar = await viewPage(app, 'bar')
      // The night: „Prośba ▸” in the row (no „⋯”), in the bar and the panel.
      await expect(bar.getByTestId('bar-group-request')).toBeVisible({ timeout: 15_000 })
      await expect(bar.getByTestId('bar-group-more')).toHaveCount(0)
      await shot(bar, 'E5b.4-1-noc-pasek')
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await expect(panel.getByTestId('bar-group-request')).toBeVisible()
      await shot(panel, 'E5b.4-2-noc-panel')
      await panel.keyboard.press('Escape')
      await bar.getByTestId('bar-group-request').click()
      await pause(600)
      await bar.getByTestId('bar-request-now-mama').click()
      await expect(bar.getByTestId('bar-request')).toContainText('Prośba: Mama', { timeout: 10_000 })
      const startedAt = await app.evaluate(() => Date.now())
      console.log('E5b.4 start prośby (zegar aplikacji):', new Date(startedAt).toISOString())
      // Past 04:00 the bar shows the new day; the request stands in it.
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).day), { timeout: 200_000, intervals: [3000] }).toBe(next)
      await expect(bar.getByTestId('bar-request')).toContainText('Prośba: Mama', { timeout: 30_000 })
      await expect(bar.getByTestId('bar-request-end')).toBeVisible()
      console.log('E5b.4 po 04:00 (zegar aplikacji):', new Date(await app.evaluate(() => Date.now())).toISOString())
      await shot(bar, 'E5b.4-3-po-0400-prosba-trwa')
      await bar.getByTestId('bar-request-end').click()
      await expect(bar.getByTestId('bar-request')).toHaveCount(0, { timeout: 15_000 })
      await pause(1500)
      await shot(bar, 'E5b.4-4-po-koniec')
      const comp = (await page.evaluate(() => window.rd.dataView())).computer
      const logOf = (d: string) => {
        try {
          return readFileSync(join(dataDir, 'log', d.slice(0, 4), d, `${comp}.jsonl`), 'utf8')
        } catch {
          return ''
        }
      }
      expect(logOf(day)).toContain('"k":"request.start"')
      expect(logOf(day)).toContain('"k":"request.end"')
      expect(logOf(next)).not.toContain('"k":"request.end"')
      // No refusal „prośba nie trwa”.
      await expect(bar.locator('body')).not.toContainText('nie trwa')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
