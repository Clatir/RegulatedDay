// RD-pc07: SNT5.1 (steps list in the block's panel) and SNT5.2 (order, counter on the tile in „Dziś” and „Tydzień”).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { NOW, TODAY, dayRel, seedFolder, shot } from './helpers'

test('SNT5.1 + SNT5.2: Enter zostawia kursor, pusty krok odrzucony z komunikatem, tytuł zapisany po opuszczeniu, „Krok usunięty · Cofnij”, Alt+↓ z kursorem, „✓ 2/4” w „Dziś” i „Tygodniu”, kopia dnia odznaczona', async () => {
  const dir = seedFolder('steps', {
    days: {
      [TODAY]: {
        blocks: [
          { id: 's1', categoryId: 'inne', startMin: 17 * 60 + 15, durationMin: 90, fixed: false, name: 'Blok K' },
          { id: 's2', categoryId: 'inne', startMin: 19 * 60, durationMin: 60, fixed: false, name: 'Blok bez' }
        ]
      }
    }
  })
  const read = (date: string) => JSON.parse(readFileSync(join(dir, dayRel(date)), 'utf8')) as { stepsDone?: Record<string, Record<string, boolean>>; blocks: Array<{ id: string; name?: string; steps?: Array<{ id: string; title: string; order: number }> }> }
  const { app, page, userData, errors } = await launch({ now: NOW, env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('block-s1')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-s1'))
      const panel = page.getByTestId('block-steps')
      const add = panel.getByTestId('step-add')
      await add.click()
      for (const [i, t] of ['Pierwszy', 'Drugi', 'Trzeci'].entries()) {
        await add.fill(t)
        await add.press('Enter')
        await expect(panel.getByTestId('step-title')).toHaveCount(i + 1)
        await expect(add).toBeFocused()
      }
      // An empty step: refused with the message, nothing added.
      await add.fill('   ')
      await add.press('Enter')
      await expect(page.getByText('Krok potrzebuje treści.')).toBeVisible()
      await expect(panel.getByTestId('step-title')).toHaveCount(3)
      await shot(page, 'SNT5.1-1-pusty-krok')
      // A tick: the panel and the tile.
      await panel.getByTestId('step-tick').first().click()
      await expect(panel.getByTestId('steps-counter')).toHaveText('✓ 1 z 3')
      await expect(page.getByTestId('block-s1').getByTestId('steps-counter')).toHaveText('✓ 1/3')
      // The title changed in place – saved on leaving the field, no question.
      const second = panel.getByTestId('step-title').nth(1)
      await second.click()
      await second.fill('Drugi poprawiony')
      await second.press('Tab')
      await expect.poll(() => read(TODAY).blocks.find((b) => b.id === 's1')!.steps!.map((s) => s.title).sort()).toEqual(['Drugi poprawiony', 'Pierwszy', 'Trzeci'])
      await expect(page.getByTestId('questions')).toHaveCount(0)
      // Remove the third: „Krok usunięty · Cofnij”.
      await panel.getByTestId('step-remove').nth(2).click()
      await expect(panel.getByTestId('step-title')).toHaveCount(2)
      const toast = page.getByRole('status').filter({ hasText: 'Krok usunięty' })
      await expect(toast).toBeVisible()
      await shot(page, 'SNT5.1-2-krok-usuniety')
      await toast.getByTestId('toast-action').click()
      await expect(panel.getByTestId('step-title')).toHaveCount(3)
      // A fourth step, a second tick: „✓ 2/4”.
      await add.fill('Czwarty')
      await add.press('Enter')
      await expect(panel.getByTestId('step-title')).toHaveCount(4)
      await panel.getByTestId('step-tick').nth(1).click()
      await expect(page.getByTestId('block-s1').getByTestId('steps-counter')).toHaveText('✓ 2/4')
      // Alt+↓ on the first: it moves, its tick goes with it, the cursor stays on it.
      const titles = () => panel.getByTestId('step-title').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))
      await panel.getByTestId('step-title').first().click()
      await page.keyboard.press('Alt+ArrowDown')
      await expect.poll(titles).toEqual(['Drugi poprawiony', 'Pierwszy', 'Trzeci', 'Czwarty'])
      await expect(panel.getByTestId('step-title').nth(1)).toBeFocused()
      await expect(panel.getByTestId('step-tick').nth(1)).toBeChecked()
      await expect(panel.getByTestId('step-tick').nth(0)).toBeChecked()
      await page.keyboard.press('Alt+ArrowUp')
      await expect.poll(titles).toEqual(['Pierwszy', 'Drugi poprawiony', 'Trzeci', 'Czwarty'])
      await expect(panel.getByTestId('step-title').nth(0)).toBeFocused()
      await expect(page.getByTestId('block-s2').getByTestId('steps-counter')).toHaveCount(0)
      await shot(page, 'SNT5.2-1-dzis-licznik')

      // „Tydzień”: the same counter, none on the block without steps.
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await expect(page.getByTestId(`week-block-${TODAY}-s1`).getByTestId('steps-counter')).toHaveText('✓ 2/4', { timeout: 30_000 })
      await expect(page.getByTestId(`week-block-${TODAY}-s1`).getByTestId('steps-counter')).toBeVisible()
      await expect(page.getByTestId(`week-block-${TODAY}-s2`)).toBeVisible()
      await expect(page.getByTestId(`week-block-${TODAY}-s2`).getByTestId('steps-counter')).toHaveCount(0)
      await page.getByTestId(`week-block-${TODAY}-s1`).scrollIntoViewIfNeeded()
      await shot(page, 'SNT5.2-2-tydzien-licznik')

      // A copy of the day: steps without ticks.
      await page.getByTestId('nav-today').click()
      await page.getByTestId('day-menu').click()
      await page.getByTestId('day-copy').click()
      const grid = page.getByTestId('copy-dialog')
      await grid.getByTestId('day-2026-12-24').click()
      await grid.getByTestId('copy-apply').click()
      await expect.poll(() => existsSync(join(dir, dayRel('2026-12-24'))), { timeout: 30_000 }).toBe(true)
      await expect.poll(() => read('2026-12-24').blocks.find((b) => b.name === 'Blok K')?.steps?.length ?? 0, { timeout: 30_000 }).toBe(4)
      const copied = read('2026-12-24')
      const copyId = copied.blocks.find((b) => b.name === 'Blok K')!.id
      expect(Object.keys(copied.stepsDone?.[copyId] ?? {})).toEqual([])
      await page.getByTestId('day-next').click()
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('day-title')).toContainText('24.12')
      await openBlock(page.getByTestId(`block-${copyId}`))
      await expect(page.getByTestId('block-steps').getByTestId('step-title')).toHaveCount(4)
      for (let i = 0; i < 4; i++) await expect(page.getByTestId('block-steps').getByTestId('step-tick').nth(i)).not.toBeChecked()
      await expect(page.getByTestId(`block-${copyId}`).getByTestId('steps-counter')).toHaveText('✓ 0/4')
      await shot(page, 'SNT5.1-3-kopia-dnia-odznaczona')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
