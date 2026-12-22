/**
 * RD-pc12 – N1.2 / N1.3: „Bloki przy komputerze jednym ciągiem” (D570, D620) in the built app on Linux. The system's idle time
 * (powerMonitor.getSystemIdleTime – the app's only source of input, T464) is stubbed to 0 s in the main process: „pracujesz”. Only the
 * settled leader (3–10 min after the start) writes the chain.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { logicalDayOf, logicalMinuteOf } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { logEvents, shot, tmp } from './helpers'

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

test('N1.2 + N1.3 ciąg A → B: „Dalej: B · Cofnij”, B biegnie, bez „Dalej?”, dwa wiersze automatyczne; „Cofnij” w 10 s – A biegnie, B niezaczęty, „Dalej?”, ciąg nie wraca', async () => {
  test.setTimeout(18 * 60_000)
  const at = runDayAt()
  const nowMin = Math.floor(logicalMinuteOf(logicalDayOf(at), at))
  const dataDir = tmp('n1-chain')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'e2e-next', categoryId: 'projekty', name: 'Raport', startMin: nowMin + 5, durationMin: 30, fixed: false, origin: 'user' },
      { id: 'e2e-later', categoryId: 'inne', startMin: nowMin + 60, durationMin: 30, fixed: false, origin: 'user' }
    ],
    { deskChain: true, at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      // „Pracujesz”: the system's idle time 0 s (no real input under xvfb).
      await app.evaluate(({ powerMonitor }) => {
        Object.defineProperty(powerMonitor, 'getSystemIdleTime', { value: () => 0, configurable: true, writable: true })
        Object.defineProperty(powerMonitor, 'getSystemIdleState', { value: () => 'active', configurable: true, writable: true })
      })
      expect(await app.evaluate(({ powerMonitor }) => powerMonitor.getSystemIdleTime())).toBe(0)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await leaderSettled(dataDir)
      // A: a block at the computer of one minute begun now (as „Pracuję” – 1 min); B „Raport” by its own hour within 5 min of A's end.
      expect(await page.evaluate(() => window.rd.timer({ a: 'startNew', block: 'e2e-chain', categoryId: 'inne', durationMin: 1 }))).toMatchObject({ ok: true })
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).buttons.nextName ?? null), { timeout: 15_000 }).toBe('Raport')
      const main = page.getByTestId('bar-main')
      const line = main.locator('[data-testid^="bar-line-deskChain:"]')
      await expect(line).toContainText('Dalej: Raport', { timeout: 150_000 })
      await expect(line).toContainText('Cofnij')
      await shot(page, 'N1.2-1-linia-dalej')
      // B runs, A done; no „Dalej?”.
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).block?.name ?? null), { timeout: 5_000 }).toBe('Raport')
      expect(await page.evaluate(async () => ((await window.rd.widget()) as { question?: { text?: string } | null }).question?.text ?? null)).not.toBe('Dalej?')
      const chain = logEvents(dataDir, today, '"autoRule":"deskChain"').map((e) => `${e.k} ${e.block}`)
      expect(chain).toEqual(['block.end e2e-chain', 'block.start e2e-next'])

      // N1.3: „Cofnij” within the 10 s.
      await main.getByTestId(/bar-act-deskChain-undo/).first().click()
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).block?.name ?? null), { timeout: 5_000 }).toBe('Inne obowiązki')
      await expect(line).toHaveCount(0)
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).buttons.nextName ?? null), { timeout: 5_000 }).toBe('Raport')
      // „Dalej?” now (A's end gone by), the chain does not come back.
      await expect.poll(() => page.evaluate(async () => ((await window.rd.widget()) as { question?: { text?: string } | null }).question?.text ?? null), { timeout: 30_000 }).toBe('Dalej?')
      await expect(main.getByTestId('bar-q-next')).toBeVisible()
      await shot(page, 'N1.3-1-po-cofnij-dalej-pytanie')
      await page.waitForTimeout(5_000)
      await expect(main.locator('[data-testid^="bar-line-deskChain:"]')).toHaveCount(0)
      const after = logEvents(dataDir, today, '"autoRule":"deskChain"').filter((e) => e.k === 'block.start')
      expect(after).toHaveLength(1)
      
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
