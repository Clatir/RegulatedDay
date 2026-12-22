// Machine acceptance RD-pc21 – 1.42.0-SO.3 (D708 p. 5, D711, D712): after a costly block ends, the regeneration („bufor dekompresji” before D712) is only
// proposed – „Regeneracja po „X” (N min) · Wstaw”; „Wstaw” puts it in with „Cofnij”, never over a fixed block.
import { expect, test } from '@playwright/test'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { placeLogical } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, seedLog, shot, startEv, tmp } from './helpers'

for (const fixedNext of [false, true]) {
  test(`1.42.0-SO.3 drogi blok zakończony – tylko propozycja „Regeneracja po „X” · Wstaw”, „Wstaw” z „Cofnij”${fixedNext ? ' (stały tuż za nim)' : ''}`, async () => {
    const at = runDayAt()
    const dataDir = tmp('so3')
    const next = fixedNext
      ? { id: 'fx', categoryId: 'inne', startMin: hm(15, 10), durationMin: 30, fixed: true, origin: 'user', name: 'Stały' }
      : { id: 'nx', categoryId: 'inne', startMin: hm(15, 5), durationMin: 30, fixed: false, origin: 'user', name: 'Następny' }
    const { today } = seedAwake(
      dataDir,
      [{ id: 'meet', categoryId: 'inne', startMin: hm(13, 30), durationMin: 90, fixed: false, origin: 'user', name: 'Spotkanie', costs: { head: 0, emotions: 18, senses: 0, body: 0 } }, next],
      { at, decompress: { ...DEFAULT_SETTINGS.decompress, on: true } }
    )
    seedLog(dataDir, today, [startEv('meet', placeLogical(today, hm(13, 30)), { durationMin: 90 })])
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
        const tile = page.getByTestId('block-meet')
        await expect(tile).toBeVisible({ timeout: 30_000 })
        await tile.scrollIntoViewIfNeeded()
        await openBlock(tile)
        await page.getByTestId('block-finish').click()
        await expect(tile.getByTestId('block-finished')).toBeVisible({ timeout: 15_000 })
        await page.keyboard.press('Escape')
        const regen = () => blocksOf(dataDir, today).filter((b) => b.categoryId === 'regeneracja')
        const proposal = page.getByTestId('buffer-proposal')
        // Nothing lays itself; the proposal over the axis.
        await page.waitForTimeout(2500)
        expect(regen()).toEqual([])
        const shown = await proposal.count()
        const text = shown ? ((await proposal.textContent()) ?? '') : '(brak propozycji)'
        test.info().annotations.push({ type: 'proposal', description: text })
        await shot(page, `1.42.0-SO.3-${fixedNext ? 'b' : 'a'}-1-propozycja`)
        if (!fixedNext) {
          await expect(proposal).toContainText('Regeneracja po „Spotkanie” (')
          await expect(page.getByTestId('buffer-proposal-insert')).toHaveText('Wstaw')
        }
        if (!shown) return
        await page.getByTestId('buffer-proposal-insert').click()
        await expect.poll(() => regen().length, { timeout: 15_000 }).toBe(1)
        const r = regen()[0]!
        const line = page.getByTestId('group-line-today')
        await expect(line).toContainText('Wstawiono regenerację po „Spotkanie”')
        test.info().annotations.push({ type: 'inserted', description: `${r.startMin}+${r.durationMin} · ${(await line.textContent()) ?? ''} · następny ${blocksOf(dataDir, today).find((b) => b.id === next.id)!.startMin}` })
        if (fixedNext) {
          // Never over the fixed block: it ends by 15:10, the fixed block stays.
          expect(r.startMin! + r.durationMin!).toBeLessThanOrEqual(hm(15, 10))
          expect(blocksOf(dataDir, today).find((b) => b.id === 'fx')!.startMin).toBe(hm(15, 10))
        }
        await shot(page, `1.42.0-SO.3-${fixedNext ? 'b' : 'a'}-2-wstawiono`)
        await page.getByTestId('group-line-today-undo').click()
        await expect.poll(() => regen().length, { timeout: 15_000 }).toBe(0)
        expect(blocksOf(dataDir, today).find((b) => b.id === next.id)!.startMin).toBe(next.startMin)
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  })
}
