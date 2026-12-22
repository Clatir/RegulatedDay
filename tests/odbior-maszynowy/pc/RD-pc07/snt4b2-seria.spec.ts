// RD-pc07: SNT4b.2 – the case without an automatic test (D423): „Zakończ serię” takes today's not-begun occurrence off the plan and
// its own attachment goes to the bin; the series' own attachment stays; „Cofnij” brings both back.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { newSeries } from '../../../../src/shared/engine/series'
import { seriesJson } from '../../../../src/shared/model/series'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { NOW, TODAY, attachmentRecords, seedFolder, shot } from './helpers'

const dayTile = (page: Page, name: string) => page.getByTestId('today').locator('button[data-testid^="block-"]').filter({ hasText: name })

test('SNT4b.2 (D423): „Zakończ serię” zdejmuje dzisiejsze niezaczęte wystąpienie – jego własny załącznik do kosza, załącznik serii zostaje; „Cofnij” przywraca', async () => {
  const dir = seedFolder('ser-end')
  const block = { categoryId: 'nauka', variantId: null, startMin: 18 * 60, durationMin: 30, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: 'Seria S', routine: null }
  mkdirSync(join(dir, 'series'), { recursive: true })
  writeFileSync(join(dir, 'series', 'sr1.json'), JSON.stringify(seriesJson(newSeries('sr1', block as never, '2026-12-19', { kind: 'daily' }, 'held', { until: null, count: null }))))
  const src = mkdtempSync(join(tmpdir(), 'rd-pc07-src-'))
  const pdf = join(src, 'plik.pdf')
  writeFileSync(pdf, Buffer.alloc(1024, 0x41))
  const { app, page, userData, errors } = await launch({ now: NOW, env: { RD_DATA_DIR: dir, RD_E2E_ATTACH: pdf } })
  const rows = page.getByTestId('attachment')
  const state = () => {
    const all = attachmentRecords(dir)
    const of = (scope: string) => all.filter((r) => r.owner.scope === scope).map((r) => (r.removedAt == null ? 'jest' : 'kosz'))
    return { seria: of('series'), dzis: of('day') }
  }
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // The series' own attachment (a link) in its editor.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('series-item').click()
      await page.getByTestId('attach-link-add').click()
      await page.getByTestId('attach-link-input').fill('example.org/seria')
      await page.getByTestId('attach-link-input').press('Enter')
      await expect(rows).toHaveCount(1, { timeout: 30_000 })
      // Today's occurrence (18:00, not begun at 12:00) gets a file of its own.
      await page.getByTestId('nav-today').click()
      await openBlock(dayTile(page, 'Seria S'))
      await page.getByTestId('attach-pick').click()
      await expect(rows).toHaveCount(2, { timeout: 30_000 })
      await page.keyboard.press('Escape')
      await expect.poll(state).toEqual({ seria: ['jest'], dzis: ['jest'] })

      // „Zakończ serię” (last day – yesterday).
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('series-item').click()
      await page.getByTestId('series-end-now').click()
      const toast = page.getByRole('status').filter({ hasText: 'Seria zakończona' })
      await expect(toast).toBeVisible({ timeout: 30_000 })
      await expect(toast.getByTestId('toast-action')).toHaveText('Cofnij')
      await expect.poll(state).toEqual({ seria: ['jest'], dzis: ['kosz'] })
      await shot(page, 'SNT4b.2-1-seria-zakonczona')
      await page.getByTestId('nav-today').click()
      await expect(dayTile(page, 'Seria S')).toHaveCount(0, { timeout: 30_000 })
      await shot(page, 'SNT4b.2-2-dzis-bez-wystapienia')
      // „Cofnij” from the undo stack (the line was on the other page): the occurrence and its attachment are back.
      await page.keyboard.press('Control+z')
      await expect.poll(state, { timeout: 30_000 }).toEqual({ seria: ['jest'], dzis: ['jest'] })
      await expect(dayTile(page, 'Seria S')).toHaveCount(1, { timeout: 30_000 })
      await openBlock(dayTile(page, 'Seria S'))
      await expect(rows).toHaveCount(2, { timeout: 30_000 })
      await shot(page, 'SNT4b.2-3-po-cofnij')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
