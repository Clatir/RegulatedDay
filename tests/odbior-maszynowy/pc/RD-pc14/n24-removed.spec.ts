// RD-pc14: N24.1–N24.4 – Historia → „Usunięte · 30 dni” → „Przywróć”.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { plDate } from '../../../../src/shared/format'
import { addDays } from '../../../../src/shared/time/zone'
import { placeLogical } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, readJson, shot, tmp, write } from './helpers'

const BLOCKS = [
  { id: 'k1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, name: 'Pierwszy' },
  { id: 'k2', categoryId: 'inne', startMin: 12 * 60, durationMin: 30, fixed: false, name: 'Drugi' },
  { id: 'k3', categoryId: 'inne', startMin: 12 * 60 + 30, durationMin: 45, fixed: false, name: 'Trzeci' }
]
const starts = (dir: string, date: string) => Object.fromEntries(blocksOf(dir, date).map((b) => [b.id, [b.startMin, b.durationMin]]))

test('N24.1 + N24.2 + N24.3 – blok (z załącznikiem) i sprawa usunięte, na liście z dniem i godzinami / tytułem, „Przywróć” na to samo miejsce, „Cofnij” z dymka usuwa znowu', async () => {
  const now = runDayAt(8 * 60)
  const dataDir = tmp('n24')
  const { today } = seedAwake(dataDir, BLOCKS, { at: now })
  // A link attached to „Drugi” (N24.3).
  write(dataDir, paths.record('attachment', 'z1'), { schema: 1, id: 'z1', kind: 'link', name: 'Specyfikacja klienta', link: { url: 'https://example.com/spec' }, owner: { scope: 'day', date: today, blockId: 'k2' }, addedAt: now - 60_000, removedAt: null })
  const task = paths.record('request', 't1')
  write(dataDir, task, { schema: 1, id: 't1', kind: 'task', title: 'Raport kwartalny', estimateMin: 40, categoryId: 'inne', list: 'week', state: 'queued', createdAt: now - 1000 })
  const taskBefore = readJson(join(dataDir, task))!
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-k2')).toBeVisible({ timeout: 30_000 })
      const before = starts(dataDir, today)
      await page.getByTestId('block-k2').click()
      await expect(page.getByTestId('attachment').filter({ hasText: 'Specyfikacja klienta' })).toBeVisible({ timeout: 15_000 })
      await shot(page, 'N24.3-0-blok-z-zalacznikiem')
      await page.getByTestId('block-remove').click()
      await expect.poll(() => blocksOf(dataDir, today).map((b) => b.id), { timeout: 15_000 }).toEqual(['k1', 'k3'])
      await expect.poll(() => (readJson(join(dataDir, paths.record('attachment', 'z1')))?.removedAt ?? null) != null, { timeout: 15_000 }).toBe(true)
      // „Trzeci” does not move up after the removal (it is a block of its own at 12:30).
      expect(starts(dataDir, today).k3).toEqual(before.k3)

      // The sprawa (Del on its row).
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('case-row')).toHaveCount(1, { timeout: 15_000 })
      await page.getByTestId('case-row').first().click({ position: { x: 4, y: 4 } })
      await page.keyboard.press('Delete')
      await expect.poll(() => existsSync(join(dataDir, task)), { timeout: 15_000 }).toBe(false)

      await page.getByTestId('nav-history').click()
      await page.getByTestId('history-removed-toggle').click()
      const rows = page.getByTestId('removed-row')
      await expect(rows).toHaveCount(2, { timeout: 15_000 })
      const block = rows.filter({ hasText: 'Drugi' })
      await expect(block).toContainText(`${plDate(today)} · 12:00–12:30`)
      const caseRow = rows.filter({ hasText: 'Raport kwartalny' })
      await expect(caseRow).toContainText('Zadanie: Raport kwartalny')
      await expect(caseRow).not.toContainText('t1')
      await shot(page, 'N24.1-1-lista')

      // N24.1: back at its hours, others not moved, gone from the list.
      await block.getByTestId('removed-restore').click()
      await expect.poll(() => starts(dataDir, today).k2 ?? null, { timeout: 15_000 }).toEqual([12 * 60, 30])
      const back = starts(dataDir, today)
      expect(back.k1).toEqual(before.k1)
      expect(back.k3).toEqual(before.k3)
      await expect(rows.filter({ hasText: 'Drugi' })).toHaveCount(0, { timeout: 15_000 })
      // N24.3: the attachment is back.
      await expect.poll(() => { const a = readJson(join(dataDir, paths.record('attachment', 'z1'))); return a ? a.removedAt : 'brak pliku' }, { timeout: 15_000 }).toBeNull()
      const toast = page.getByTestId('toast').filter({ has: page.getByTestId('toast-action') }).last()
      await expect(toast).toBeVisible()
      await shot(page, 'N24.1-2-przywrocony-dymek')
      // „Cofnij” in the toast removes it again.
      await toast.getByTestId('toast-action').click()
      await expect.poll(() => blocksOf(dataDir, today).map((b) => b.id), { timeout: 15_000 }).toEqual(['k1', 'k3'])
      await expect(rows.filter({ hasText: 'Drugi' })).toHaveCount(1, { timeout: 15_000 })
      // Again restored – to look at the day with its attachment.
      await rows.filter({ hasText: 'Drugi' }).getByTestId('removed-restore').click()
      await expect.poll(() => starts(dataDir, today).k2 ?? null, { timeout: 15_000 }).toEqual([12 * 60, 30])

      // N24.2
      await rows.filter({ hasText: 'Raport kwartalny' }).getByTestId('removed-restore').click()
      await expect.poll(() => existsSync(join(dataDir, task)), { timeout: 15_000 }).toBe(true)
      await expect(rows).toHaveCount(0, { timeout: 15_000 })
      const taskAfter = readJson(join(dataDir, task))!
      for (const k of ['title', 'list', 'estimateMin', 'categoryId', 'kind']) expect(taskAfter[k]).toEqual(taskBefore[k])
      await page.getByTestId('nav-requests').click()
      const r = page.locator('[data-testid="case-row"][data-case="t1"]')
      await expect(r).toHaveAttribute('data-list', 'week')
      await expect(r.locator('input[type="checkbox"]').first()).toHaveAttribute('aria-label', 'Zrobione: Raport kwartalny')
      await shot(page, 'N24.2-1-sprawa-wrocila')

      await page.getByTestId('nav-today').click()
      if (await page.getByTestId('day-today').isEnabled()) await page.getByTestId('day-today').click()
      await expect(page.getByTestId('block-k2')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('block-k2').click()
      await expect(page.getByTestId('attachment').filter({ hasText: 'Specyfikacja klienta' })).toBeVisible({ timeout: 15_000 })
      await shot(page, 'N24.3-1-zalacznik-wrocil')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N24.4 – blok usunięty z dnia, który potem zamrożono: „Przywróć” wyłączone, pod nazwą „Dzień zamrożony – nie można zmienić”', async () => {
  const now = runDayAt(15 * 60)
  const dataDir = tmp('n24-4')
  const { today } = seedAwake(dataDir, [], { at: now })
  const yesterday = addDays(today, -1)
  write(dataDir, paths.day(yesterday), { schema: 1, date: yesterday, dayType: 'zwykly', blocks: [{ id: 'y1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user', name: 'Wczorajszy' }] })
  const first = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(first.userData, async () => {
      const page = first.page
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-prev').click()
      await page.getByTestId('block-y1').click()
      await page.getByTestId('block-remove').click()
      await expect.poll(() => blocksOf(dataDir, yesterday).map((b) => b.id), { timeout: 15_000 }).toEqual([])
      // Before the freeze: on.
      await page.getByTestId('nav-history').click()
      await page.getByTestId('history-removed-toggle').click()
      await expect(page.getByTestId('removed-row').filter({ hasText: 'Wczorajszy' }).getByTestId('removed-restore')).toBeEnabled({ timeout: 15_000 })
    })
  } finally {
    await first.app.close()
  }
  // Yesterday frozen (another computer's log: day.freeze).
  const at = placeLogical(today, 5 * 60)
  mkdirSync(join(dataDir, paths.logDir(yesterday)), { recursive: true })
  writeFileSync(join(dataDir, paths.log(yesterday, 'seedfrz')), JSON.stringify({ id: 'frz-0', c: 'seedfrz', n: 0, t: at, l: at, v: 1, day: yesterday, dom: 'game', k: 'day.freeze', at, how: 'ready', know: {}, missing: [], grade: {} }) + '\n')
  const second = await launch({ env: { RD_DATA_DIR: dataDir }, now, userData: first.userData })
  try {
    await withMainLog(second.userData, async () => {
      const page = second.page
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-history').click()
      const toggle = page.getByTestId('history-removed-toggle')
      if ((await toggle.getAttribute('aria-pressed')) !== 'true') await toggle.click()
      const row = page.getByTestId('removed-row').filter({ hasText: 'Wczorajszy' })
      await expect(row).toBeVisible({ timeout: 15_000 })
      await expect(row.getByTestId('removed-restore')).toBeDisabled()
      await expect(row.getByTestId('removed-off')).toHaveText('Dzień zamrożony – nie można zmienić')
      await shot(page, 'N24.4-1-zamrozony')
    })
    expect(second.errors).toEqual([])
  } finally {
    await second.app.close()
  }
})
