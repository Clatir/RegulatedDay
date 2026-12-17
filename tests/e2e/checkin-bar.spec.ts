/**
 * D1069: „Jak się czujesz? · jak zwykle · pytania ▸” in the main window's bar while the check-in is to do, in the morning plan's reminder window (here
 * from about 30 min before now: the day's wake an hour before now or at 04:00, the reminder after it). „pytania ▸” – the morning plan's card on the check-in's questions;
 * „jak zwykle” – the check-in of eight „nie” written without the window (the event the card's „Zapisz” writes), the card's check-in gone; then
 * „Check-in: jak zwykle · Cofnij” – its „Cofnij” takes the check-in back (the line asks again). After 10 s, the boundary still to approve: „Plan poranny
 * czeka”. Runs between 04:05 and 16:50 (the wake can be 04:00–12:00, the reminder 1 min – 2 h after it, its line 3 h).
 */
import { readdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { USUAL_ANSWERS } from '../../src/shared/engine/checkin'
import { logicalMinuteOf } from '../../src/shared/time/day'
import { launch, logicalToday, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('pasek okna: „jak zwykle” zapisuje check-in, karta okna bez check-inu; „Cofnij” i „pytania ▸” (D1068, D1069)', async () => {
  const nowMin = logicalMinuteOf(logicalToday(), Date.now())
  test.skip(nowMin < 4 * 60 + 5 || nowMin > 16 * 60 + 50, 'linia przypomnienia stoi od 1 min do 2 h po pobudce (04:00–12:00) przez 3 h')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-checkin-bar-'))
  const wakeMin = Math.min(12 * 60, Math.max(4 * 60, nowMin - 60))
  // The reminder about 30 min before now (at least 1 min after the wake, at most 2 h).
  const afterWake = Math.min(120, Math.max(1, nowMin - 30 - wakeMin))
  // A work block later today: a boundary to approve.
  const at = Math.ceil((nowMin + 60) / 5) * 5
  const { today, dayFile } = seedAwake(dataDir, [{ id: 'w1', categoryId: 'analiza', startMin: at, durationMin: 60, fixed: false, origin: 'user' }], { reminders: { morningAfterWakeMin: afterWake, morningBeforeFixedMin: 0, ritualBeforeBedMin: 30 } })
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
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      const line = page.getByTestId(`bar-line-remind:${today}:checkin`)
      await expect(line).toContainText('Jak się czujesz?', { timeout: 30_000 })
      await expect(page.getByTestId(`bar-line-remind:${today}:morning`)).toHaveCount(0)
      // „pytania ▸”: the morning plan's card on the check-in's eight questions (before „Cele na <miesiąc>”).
      await page.getByTestId('bar-act-remind-questions').click()
      await expect(page.getByTestId('checkin-0')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('checkin-skip')).toBeVisible()
      expect(logged()).toEqual([])
      // „jak zwykle”: the check-in of eight „nie”, without the window's „Zapisz”.
      await page.getByTestId('bar-act-remind-usual').click()
      await expect.poll(() => logged().map((e) => [e.k, e.answers]), { timeout: 15_000 }).toEqual([['energy.checkin', USUAL_ANSWERS]])
      await expect(page.getByTestId(`bar-line-checkinDone:${today}`)).toContainText('Check-in: jak zwykle')
      // The window's card after the save: the check-in is gone from it.
      await expect(page.getByTestId('checkin')).toHaveCount(0, { timeout: 15_000 })
      await expect(page.getByTestId('morning-plan')).toBeVisible()
      // „Cofnij”: the check-in taken back – the bar asks again, the card has its check-in again.
      await page.getByTestId('bar-act-checkinDone-undo').click()
      const checkin = logged().find((e) => e.k === 'energy.checkin')!
      await expect.poll(() => logged().filter((e) => e.k === 'undo').map((e) => e.target), { timeout: 15_000 }).toEqual([checkin.id])
      await expect(line).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('checkin')).toBeVisible({ timeout: 15_000 })
      // Once more – and after its 10 s, the boundary still to approve: the morning plan's line.
      await page.getByTestId('bar-act-remind-usual').click()
      await expect.poll(() => logged().filter((e) => e.k === 'energy.checkin').length, { timeout: 15_000 }).toBe(2)
      await expect(page.getByTestId(`bar-line-remind:${today}:morning`)).toContainText('Plan poranny czeka', { timeout: 30_000 })
      await expect(line).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
