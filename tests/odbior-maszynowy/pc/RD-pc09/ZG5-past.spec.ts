// Machine acceptance RD-pc09: ZG5 – minione i dzisiejszy pominięte w zmianie grupowej kalendarza.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { DAY_NUMBER, launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { rawDay, shot, SHOTS } from './helpers'
import { writeFileSync } from 'node:fs'

test('ZG5 minione i dzisiejszy pominięte: Ctrl+klik wczoraj, Shift+klik pojutrze, „Wolne” – linia „pominięto 2: miniony, dzisiejszy”', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-zg5p-'))
  const at = runDayAt(10 * 60)
  const { today } = seedAwake(dataDir, [], { at })
  const y = addDays(today, -1)
  const t = addDays(today, 2)
  const out: Record<string, unknown> = { today }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-calendar').click()
      await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true', { timeout: 30_000 })
      const cell = (date: string) => page.getByTestId(`day-${date}`)
      const pressed = () => page.locator('[data-testid^="day-"][aria-pressed="true"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice(4)))
      await cell(y).click({ modifiers: ['Control'], position: DAY_NUMBER })
      out.afterCtrl = await pressed()
      await cell(t).click({ modifiers: ['Shift'], position: DAY_NUMBER })
      out.afterShift = await pressed()
      await cell(t).click({ button: 'right', position: DAY_NUMBER })
      out.menu = await page.getByTestId('calendar-menu').getAttribute('aria-label')
      await page.getByTestId('calendar-menu-type').click()
      await page.getByTestId('calendar-menu-type-wolne').click()
      await expect(page.getByTestId('group-line-calendar')).toBeVisible({ timeout: 15_000 })
      out.line = await page.getByTestId('group-line-calendar').textContent().catch(() => null)
      out.toasts = await page.locator('[data-testid="toast"]').allTextContents()
      out.types = [y, today, addDays(today, 1), t].map((d) => (rawDay(dataDir, d) as { dayType?: string }).dayType ?? null)
      await shot(page, 'ZG5-05-minione-pominiete')
    })
    expect(errors).toEqual([])
  } finally {
    writeFileSync(join(SHOTS, 'ZG5-past-wyniki.json'), JSON.stringify(out, null, 2))
    await app.close()
  }
})
