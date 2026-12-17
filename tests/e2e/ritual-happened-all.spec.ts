/**
 * D1075 „Wszystkie odbyły się wg planu (N)” in the evening ritual: two blocks not begun, over before now – one click writes „odbył się” for each (a start
 * by the plan and a done end, as the row's own „Odbył się”), one „Cofnij” takes both back. Not run in the first 70 minutes of the logical day.
 */
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { logicalMinuteOf } from '../../src/shared/time/day'
import { launch, logicalToday } from './app'
import { seedAwake } from './seedAwake'

test('rytuał: „Wszystkie odbyły się wg planu (2)” – oba bloki „odbył się”, „Cofnij” przywraca oba wiersze (D1075)', async () => {
  const nowMin = logicalMinuteOf(logicalToday(), Date.now())
  test.skip(nowMin < 4 * 60 + 70, 'bloki przed „teraz” nie mieszczą się jeszcze w dobie logicznej (od 04:00)')
  const start = Math.floor((nowMin - 65) / 5) * 5
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-ritual-happened-'))
  const { today } = seedAwake(dataDir, [
    { id: 'z1', categoryId: 'sprawy', variantId: 'przy-komputerze', startMin: start, durationMin: 30, fixed: false, origin: 'user', name: 'Zakupy' },
    { id: 'z2', categoryId: 'sprawy', variantId: 'przy-komputerze', startMin: start + 30, durationMin: 30, fixed: false, origin: 'user', name: 'Porządki' }
  ])
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: today }, null, 2))
  /** Today's events of the blocks (every computer's file), without the undone ones. */
  const logged = () => {
    const dir = join(dataDir, 'log', today.slice(0, 4), today)
    let names: string[] = []
    try {
      names = readdirSync(dir).filter((n) => n.endsWith('.jsonl'))
    } catch {
      return []
    }
    const all = names.flatMap((n) =>
      readFileSync(join(dir, n), 'utf8')
        .split('\n')
        .filter((l) => l.trim())
        .map((l) => JSON.parse(l) as { id?: string; k: string; block?: string; target?: string; how?: string })
    )
    const undone = new Set(all.filter((e) => e.k === 'undo').map((e) => e.target))
    return all.filter((e) => (e.block === 'z1' || e.block === 'z2') && e.k !== 'undo' && !undone.has(e.id))
  }
  const { app, page, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await page.getByTestId('ritual-unfold').click({ timeout: 30_000 })
    const all = page.getByTestId('ritual-all-happened-parked')
    await expect(all).toHaveText('Wszystkie odbyły się wg planu (2)', { timeout: 30_000 })
    await all.click()
    await expect(page.getByTestId('ritual-skipped-happened-z1')).toHaveCount(0, { timeout: 15_000 })
    await expect(page.getByTestId('ritual-skipped-happened-z2')).toHaveCount(0)
    await expect.poll(() => logged().filter((e) => e.k === 'block.start' && e.how === 'plan').length, { timeout: 15_000 }).toBe(2)
    expect(logged().filter((e) => e.k === 'block.end')).toHaveLength(2)
    // One toast with one „Cofnij” – the words and the undo of „Potwierdź minione wg planu”.
    const toast = page.getByText('Potwierdzono wg planu: 2 bloki')
    await expect(toast).toBeVisible()
    await page.getByRole('button', { name: 'Cofnij' }).first().click()
    await expect.poll(() => logged().length, { timeout: 15_000 }).toBe(0)
    await expect(page.getByTestId('ritual-skipped-happened-z1')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId('ritual-all-happened-parked')).toHaveText('Wszystkie odbyły się wg planu (2)')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
