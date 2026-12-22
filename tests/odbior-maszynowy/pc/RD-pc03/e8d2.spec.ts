import { expect, test, type Page } from '@playwright/test'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { seed, shot, tmp } from './helpers'

type W = Awaited<ReturnType<typeof window.rd.widget>>
const widget = (page: Page): Promise<W> => page.evaluate(() => window.rd.widget())

test('E8d.2 „Przedłuż” po granicy: koszt z −15 / +15, +15 → „Przedłuż +30”, „Potwierdź” przedłuża o 30 min', async () => {
  const at = runDayAt(18 * 60 + 45)
  const dataDir = tmp('rd-pc03-e8d2-')
  const day = seed(dataDir, at, { sessions: false, blocks: [{ id: 'w1', categoryId: 'inne', startMin: 18 * 60 + 45, durationMin: 30, fixed: false }] })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('block-w1')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-w1'))
      await page.getByTestId('block-timer-start').click()
      await expect.poll(async () => (await widget(page)).block?.id ?? null, { timeout: 15_000 }).toBe('w1')
      // The day's boundary at 19:00 – the block (18:45–19:15) already runs past it; approved after its start, so „Przedłuż” has a cost.
      await page.evaluate((a) => window.rd.logEvents([{ k: 'boundary.approve', day: a.day, boundary: a.boundary, auto: false }]), { day, boundary: Math.round((at + 15 * 60_000) / 60_000) * 60_000 })
      await page.waitForTimeout(2000)
      const before = (await widget(page)).block!.endsAt!
      const bar = await viewPage(app, 'bar')
      // Real clicks on the desktop bar: „Przedłuż” → „+15”; the cost stands in place of the button with −15 / +15 (T289).
      await bar.getByTestId('bar-extend').click()
      await bar.getByTestId('bar-extend-15').click()
      await expect(bar.getByTestId('bar-extend-confirm')).toBeVisible({ timeout: 10_000 })
      await expect(bar.getByTestId('bar-extend-less')).toBeVisible()
      await expect(bar.getByTestId('bar-extend-more')).toBeVisible()
      await expect(bar.getByTestId('bar-extend-confirm')).toContainText('Przedłuż +15')
      await shot(bar, 'E8d.2-1-koszt-przedluz-15')
      await page.waitForTimeout(700)
      await bar.getByTestId('bar-extend-more').click()
      await expect(bar.getByTestId('bar-extend-confirm')).toContainText('Przedłuż +30', { timeout: 5_000 })
      await shot(bar, 'E8d.2-2-koszt-przedluz-30')
      await page.waitForTimeout(700)
      await bar.getByTestId('bar-extend-confirm').click()
      await expect.poll(async () => Math.round((((await widget(page)).block?.endsAt ?? 0) - before) / 60_000), { timeout: 15_000 }).toBe(30)
      await shot(bar, 'E8d.2-3-po-potwierdzeniu')
    })
    test.info().annotations.push({ type: 'errors', description: JSON.stringify(errors) })
  } finally {
    await app.close()
  }
})

test('E8d.2 podwójne „Dalej” na pasku kończy tylko bieżący blok i zaczyna następny', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('rd-pc03-e8d2b-')
  seed(dataDir, at, {
    sessions: false,
    blocks: [
      { id: 'a1', categoryId: 'inne', startMin: 15 * 60, durationMin: 30, fixed: false },
      { id: 'a2', categoryId: 'inne', startMin: 15 * 60 + 30, durationMin: 30, fixed: false },
      { id: 'a3', categoryId: 'inne', startMin: 16 * 60, durationMin: 30, fixed: false }
    ]
  })
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('block-a1')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-a1'))
      await page.getByTestId('block-timer-start').click()
      await expect.poll(async () => (await widget(page)).block?.id ?? null, { timeout: 15_000 }).toBe('a1')
      await page.waitForTimeout(61_000)
      const bar = await viewPage(app, 'bar')
      // Two quick clicks of „Dalej” on the desktop bar.
      const next = bar.locator('[data-testid="bar-next"]')
      await expect(next).toBeVisible()
      await next.dblclick()
      await expect.poll(async () => (await widget(page)).block?.id ?? null, { timeout: 15_000 }).toBe('a2')
      await page.waitForTimeout(3000)
      expect((await widget(page)).block?.id).toBe('a2')
      await shot(bar, 'E8d.2-4-podwojne-dalej')
    })
  } finally {
    await app.close()
  }
})
