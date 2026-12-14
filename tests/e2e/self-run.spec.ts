/**
 * „Zaczyna się sam” / „Kończy się sam” (D1041, D1045, D1046) in the app: a block set to start by itself 4 min ahead is told in the bar („… zacznie się sam
 * o HH:MM · Nie zaczynaj”, a quiet line) and on its tile in „Dziś” at once (the bar's view – no leader needed); once the computer settled as the leader
 * (≥ 3 min after the start, T… `settle.ts`), a flexible block set to start by itself whose hour has come starts by itself (`autoStart`), the second one beside
 * it behind (D1045); a block of a subcategory set to end by itself („Kończy się sam: tak” in the settings) ends by itself at its planned end (`autoEnd`).
 * Away from the computer (meals) – their start needs no use of the computer (CI has no input).
 */
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { clock, logicalClock } from '../../src/shared/format'
import { DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { logicalMinuteOf } from '../../src/shared/time/day'
import { launch, logicalToday, withMainLog } from './app'
import { seedAwake } from './seedAwake'

/** The computer settled as the leader (`presence.settled`, `seenLeader`): only then it writes the automatic actions (as `bar-windows.spec.ts`). */
async function leaderSettled(dataDir: string): Promise<void> {
  const settled = () => {
    try {
      const dir = join(dataDir, '.presence')
      return readdirSync(dir).some((name) => {
        const p = JSON.parse(readFileSync(join(dir, name), 'utf8')) as { computer?: unknown; seenLeader?: unknown; settled?: unknown }
        return p.settled === true && typeof p.computer === 'string' && p.seenLeader === p.computer
      })
    } catch {
      return false
    }
  }
  await expect.poll(settled, { message: 'komputer nie ustalił się jako prowadzący', timeout: 11 * 60_000, intervals: [5_000] }).toBe(true)
}

test('„Zaczyna się sam” / „Kończy się sam”: zapowiedź, start sam (obok bloku z przodu), koniec sam (D1041, D1045, D1046)', async () => {
  test.setTimeout(16 * 60_000)
  const now = Math.floor(logicalMinuteOf(logicalToday(), Date.now()))
  // The blocks and the leader's settling within the logical day (it ends at 04:00).
  test.skip(now > 28 * 60 - 45, 'doba logiczna kończy się o 04:00')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-self-run-'))
  const inne = DEFAULT_SETTINGS.categories.inne!
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'f', categoryId: 'posilek', name: 'Obiad', startMin: now, durationMin: 30, fixed: false, origin: 'user', autoStart: true },
      { id: 'z', categoryId: 'posilek', name: 'Kolacja', startMin: now + 4, durationMin: 60, fixed: false, origin: 'user', autoStart: true }
    ],
    { categories: { ...DEFAULT_SETTINGS.categories, inne: { ...inne, autoEnd: true } } }
  )
  /** The automatic events of today's logs („k rule block [bg]”), in the order written. */
  const autos = () => {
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
        .filter((l) => l.includes('"autoRule"'))
        .map((l) => JSON.parse(l) as { k: string; autoRule: string; block?: string; bg?: boolean })
        .filter((e) => e.autoRule === 'autoStart' || e.autoRule === 'autoEnd')
        .map((e) => `${e.k} ${e.autoRule} ${e.block}${e.bg ? ' bg' : ''}`)
    )
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      // „Kolacja” in 4 min: the bar's quiet line with „Nie zaczynaj”, and the tile's note. The bar tells the wall clock (no „+1” after midnight,
      // as every bar line), the tile the logical day's hour („00:38 +1”).
      const line = page.getByTestId('bar-main').getByTestId(`bar-line-autoStart:${today}:z`)
      await expect(line).toContainText(`Kolacja – zacznie się sam o ${clock((now + 4) % 1440)}`, { timeout: 30_000 })
      await expect(line).toContainText('Nie zaczynaj')
      await expect(page.getByTestId('block-z')).toContainText(`zacznie się sam o ${logicalClock(now + 4)}`)

      await leaderSettled(dataDir)
      // „Obiad” – its hour came: it started by itself in front; „Kolacja” – beside it, behind (D1045).
      await expect.poll(autos, { timeout: 60_000 }).toEqual(['block.start autoStart f', 'block.start autoStart z bg'])
      // „Inne obowiązki” ends by itself (the subcategory's „Kończy się sam: tak”): a block of 1 min begun now ends at its planned end, done.
      expect(await page.evaluate(() => window.rd.timer({ a: 'finish', block: 'f' }))).toMatchObject({ ok: true })
      expect(await page.evaluate(() => window.rd.timer({ a: 'startNew', block: 'e2e-end', categoryId: 'inne', durationMin: 1 }))).toMatchObject({ ok: true })
      await expect.poll(autos, { timeout: 150_000, intervals: [2_000] }).toContain('block.end autoEnd e2e-end')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
