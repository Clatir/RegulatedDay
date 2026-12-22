// RD-pc26: UX11.1 – the bar hidden by „×” during „Odcinam się”: the panel says „Pokaż po „Wracam””, the bar comes back after „Wracam”.
import { expect, test } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot, tmp } from './helpers'

test('UX11.1 „Odcinam się”: panel – „Pokaż po „Wracam””; pasek wraca po „Wracam”', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux111b')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      const barShown = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day – pasek' && w.isVisible()))
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      const bar = await viewPage(app, 'bar')
      await bar.getByTestId('bar-close').click()
      await expect.poll(barShown).toBe(false)
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await page.evaluate(() => window.rd.widgetAction('cutOff'))
      await expect(panel.getByTestId('bar-state')).toContainText('Odcinam się od', { timeout: 15_000 })
      await expect(panel.getByTestId('bar-closed')).toHaveText('Pasek pulpitu schowanyPokaż po „Wracam”')
      await panel.setViewportSize({ width: 420, height: 640 }).catch(() => undefined)
      await shot(panel, 'UX11.1-03-odcinam-sie')
      // „Pokaż po „Wracam””: the „×” goes at once, the bar stays away until „Wracam”.
      await panel.getByTestId('bar-closed-show').click()
      await page.waitForTimeout(1500)
      console.log('UX11.1 bar shown during cut-off after click:', await barShown())
      expect(await barShown()).toBe(false)
      await panel.getByTestId('bar-back').click()
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      await expect(panel.getByTestId('bar-closed')).toHaveCount(0)
      await shot(panel, 'UX11.1-04-po-wracam')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
