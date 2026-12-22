// RD-pc27 UX19.4: quick picks of the window of days („pn–pt tego miesiąca”, „każdy: wt”) take the month shown; the goals panel over
// „Tydzień” stays folded after a change of week.
import { expect, test } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot, tmp } from './helpers'

test('UX19.4 szybkie wybory dni miesiąca pokazanego i zwijane cele nad „Tygodniem”', async () => {
  const dataDir = tmp('ux19')
  seedAwake(dataDir, [])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-pick').click()
      const dialog = page.getByTestId('template-apply-days')
      await expect(dialog).toBeVisible()
      // Go to the next month in the window (not the current one) – the picks must take the month shown.
      await dialog.getByRole('button', { name: 'Następny miesiąc' }).click()
      await dialog.getByRole('button', { name: 'Następny miesiąc' }).click()
      const monthDays = async () => {
        const ids = await dialog.getByTestId('template-apply-days-month').locator('button[aria-pressed="true"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice(4)))
        return ids
      }
      // The month shown: the most common yyyy-mm among the grid's cells in the middle row.
      const shownMonth = await dialog.getByTestId('template-apply-days-month').locator('button[data-testid^="day-"]').nth(15).getAttribute('data-testid')
      const month = shownMonth!.slice(4, 11)
      await dialog.getByTestId('template-apply-days-quick-workdays').click()
      const wd = await monthDays()
      expect(wd.length).toBeGreaterThanOrEqual(20)
      expect(wd.every((d) => d.startsWith(month)), `pn–pt: ${wd.join(',')}`).toBe(true)
      expect(wd.every((d) => [1, 2, 3, 4, 5].includes(new Date(`${d}T12:00:00Z`).getUTCDay()))).toBe(true)
      await shot(page, 'UX19.4-01-pn-pt')
      await dialog.getByTestId('template-apply-days-quick-weekday-2').click()
      const tue = await monthDays()
      expect(tue.length).toBeGreaterThanOrEqual(4)
      expect(tue.every((d) => d.startsWith(month) && new Date(`${d}T12:00:00Z`).getUTCDay() === 2), `wt: ${tue.join(',')}`).toBe(true)
      await shot(page, 'UX19.4-02-kazdy-wt')
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)

      // „Tydzień”: fold the goals panel, change the week – the fold stays.
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('goals-edit')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('goals-fold').click()
      await expect(page.getByTestId('goals-edit')).toHaveCount(0)
      await expect(page.getByTestId('goals-fold')).toHaveAttribute('aria-expanded', 'false')
      const w0 = await page.getByTestId('week-title').getAttribute('data-week')
      await page.getByTestId('week-next').click()
      await expect(page.getByTestId('week-title')).not.toHaveAttribute('data-week', w0!)
      await expect(page.getByTestId('goals-fold')).toHaveAttribute('aria-expanded', 'false')
      await expect(page.getByTestId('goals-edit')).toHaveCount(0)
      await page.getByTestId('week-next').click()
      await expect(page.getByTestId('goals-fold')).toHaveAttribute('aria-expanded', 'false')
      // Away and back to „Tydzień”.
      await page.getByTestId('nav-calendar').click()
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('goals-fold')).toHaveAttribute('aria-expanded', 'false')
      await shot(page, 'UX19.4-03-cele-zwiniete-inny-tydzien')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
