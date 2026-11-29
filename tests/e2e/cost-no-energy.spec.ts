/**
 * D648 in the app: the window of a tile's cost in „Dziś” has a row of its own „Nie licz do energii” under its numbers and buttons. A click writes the
 * block's own switch to the day's file (the rest of the block as it was), the toast „Blok nie liczy się do energii · Cofnij” puts it back. Runs at any
 * hour but 02:00–03:00 (the block at 02:00 of the night after, as `cost-template.spec.ts`). D661: while the switch is on, the label of the tile has the
 * struck-through bolt „Nie liczy się do energii” (`block-ne-cost-no-energy`); „Cofnij” takes it away.
 */
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('„Nie licz do energii” (D648): przełącznik w okienku kosztu zapisuje blok w pliku dnia, „Cofnij” przywraca', async () => {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', hourCycle: 'h23' }).format(new Date()))
  test.skip(hour === 2, 'blok o 02:00 nocy po – w tej godzinie trwa')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cost-no-energy-'))
  const { dayFile } = seedAwake(dataDir, [{ id: 'ne', categoryId: 'analiza', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user', note: 'zostaje' }])
  const blockOf = () => (JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string; noEnergy?: boolean | null; note?: string }> }).blocks.find((b) => b.id === 'ne')!
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      const label = page.getByTestId('block-ne-cost')
      await expect(label).toBeVisible({ timeout: 30_000 })
      // Scrolled first and its own scroll let go – a scroll of the page closes the window (D501).
      await label.scrollIntoViewIfNeeded()
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
      await label.click()
      await expect(page.getByTestId('cost-pop-no-energy-row')).toHaveText('Nie licz do energii')
      await expect(page.getByTestId('cost-pop-no-energy')).not.toBeChecked()
      await page.getByTestId('cost-pop-no-energy').click()
      await expect.poll(blockOf, { timeout: 15_000 }).toMatchObject({ noEnergy: true, note: 'zostaje' })
      await expect(page.getByTestId('cost-pop-no-energy')).toBeChecked()
      // D661: the bolt on the label, with its words.
      const bolt = page.getByTestId('block-ne-cost-no-energy')
      await expect(bolt).toBeVisible()
      await expect(bolt).toHaveAttribute('title', 'Nie liczy się do energii')
      const toast = page.getByRole('status').filter({ hasText: 'Blok nie liczy się do energii' })
      await toast.getByTestId('toast-action').click()
      await expect.poll(() => blockOf().noEnergy ?? null, { timeout: 15_000 }).toBeNull()
      expect(blockOf().note).toBe('zostaje')
      await expect(page.getByTestId('block-ne-cost-no-energy')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
