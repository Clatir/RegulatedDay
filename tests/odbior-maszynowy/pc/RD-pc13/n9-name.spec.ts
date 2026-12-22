/**
 * RD-pc13 – N9.1: the name in place – what the e2e block-name tests leave: the keys of the field (arrows, Delete) do not move or delete the
 * block, Esc keeps the selection, a block of a series is renamed on its day only; screens of „Dziś” and „Tydzień”.
 */
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { newSeries } from '../../../../src/shared/engine/series'
import { paths } from '../../../../src/shared/data/paths'
import { seriesJson } from '../../../../src/shared/model/series'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, mondayOf, readJson, shot, tmp, write } from './helpers'

test('N9.1 nazwa w miejscu: F2 „Raport”, Esc, puste; strzałki i Delete w polu nie ruszają bloku; Esc nie zdejmuje zaznaczenia; blok serii – tylko ten dzień (Dziś i Tydzień)', async () => {
  const at = runDayAt()
  const dataDir = tmp('n9')
  const { today } = seedAwake(dataDir, [], { at })
  const tomorrow = addDays(today, 1)
  const after = addDays(today, 2)
  write(dataDir, paths.day(tomorrow), { schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 12 * 60, blocks: [{ id: 'r1', categoryId: 'inne', startMin: hm(13), durationMin: 60, fixed: false }] })
  write(dataDir, paths.day(after), { schema: 1, date: after, dayType: 'zwykly', wakeMin: 12 * 60 })
  const block = { categoryId: 'nauka', variantId: null, startMin: hm(18), durationMin: 30, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: 'Kurs', routine: null }
  write(dataDir, 'series/sr1.json', seriesJson(newSeries('sr1', block as never, tomorrow, { kind: 'daily' }, 'held', { until: null, count: null })))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      const tile = page.getByTestId('block-r1')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile.click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.keyboard.press('F2')
      const field = page.getByTestId('tile-name')
      await expect(field).toBeFocused()
      await page.keyboard.type('Raport')
      // The keys of the field: arrows and Delete edit the text, the block stays where it is.
      await page.keyboard.press('ArrowLeft')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowUp')
      await page.keyboard.press('ArrowDown')
      await shot(page, 'N9.1-1-pole-F2')
      await page.keyboard.press('Enter')
      await expect.poll(() => blocksOf(dataDir, tomorrow).find((b) => b.id === 'r1')?.name).toBe('Raport')
      expect(blocksOf(dataDir, tomorrow).find((b) => b.id === 'r1')?.startMin).toBe(hm(13))
      await expect(tile).toHaveAttribute('data-block-title', 'Raport')
      await expect(page.getByTestId('block-name')).toHaveValue('Raport')
      await shot(page, 'N9.1-2-raport')
      // F2, Delete in the field (a letter), Esc: nothing changes, the block stays, the panel and the selection stay.
      await page.keyboard.press('F2')
      await page.keyboard.press('End')
      await page.keyboard.press('Delete')
      await page.keyboard.press('Backspace')
      await page.keyboard.type('xyz')
      await page.keyboard.press('Escape')
      await expect(field).toHaveCount(0)
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(tile).toHaveAttribute('data-block-title', 'Raport')
      expect(blocksOf(dataDir, tomorrow).map((b) => [b.id, b.name, b.startMin])).toContainEqual(['r1', 'Raport', hm(13)])
      // The selection: F2 again still names this block (it is selected).
      await page.keyboard.press('F2')
      await expect(field).toBeFocused()
      await expect(field).toHaveValue('Raport')
      await page.keyboard.press('Control+a')
      await page.keyboard.press('Delete')
      await page.keyboard.press('Enter')
      await expect.poll(() => blocksOf(dataDir, tomorrow).find((b) => b.id === 'r1')?.name ?? null).toBeNull()
      await expect(tile).toHaveAttribute('data-block-title', 'Inne obowiązki')
      expect(blocksOf(dataDir, tomorrow).find((b) => b.id === 'r1')).toBeTruthy()

      // A block of the series: renamed on tomorrow only.
      const ser = page.locator('[data-block-title="Kurs"]')
      await expect(ser).toBeVisible({ timeout: 15_000 })
      await ser.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await ser.click()
      await page.keyboard.press('F2')
      await expect(field).toBeFocused()
      await page.keyboard.press('Control+a')
      await page.keyboard.type('Kurs – lekcja 1')
      await page.keyboard.press('Enter')
      await expect(page.locator('[data-block-title="Kurs – lekcja 1"]')).toBeVisible({ timeout: 15_000 })
      await shot(page, 'N9.1-3-seria-dzis')
      const seriesFile = readJson(join(dataDir, 'series/sr1.json')) as { versions: Record<string, { block: { name: string } }> }
      expect(Object.values(seriesFile.versions).map((v) => v.block.name)).toEqual(['Kurs'])
      // „Tydzień”: tomorrow „Kurs – lekcja 1”, the day after „Kurs”.
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('week')).toBeVisible()
      // The week of tomorrow (a Sunday's tomorrow is next week).
      if (mondayOf(tomorrow) !== mondayOf(today)) await page.getByTestId('week-next').click().catch(() => undefined)
      const wTomorrow = page.locator(`[data-testid^="week-block-${tomorrow}-"]`).filter({ hasText: 'Kurs' })
      const wAfter = page.locator(`[data-testid^="week-block-${after}-"]`).filter({ hasText: 'Kurs' })
      await expect(wTomorrow).toContainText('Kurs – lekcja 1', { timeout: 15_000 })
      if (mondayOf(after) === mondayOf(tomorrow)) {
        await expect(wAfter).toContainText('Kurs')
        await expect(wAfter).not.toContainText('lekcja')
      }
      await shot(page, 'N9.1-4-tydzien')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
