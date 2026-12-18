/**
 * ZT1: the app's wall clock at an hour of the logical day the run is in (`launch({ now })` → RD_TEST_NOW), whatever the hour CI runs at: the main process,
 * the main window and the desktop bar show the same minute, „Dziś” draws „teraz” at it and the main process counts its logical day. The night's „+ Blok” of
 * „Dziś” (D1086) at 01:30 on the computer – before ZT1 only the phone could run it at night (`tests/e2e-mobile/tel4.spec.ts`).
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { logicalClock } from '../../src/shared/format'
import { logicalDayOf, logicalMinuteOf } from '../../src/shared/time/day'
import { runDayAt } from '../helpers/testClock'
import { dataOpen, launch, viewPage, withMainLog } from './app'
import { seedAwake } from './seedAwake'

/** The hours of the logical day: 01:30 and 03:30 of the night after, 04:30 at its start, 15:00. */
const HOURS = [1530, 1650, 270, 900]

for (const minute of HOURS) {
  test(`zegar testowy (ZT1) ${logicalClock(minute)}: proces główny, okno główne i pasek pulpitu pokazują tę samą minutę, „teraz” na osi „Dziś” też`, async () => {
    const at = runDayAt(minute)
    const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-clock-'))
    const { today } = seedAwake(dataDir, [], { at })
    const started = Date.now()
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
    try {
      await withMainLog(userData, async () => {
        await dataOpen(page)
        const bar = await viewPage(app, 'bar')
        const main = await app.evaluate(() => Date.now())
        const shown = await page.evaluate(() => Date.now())
        const onBar = await bar.evaluate(() => Date.now())
        // The clock started at `at` and flows: never before it, never further than the time the test has taken.
        expect(main).toBeGreaterThanOrEqual(at)
        expect(main - at).toBeLessThanOrEqual(Date.now() - started + 1_000)
        expect(Math.abs(shown - main)).toBeLessThan(5_000)
        expect(Math.abs(onBar - main)).toBeLessThan(5_000)
        expect(logicalDayOf(main)).toBe(today)
        expect(await page.evaluate(() => window.rd.dataView().then((v) => v.today))).toBe(today)
        // „Dziś” counts its day at the window's own clock: the line „teraz HH:MM” at the main process's minute (the axis may draw a minute late).
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        const at0 = Math.floor(logicalMinuteOf(today, await app.evaluate(() => Date.now())))
        const words = [at0 - 1, at0, at0 + 1].map((m) => `teraz ${logicalClock(m)}`.replace('+', '\\+'))
        await expect
          .poll(async () => (await page.getByTestId('marker-teraz').innerText()).replace(/\s+/g, ' ').trim(), { timeout: 15_000 })
          .toMatch(new RegExp(`^(${words.join('|')})$`))
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  })
}

test('nocny „+ Blok” w „Dziś” na komputerze (D1086, ZT1): o 01:30 bez miejsca do 04:00 szkic Ctrl+N stoi 03:00–04:00', async () => {
  const at = runDayAt(90 + 1440)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-clock-night-'))
  const block = (id: string, startMin: number) => ({ id, name: id, categoryId: 'inne', startMin, durationMin: 60, fixed: false })
  seedAwake(dataDir, [block('Raport', 26 * 60), block('Notatki', 27 * 60)], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await dataOpen(page)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      const draft = page.getByTestId('draft-tile')
      await expect(draft).toHaveAttribute('data-start', String(27 * 60))
      await expect(draft).toHaveAttribute('data-end', String(28 * 60))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
