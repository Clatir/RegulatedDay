/**
 * D655 in the app: in the line over the axis of „Dziś”, beside the legend, stands „Potwierdź minione wg planu (N)” (D664 – the whole words) while
 * today has blocks assumed before now whose end passed.
 * „▸” lists them with boxes; one unchecked stays assumed. One click writes the rest as the ritual's „odbył się” – a start „według planu” at the
 * plan's place and a done end – to today's log; the toast's „Cofnij” takes them back (an `undo` of each). The app's clock at 15:00 of the logical day
 * (ZT1): the blocks stand before now and after the day's start at 04:00 whatever the hour CI runs at.
 */
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { logicalDayOf, logicalMinuteOf } from '../../src/shared/time/day'
import { runDayAt } from '../helpers/testClock'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('„Potwierdź minione wg planu” (D655): odznaczony blok zostaje zakładany, reszta „odbyła się” wg planu w logu; „Cofnij” – undo', async () => {
  const now = runDayAt()
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  const at = (min: number) => Math.floor(min / 5) * 5
  const p1 = at(nowMin - 130)
  const p2 = at(nowMin - 65)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-confirm-past-'))
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'p1', categoryId: 'inne', startMin: p1, durationMin: 50, fixed: false, origin: 'user', name: 'Pierwszy' },
      { id: 'p2', categoryId: 'inne', startMin: p2, durationMin: 50, fixed: false, origin: 'user', name: 'Drugi' },
      // Through „teraz” – not offered (its end has not passed).
      { id: 'cur', categoryId: 'inne', startMin: at(nowMin - 15), durationMin: 60, fixed: true, origin: 'user', name: 'Teraz' }
    ],
    { at: now }
  )
  /** Today's timer events of the block (every computer's file), in the order written. */
  const logged = () => {
    const dir = join(dataDir, 'log', today.slice(0, 4), today)
    let names: string[] = []
    try {
      names = readdirSync(dir).filter((n) => n.endsWith('.jsonl'))
    } catch {
      return []
    }
    return names.flatMap((n) =>
      readFileSync(join(dir, n), 'utf8')
        .split('\n')
        .filter((l) => l.trim())
        .map((l) => JSON.parse(l) as { id: string; k: string; block?: string; how?: string; target?: string })
    )
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      // D1032: the legend's „?” goes with the lanes beside the axis – on in the settings.
      await page.evaluate(() => window.rd.setPrefs({ energyLanes: true }))
      await expect(page.getByTestId('confirm-past')).toHaveText('Potwierdź minione wg planu (2)', { timeout: 30_000 })
      // D664: in the line over the axis, left of the legend's „?” and in its row – never on the axis.
      const place = await page.evaluate(() => {
        const box = document.querySelector('[data-testid="confirm-past-box"]')!
        const r = box.getBoundingClientRect()
        const legend = document.querySelector('[data-testid="energy-legend-toggle"]')!.getBoundingClientRect()
        const axis = document.querySelector('[data-testid="timeline"]')!.getBoundingClientRect()
        return { onAxis: box.closest('[data-testid="timeline"]') != null, above: r.bottom <= axis.top, left: r.right <= legend.left, row: r.top < legend.bottom && legend.top < r.bottom }
      })
      expect(place).toEqual({ onAxis: false, above: true, left: true, row: true })
      await expect(page.getByTestId('now-action')).toHaveCount(0)
      // The open legend beside it wraps to the row: never wider than the page.
      await page.getByTestId('energy-legend-toggle').click()
      expect(await page.getByTestId('day-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
      await page.getByTestId('energy-legend-toggle').click()
      await page.getByTestId('confirm-past-more').click()
      await expect(page.getByTestId('confirm-past-list')).toContainText('Pierwszy')
      await page.getByTestId('confirm-past-item-p2').uncheck()
      await expect(page.getByTestId('confirm-past')).toHaveText('Potwierdź minione wg planu (1 z 2)')
      await page.getByTestId('confirm-past').click()
      await expect.poll(() => logged().filter((e) => e.k === 'block.start' && e.block === 'p1').map((e) => e.how), { timeout: 15_000 }).toEqual(['plan'])
      expect(logged().some((e) => e.block === 'p2')).toBe(false)
      const own = logged().filter((e) => e.block === 'p1' && (e.k === 'block.start' || e.k === 'block.end')).map((e) => e.id)
      expect(own).toHaveLength(2)
      // „Drugi” is still assumed: the button stays for it.
      await expect(page.getByTestId('confirm-past')).toHaveText('Potwierdź minione wg planu (1)')
      const toast = page.getByRole('status').filter({ hasText: /^Potwierdzono wg planu: / })
      await toast.getByTestId('toast-action').click()
      await expect.poll(() => logged().filter((e) => e.k === 'undo' && own.includes(e.target ?? '')).length, { timeout: 15_000 }).toBe(2)
      await expect(page.getByTestId('confirm-past')).toHaveText('Potwierdź minione wg planu (2)')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
