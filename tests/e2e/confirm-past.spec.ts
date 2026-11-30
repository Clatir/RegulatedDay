/**
 * D655 in the app: at the line „teraz” of „Dziś” stands „Potwierdź minione wg planu” while today has blocks assumed before now whose end passed.
 * „▸” lists them with boxes; one unchecked stays assumed. One click writes the rest as the ritual's „odbył się” – a start „według planu” at the
 * plan's place and a done end – to today's log; the toast's „Cofnij” takes them back (an `undo` of each). Not run in the first two and a half
 * hours of the logical day (the blocks stand before now, after its start at 04:00).
 */
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { logicalMinuteOf } from '../../src/shared/time/day'
import { launch, logicalToday, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('„Potwierdź minione wg planu” (D655): odznaczony blok zostaje zakładany, reszta „odbyła się” wg planu w logu; „Cofnij” – undo', async () => {
  const nowMin = logicalMinuteOf(logicalToday(), Date.now())
  test.skip(nowMin < 4 * 60 + 150, 'bloki przed „teraz” nie mieszczą się jeszcze w dobie logicznej (od 04:00)')
  const at = (min: number) => Math.floor(min / 5) * 5
  const p1 = at(nowMin - 130)
  const p2 = at(nowMin - 65)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-confirm-past-'))
  const { today } = seedAwake(dataDir, [
    { id: 'p1', categoryId: 'inne', startMin: p1, durationMin: 50, fixed: false, origin: 'user', name: 'Pierwszy' },
    { id: 'p2', categoryId: 'inne', startMin: p2, durationMin: 50, fixed: false, origin: 'user', name: 'Drugi' },
    // Through „teraz” – under the button at the line: its tile still takes its clicks.
    { id: 'cur', categoryId: 'inne', startMin: at(nowMin - 15), durationMin: 60, fixed: true, origin: 'user', name: 'Teraz' }
  ])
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
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('confirm-past')).toBeVisible({ timeout: 30_000 })
      // The box at the line „teraz” stands in the column of the hours and meets no tile.
      const place = await page.evaluate(() => {
        const box = document.querySelector('[data-testid="now-action"]')!.getBoundingClientRect()
        const hours = document.querySelector('[data-testid="timeline-hours"]')!.getBoundingClientRect()
        const meets = [...document.querySelectorAll('[data-tile-id]')].some((t) => {
          const r = t.getBoundingClientRect()
          return r.left < box.right && box.left < r.right && r.top < box.bottom && box.top < r.bottom
        })
        return { inside: box.left >= hours.left - 0.5 && box.right <= hours.right + 0.5, meets }
      })
      expect(place).toEqual({ inside: true, meets: false })
      await page.getByTestId('confirm-past-more').click()
      await expect(page.getByTestId('confirm-past-list')).toContainText('Pierwszy')
      await page.getByTestId('confirm-past-item-p2').uncheck()
      await page.getByTestId('confirm-past').click()
      await expect.poll(() => logged().filter((e) => e.k === 'block.start' && e.block === 'p1').map((e) => e.how), { timeout: 15_000 }).toEqual(['plan'])
      expect(logged().some((e) => e.block === 'p2')).toBe(false)
      const own = logged().filter((e) => e.block === 'p1' && (e.k === 'block.start' || e.k === 'block.end')).map((e) => e.id)
      expect(own).toHaveLength(2)
      // „Drugi” is still assumed: the button stays for it.
      await expect(page.getByTestId('confirm-past')).toBeVisible()
      const toast = page.getByRole('status').filter({ hasText: /^Potwierdzono wg planu: / })
      await toast.getByTestId('toast-action').click()
      await expect.poll(() => logged().filter((e) => e.k === 'undo' && own.includes(e.target ?? '')).length, { timeout: 15_000 }).toBe(2)
      // The tile under the line „teraz” – a click on it beside the button opens its panel (the box at the line takes no clicks besides its buttons).
      const nowBox = (await page.getByTestId('now-action').boundingBox())!
      const tile = (await page.getByTestId('block-cur').boundingBox())!
      await page.mouse.click(Math.min(tile.x + tile.width - 10, nowBox.x + nowBox.width + 40), nowBox.y + nowBox.height - 4)
      await expect(page.getByTestId('block-editor')).toBeVisible()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
