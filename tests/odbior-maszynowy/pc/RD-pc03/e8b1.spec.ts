import { existsSync, readdirSync, readFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { dataOpen, launch, viewPage, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { seed, shot, tmp } from './helpers'

test('E8b.1 folder danych zmienia nazwę w trakcie pracy: pasek z przyciskami, klik i blok bez „Nie zapisano”, „N zmian zapisze się po powrocie”, nic nie powstaje pod starą nazwą, po powrocie zmiany są w folderze', async () => {
  const at = runDayAt()
  const root = tmp('rd-pc03-e8b1-')
  const dataDir = join(root, 'RD')
  const moved = join(root, 'RD-inna-nazwa')
  const today = seed(dataDir, at, { sessions: false })
  const rdBefore = readFileSync(join(dataDir, 'rd.json'), 'utf8')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await dataOpen(page)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-late')).toBeVisible({ timeout: 30_000 })
      // Let the app read today fully once (the day known before the folder goes).
      await page.waitForTimeout(20_000)
      renameSync(dataDir, moved)
      const bar = await viewPage(app, 'bar')
      // The bar keeps its buttons; a click of the bar („Start”) goes through.
      await page.waitForTimeout(5000)
      const w0 = await page.evaluate(() => window.rd.widget())
      expect(w0.buttons.start).not.toBeNull()
      await expect(bar.locator('body')).not.toContainText('Dnia nie da się teraz policzyć')
      const r = await page.evaluate(() => window.rd.widgetAction('start'))
      test.info().annotations.push({ type: 'start-result', description: JSON.stringify(r ?? null) })
      await expect.poll(async () => (await page.evaluate(() => window.rd.widget())).block?.name ?? null, { timeout: 15_000 }).not.toBeNull()
      await expect(bar.locator('body')).not.toContainText('Dnia nie da się teraz policzyć')
      await expect(bar.locator('body')).not.toContainText('Nie zapisano')
      // A block added in the window („+ Blok”).
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.getByTestId('block-start').fill('18:00')
      await page.getByTestId('block-start').press('Enter')
      if (await page.getByTestId('exchange').isVisible().catch(() => false)) {
        await page.getByTestId('exchange-add').click()
        if (await page.getByTestId('exchange').isVisible().catch(() => false)) await page.getByTestId('exchange-add').click()
      }
      if (await page.getByTestId('block-editor-close').isVisible().catch(() => false)) await page.getByTestId('block-editor-close').click()
      await expect(page.locator('body')).not.toContainText('Nie zapisano')
      await expect(page.getByTestId('banner-away')).toContainText(/po powrocie folderu danych/, { timeout: 30_000 })
      await shot(page, 'E8b.1-1-okno-folder-zniknal')
      await shot(bar, 'E8b.1-2-pasek-folder-zniknal')
      // Nothing made under the old name.
      await page.waitForTimeout(20_000)
      expect(existsSync(dataDir)).toBe(false)
      // The name back: the click and the block are in the folder, the day keeps its settings.
      renameSync(moved, dataDir)
      await expect(page.getByTestId('banner-away')).toHaveCount(0, { timeout: 90_000 })
      const dayFile = join(dataDir, 'days', today.slice(0, 4), `${today}.json`)
      await expect.poll(() => (JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ startMin?: number }> }).blocks.some((b) => b.startMin === 18 * 60), { timeout: 60_000 }).toBe(true)
      const day = JSON.parse(readFileSync(dayFile, 'utf8')) as { dayType?: string; sessions?: Record<string, string> }
      expect(day.dayType).toBe('zwykly')
      expect(Object.values(day.sessions ?? {}).every((v) => v === 'no')).toBe(true)
      const logDir = join(dataDir, 'log', today.slice(0, 4), today)
      await expect.poll(() => readdirSync(logDir).map((f) => readFileSync(join(logDir, f), 'utf8')).join('').includes('"k":"block.start"'), { timeout: 60_000 }).toBe(true)
      expect(JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8')).settings).toEqual(JSON.parse(rdBefore).settings)
      await shot(page, 'E8b.1-3-po-powrocie')
    })
    test.info().annotations.push({ type: 'errors', description: JSON.stringify(errors) })
  } finally {
    await app.close()
  }
})
