// RD-pc14: N5.1–N5.3 – „Rozłóż w luki” w planie porannym (D624).
import { expect, test, type Page } from '@playwright/test'
import { newTask } from '../../../../src/shared/model/requests'
import { logicalDayOf, logicalMinuteOf } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, putRecord, records, shot, tmp } from './helpers'

const own = (id: string, startMin: number, durationMin: number, fixed = false) => ({ id, categoryId: 'inne', startMin, durationMin, fixed, origin: 'user' })

async function toQueue(page: Page) {
  await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
  if (await page.getByTestId('side-b').isVisible()) await page.getByTestId('side-b-done').click()
  await page.getByTestId('goals-skip').click()
  await page.getByTestId('checkin-unfold').click()
  await page.getByTestId('checkin-skip').click()
  return page.getByTestId('queue-pick')
}

test('N5.1 + N5.2 – luki 30 i 45 min, sprawy 30/45/30: dwie w lukach, linia z „1 się nie zmieściła · Cofnij”, nic się nie przesuwa; „Cofnij” zdejmuje', async () => {
  // Morning: the app's clock at 08:00 of the logical day (ZT1).
  const now = runDayAt(8 * 60)
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  const gap = Math.ceil(nowMin / 5) * 5 + 15
  const dataDir = tmp('n5')
  const start = Math.max(240, Math.floor(nowMin / 5) * 5 - 30)
  // Fixed until the first gap; gap 30 min; block „a” 60 min; gap 45 min; block „b” to the maximum (19:00 – the default).
  const max = 19 * 60
  const { today } = seedAwake(dataDir, [own('p', start, gap - start, true), own('a', gap + 30, 60), own('b', gap + 135, max - (gap + 135))], { at: now })
  putRecord(dataDir, newTask('t1', now, today, { title: 'Pierwsza', list: 'today', estimateMin: 30 })!)
  putRecord(dataDir, newTask('t2', now - 1000, today, { title: 'Druga', list: 'today', estimateMin: 45 })!)
  putRecord(dataDir, newTask('t3', now - 2000, today, { title: 'Trzecia', list: 'today', estimateMin: 30 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      const pick = await toQueue(page)
      await expect(pick.getByTestId('queue-gaps')).toHaveText('Rozłóż w luki')
      await shot(page, 'N5.1-0-przed')
      await pick.getByTestId('queue-gaps').click()
      await expect.poll(() => blocksOf(dataDir, today).filter((b) => b.task).map((b) => [b.task, b.startMin, b.durationMin]), { timeout: 15_000 }).toEqual([
        ['t1', gap, 30],
        ['t2', gap + 90, 45]
      ])
      // Nothing moved; none before now nor past the maximum.
      expect(blocksOf(dataDir, today).filter((b) => !b.task).map((b) => [b.id, b.startMin, b.durationMin])).toEqual([['p', start, gap - start], ['a', gap + 30, 60], ['b', gap + 135, max - (gap + 135)]])
      for (const b of blocksOf(dataDir, today).filter((b) => b.task)) {
        expect(b.startMin).toBeGreaterThanOrEqual(nowMin)
        expect(b.startMin + b.durationMin).toBeLessThanOrEqual(max)
      }
      const line = page.getByTestId('group-line-today')
      await expect(line).toContainText(/^Zaplanowano 2 sprawy w lukach · 1 się nie zmieściła/)
      await expect(page.getByTestId('group-line-today-undo')).toHaveText('Cofnij')
      expect(records(dataDir).find((r) => r.id === 't3')!.block).toBeNull()
      await shot(page, 'N5.1-1-po-rozlozeniu')
      // N5.2
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => blocksOf(dataDir, today).filter((b) => b.task).length, { timeout: 15_000 }).toBe(0)
      await expect.poll(() => records(dataDir).filter((r) => r.block != null).length).toBe(0)
      expect(records(dataDir).filter((r) => r.list === 'today').length).toBe(3)
      await expect(pick.getByTestId('queue-gaps')).toBeVisible()
      await shot(page, 'N5.2-1-po-cofnij')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N5.3 – dzień bez wolnego miejsca: dymek „Żadna sprawa nie mieści się w lukach dnia”, nic nie zapisane, bez linii', async () => {
  const now = runDayAt(8 * 60)
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  const dataDir = tmp('n5-3')
  const start = Math.max(240, Math.floor(nowMin / 5) * 5 - 30)
  // One fixed block from before now to the maximum (19:00): no gap left.
  const { today, dayFile } = seedAwake(dataDir, [own('full', start, 19 * 60 - start, true)], { at: now })
  putRecord(dataDir, newTask('t1', now, today, { title: 'Pierwsza', list: 'today', estimateMin: 30 })!)
  putRecord(dataDir, newTask('t2', now - 1000, today, { title: 'Druga', list: 'today', estimateMin: 45 })!)
  const { readFileSync } = await import('node:fs')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      const pick = await toQueue(page)
      // The morning plan's own steps write the day („asked”) – the snapshot right before the click.
      await page.waitForTimeout(1500)
      const before = readFileSync(dayFile, 'utf8')
      await pick.getByTestId('queue-gaps').click()
      await expect(page.getByTestId('toast').filter({ hasText: 'Żadna sprawa nie mieści się w lukach dnia' })).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('group-line-today')).toHaveCount(0)
      await shot(page, 'N5.3-1-dymek')
      await page.waitForTimeout(1500)
      expect(readFileSync(dayFile, 'utf8')).toBe(before)
      expect(records(dataDir).filter((r) => r.block != null).length).toBe(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
