/**
 * „Tego wiersza już nie ma” (D946, D947): a double click on „Nie było” of a block not done in the evening ritual answers once – the row goes
 * and no toast comes up (before: the second click met the row the first one had taken, and its refusal stayed red in the corner). The
 * day without work has its ritual once the plan's last block has ended (D1037); its first day is today (D320). Not run in the first 70
 * minutes of the logical day (the block stands before now, after its start at 04:00).
 */
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { logicalMinuteOf } from '../../src/shared/time/day'
import { launch, logicalToday, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('rytuał: dwuklik „Nie było” – jedna odpowiedź, wiersz znika, bez czerwonego dymka (D946, D947)', async () => {
  const nowMin = logicalMinuteOf(logicalToday(), Date.now())
  test.skip(nowMin < 4 * 60 + 70, 'blok przed „teraz” nie mieści się jeszcze w dobie logicznej (od 04:00)')
  const start = Math.floor((nowMin - 65) / 5) * 5
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-ritual-twice-'))
  // A block of „Sprawy domowe” at the computer (life, not work), over before now: the day stays without work and its ritual is due (D1037).
  const { today } = seedAwake(dataDir, [{ id: 'z1', categoryId: 'sprawy', variantId: 'przy-komputerze', startMin: start, durationMin: 30, fixed: false, origin: 'user', name: 'Zakupy' }])
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: today }, null, 2))
  /** Today's events of the block (every computer's file). */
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
        .map((l) => JSON.parse(l) as { k: string; block?: string })
        .filter((e) => e.block === 'z1')
    )
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      const cancel = page.getByTestId('ritual-skipped-cancel-z1')
      // D1063: the card starts folded – its rows under „Pokaż wszystkie wydarzenia ▸”.
      await page.getByTestId('ritual-unfold').click({ timeout: 30_000 })
      await expect(cancel).toBeVisible({ timeout: 30_000 })
      await cancel.dblclick()
      await expect(cancel).toHaveCount(0, { timeout: 15_000 })
      await expect.poll(() => logged().filter((e) => e.k === 'block.cancel').length, { timeout: 15_000 }).toBe(1)
      // The ritual read again after the answer; nothing red in the corner (an error toast is `role=alert`, with „Błąd”).
      await expect(page.getByTestId('ritual')).toBeVisible()
      await expect(page.getByRole('alert')).toHaveCount(0)
      expect(logged().filter((e) => e.k === 'block.cancel')).toHaveLength(1)
      // The second click never reached the main process: no refusal in main.log (T5201), no red toast traced (T5203).
      const log = readFileSync(join(userData, 'logs', 'main.log'), 'utf8')
      expect(log).not.toContain('działanie dnia odrzucone: ritualAnswer')
      expect(log).not.toContain('okno: czerwony dymek')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
