import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { seed, shot, tmp } from './helpers'

test('E7a.2 „Zatwierdź plan”, „Wymień” parkuje ustępujący blok, blok mieszczący się dodaje się bez okna wymiany', async () => {
  const at = runDayAt()
  const dataDir = tmp('rd-pc03-e7a2-')
  const today = seed(dataDir, at)
  const dayPath = join(dataDir, 'days', today.slice(0, 4), `${today}.json`)
  const readDay = () => JSON.parse(readFileSync(dayPath, 'utf8')) as { blocks: Array<{ id: string; startMin?: number; moves?: number; categoryId?: string }> }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
      if (await page.getByTestId('side-b-done').isVisible().catch(() => false)) await page.getByTestId('side-b-done').click()
      await page.getByTestId('goals-skip').click()
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      await page.getByTestId('morning-approve').click()
      await expect(page.getByTestId('boundary')).toContainText('Plan zatwierdzony')
      await expect(page.locator('body')).not.toContainText('Nie zapisano')
      await shot(page, 'E7a.2-1-zatwierdzony')
      // A work block („Inne obowiązki”, 60 min) at night beyond the boundary: the exchange window with the block that may give way.
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.getByTestId('block-start').fill('3:30')
      await page.getByTestId('block-start').press('Enter')
      await expect(page.getByTestId('exchange')).toBeVisible()
      await expect(page.getByTestId('exchange-candidates')).toBeVisible()
      await page.getByTestId('exchange-candidates').locator('input[type=checkbox]').first().check()
      await shot(page, 'E7a.2-2-okno-wymiany')
      await page.getByTestId('exchange-swap').click()
      if (await page.getByTestId('exchange').isVisible()) await page.getByTestId('exchange-swap').click()
      await expect(page.getByTestId('exchange')).toBeHidden()
      await expect(page.locator('body')).not.toContainText('Nie zapisano')
      await expect.poll(() => readDay().blocks.length, { timeout: 15_000 }).toBe(2)
      await expect.poll(() => readDay().blocks.find((b) => b.id === 'late')?.moves ?? 0).toBe(1)
      // The parking in the log (block.park, rule exchange) and the exchange event.
      const logText = () => {
        const dir = join(dataDir, 'log', today.slice(0, 4), today)
        try {
          return readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8')).join('')
        } catch {
          return ''
        }
      }
      await expect.poll(() => /"k":"block\.park"[^\n]*"block":"late"|"block":"late"[^\n]*"k":"block\.park"/.test(logText()), { timeout: 15_000 }).toBe(true)
      expect(logText()).toContain('"k":"block.exchange"')
      // The side panel (with „Zaparkowane”) shows when no block is selected: the new block's panel closed.
      if (await page.getByTestId('block-editor-close').isVisible().catch(() => false)) await page.getByTestId('block-editor-close').click()
      await expect(page.getByTestId('parked-list')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('parked-list')).toContainText('Inne obowiązki')
      await shot(page, 'E7a.2-3-po-wymianie')
      // A block that fits before the boundary: added without the exchange window.
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.getByTestId('block-start').fill('16:00')
      await page.getByTestId('block-start').press('Enter')
      await page.waitForTimeout(1500)
      await expect(page.getByTestId('exchange')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect.poll(() => readDay().blocks.some((b) => b.startMin === 16 * 60), { timeout: 15_000 }).toBe(true)
      await expect(page.locator('body')).not.toContainText('Nie zapisano')
      await shot(page, 'E7a.2-4-blok-miesci-sie')
    })
    expect(errors.filter((e) => !e.includes('czerwony dymek'))).toEqual([])
  } finally {
    await app.close()
  }
})
