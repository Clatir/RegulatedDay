import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { shot } from './helpers'

test('E8c.1 start z Windows (--hidden) po zmaksymalizowanym oknie: okno się nie pokazuje, jest pasek; „Otwórz okno główne” z panelu ikony – zmaksymalizowane', async () => {
  const userData = join(mkdtempSync(join(tmpdir(), 'rd-pc03-e8c1-')), 'userData')
  mkdirSync(userData, { recursive: true })
  writeFileSync(join(userData, 'config.json'), JSON.stringify({ format: 1, window: { x: 100, y: 100, width: 1200, height: 800, maximized: true } }))
  const { app } = await launch({ userData, args: ['--hidden'], hidden: true, data: true })
  const mainShown = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isVisible() && w.getTitle() === 'Regulated Day Test'))
  try {
    await withMainLog(userData, async () => {
      await expect.poll(() => { try { return readFileSync(join(userData, 'logs', 'main.log'), 'utf8') } catch { return '' } }, { timeout: 30_000 }).toContain('start w zasobniku')
      await new Promise((r) => setTimeout(r, 3000))
      expect(await mainShown()).toBe(false)
      // The desktop bar is there.
      await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isVisible() && w.getTitle() === 'Regulated Day – pasek')), { timeout: 30_000 }).toBe(true)
      const bar = await viewPage(app, 'bar')
      await bar.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await shot(panel, 'E8c.1-1-panel-ikony')
      await panel.getByTestId('panel-open-main').click()
      await expect.poll(mainShown, { timeout: 15_000 }).toBe(true)
      const state = await app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Regulated Day Test')!
        return { maximized: w.isMaximized(), bounds: w.getBounds() }
      })
      test.info().annotations.push({ type: 'main-window', description: JSON.stringify(state) })
      expect(state.maximized).toBe(true)
    })
  } finally {
    await app.close()
  }
})
