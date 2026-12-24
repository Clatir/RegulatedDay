/**
 * D1069: „Jak się czujesz? · jak zwykle · pytania ▸” in the main window's bar while the check-in is to do, in the morning plan's reminder window (here
 * from about 30 min before now: the day's wake an hour before now or at 04:00, the reminder after it). „pytania ▸” – the morning plan's card on the check-in's questions;
 * „jak zwykle” – the check-in of eight „nie” written without the window (the event the card's „Zapisz” writes), the card's check-in gone; then
 * „Check-in: jak zwykle · Cofnij” – its „Cofnij” takes the check-in back (the line asks again). The boundary to approve: „Plan poranny czeka · Zatwierdź” under it all
 * the time (D1109 – `morning-bar.spec.ts`). The app's clock at 10:00 of the logical day (ZT1; the plan serves 04:05–16:50: the wake can be 04:00–12:00, the reminder 1 min – 2 h after it, its
 * line 3 h) – the day: `checkinBarPlan` (whole minutes, T6119).
 */
import { readdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { USUAL_ANSWERS } from '../../src/shared/engine/checkin'
import { CHECKIN_BAR_FROM, CHECKIN_BAR_TO, checkinBarPlan } from '../fixtures/checkinBar'
import { logicalDayOf } from '../../src/shared/time/day'
import { runDayAt } from '../helpers/testClock'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('pasek okna: „jak zwykle” zapisuje check-in, karta okna bez check-inu; „Cofnij” i „pytania ▸” (D1068, D1069)', async () => {
  const now = runDayAt(10 * 60)
  const { nowMin, wakeMin, afterWake, at } = checkinBarPlan(logicalDayOf(now), now)
  expect(nowMin >= CHECKIN_BAR_FROM && nowMin <= CHECKIN_BAR_TO).toBe(true)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-checkin-bar-'))
  const { today, dayFile } = seedAwake(dataDir, [{ id: 'w1', categoryId: 'analiza', startMin: at, durationMin: 60, fixed: false, origin: 'user' }], { reminders: { morningAfterWakeMin: afterWake, morningBeforeFixedMin: 0, ritualBeforeBedMin: 30 }, at: now })
  writeFileSync(dayFile, JSON.stringify({ ...JSON.parse(readFileSync(dayFile, 'utf8')), wakeMin }, null, 2))
  /** Today's check-ins and undos (every computer's file). */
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
        .map((l) => JSON.parse(l) as { k: string; id: string; target?: string; answers?: unknown })
        .filter((e) => e.k === 'energy.checkin' || e.k === 'undo')
    )
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      const line = page.getByTestId(`bar-line-remind:${today}:checkin`)
      await expect(line).toContainText('Jak się czujesz?', { timeout: 30_000 })
      // D1109: the morning plan stands under it at once, with its own „Zatwierdź” – „nie dziś” only once the check-in is answered.
      await expect(page.getByTestId(`bar-line-remind:${today}:morning`).getByRole('button')).toHaveText(['Zatwierdź', 'Otwórz'], { timeout: 15_000 })
      // „pytania ▸”: the morning plan's list with the check-in's eight questions unfolded.
      await page.getByTestId('bar-act-remind-questions').click()
      await expect(page.getByTestId('checkin-0')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('checkin-skip')).toBeVisible()
      expect(logged()).toEqual([])
      // „jak zwykle”: the check-in of eight „nie”, without the window's „Zatwierdź”.
      await page.getByTestId('bar-act-remind-usual').click()
      await expect.poll(() => logged().map((e) => [e.k, e.answers]), { timeout: 15_000 }).toEqual([['energy.checkin', USUAL_ANSWERS]])
      await expect(page.getByTestId(`bar-line-checkinDone:${today}`)).toContainText('Check-in: jak zwykle')
      // The window's list after the save: the check-in is gone from it.
      await expect(page.getByTestId('checkin')).toHaveCount(0, { timeout: 15_000 })
      await expect(page.getByTestId('morning-plan')).toBeVisible()
      // „Cofnij”: the check-in taken back – the bar asks again, the card has its check-in again.
      await page.getByTestId('bar-act-checkinDone-undo').click()
      const checkin = logged().find((e) => e.k === 'energy.checkin')!
      await expect.poll(() => logged().filter((e) => e.k === 'undo').map((e) => e.target), { timeout: 15_000 }).toEqual([checkin.id])
      await expect(line).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('checkin')).toBeVisible({ timeout: 15_000 })
      // Once more – the boundary still to approve: the morning plan's line, now with „nie dziś”.
      await page.getByTestId('bar-act-remind-usual').click()
      await expect.poll(() => logged().filter((e) => e.k === 'energy.checkin').length, { timeout: 15_000 }).toBe(2)
      await expect(page.getByTestId(`bar-line-remind:${today}:morning`)).toContainText('Plan poranny czeka', { timeout: 30_000 })
      await expect(page.getByTestId(`bar-line-remind:${today}:morning`).getByRole('button')).toHaveText(['Zatwierdź', 'Otwórz', 'nie dziś'], { timeout: 15_000 })
      await expect(line).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
