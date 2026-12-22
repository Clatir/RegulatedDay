// RD-pc05 · E10.2: the month's goals on „Tydzień” – three „x z y” rows, the trading counters beside, „wstępne”, a value out of range
// refused under its field; the same goals on a second computer (another app identity on the same data folder).
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot } from './shot'

test('E10.2 cele miesięczne: studia 40 h, regeneracja 20 dni, dyscyplina 15 sesji – „x z y”, liczniki, „wstępne”, drugi komputer', async () => {
  test.setTimeout(300_000)
  const at = runDayAt(12 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc05-e102-'))
  const { today } = seedAwake(dataDir, [{ id: 'a', categoryId: 'inne', startMin: 13 * 60, durationMin: 60, fixed: false, origin: 'user' }], { at })
  const month = today.slice(0, 7)
  const goals = () => ((JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8')) as { goals?: Record<string, Record<string, number>> }).goals ?? {})[month] ?? {}
  {
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
        await page.keyboard.press('Control+Digit3')
        await expect(page.getByTestId('week')).toBeVisible()
        await page.getByTestId('goals-edit').click()
        // Out of range – the reason under the field, nothing saved.
        await page.getByTestId('goal-set-regen').fill('45')
        await page.getByTestId('goal-set-regen').press('Enter')
        await expect(page.getByTestId('goal-set-regen-error')).toBeVisible()
        console.log('komunikat zakresu:', await page.getByTestId('goal-set-regen-error').textContent())
        await shot(page, 'E10.2-01-zakres-pola')
        for (const [area, v] of [['study', '40'], ['regen', '20'], ['trading', '15']] as const) {
          await page.getByTestId(`goal-set-${area}`).fill(v)
          await page.getByTestId(`goal-set-${area}`).press('Enter')
          await expect.poll(() => goals()[area], { timeout: 15_000 }).toBe(Number(v))
        }
        await page.getByTestId('goals-edit').click()
        await expect(page.getByTestId('goal-study-text')).toHaveText('0 z 40 h', { timeout: 20_000 })
        await expect(page.getByTestId('goal-regen-text')).toHaveText(/^\d+ z 20 dni$/)
        await expect(page.getByTestId('goal-trading-text')).toHaveText(/^\d+ z 15 sesji$/)
        await expect(page.getByTestId('goal-trading-counters')).toHaveText(/^przedłużone: \d+ · poza planem: \d+$/)
        await expect(page.getByTestId('goals-note').first()).toHaveText('wstępne')
        // No judging colours: the numbers in the ordinary text colours.
        const classes = await page.locator('[data-testid$="-text"][data-testid^="goal-"]').evaluateAll((els) => els.map((e) => e.className))
        for (const c of classes) expect(c).not.toMatch(/rose|red|danger|amber/)
        await page.getByTestId('goals-panel').scrollIntoViewIfNeeded()
        await shot(page, 'E10.2-02-cele-postep')
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
  // The second computer: another app (its own userData, its own computer id) on the same folder.
  {
    const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at + 60_000 })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
        await page.getByTestId('nav-week').click()
        await expect(page.getByTestId('goal-study-text')).toHaveText('0 z 40 h', { timeout: 20_000 })
        await expect(page.getByTestId('goal-regen-text')).toHaveText(/ z 20 dni$/)
        await expect(page.getByTestId('goal-trading-text')).toHaveText(/ z 15 sesji$/)
        await shot(page, 'E10.2-03-drugi-komputer')
      })
    } finally {
      await app.close()
    }
  }
})
