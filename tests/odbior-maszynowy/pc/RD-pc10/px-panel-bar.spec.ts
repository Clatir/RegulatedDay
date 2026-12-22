import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { NOW, blk, plainDay, shot, tmp, TODAY } from './helpers'

const shown = (app: ElectronApplication, title: string) => app.evaluate(({ BrowserWindow }, t) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === t && w.isVisible() && !w.isMinimized()), title)
const BAR = 'Regulated Day – pasek'
const PANEL = 'Regulated Day – panel'
const MAIN = 'Regulated Day Test'
const mainLog = (userData: string) => {
  try {
    return readFileSync(join(userData, 'logs', 'main.log'), 'utf8')
  } catch {
    return ''
  }
}
const overlap = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

async function seeded(prefix: string) {
  const dir = tmp(prefix)
  seedAwake(dir, [], { at: NOW })
  plainDay(dir, TODAY, [blk('praca', 11, 30, 90, { name: 'Raport kwartalny' })], { wakeMin: 4 * 60 })
  return dir
}

/** Releases on the desktop bar, as the double click of T1500 counts them (pointerup only). */
const releases = (bar: Page, selector: string, n: number) =>
  bar.evaluate(
    ([sel, count]) => {
      const el = document.querySelector(sel as string)!
      const r = el.getBoundingClientRect()
      for (let i = 0; i < (count as number); i++)
        el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, screenX: Math.round(r.x + 4), screenY: Math.round(r.y + 4), clientX: r.x + 4, clientY: r.y + 4 }))
    },
    [selector, n]
  )

test('PX1, PX3, PX4, PX6, PX7: „×” panelu i paska, wolne pole, dwuklik', async () => {
  test.setTimeout(300_000)
  const dir = await seeded('px')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      const win = await app.browserWindow(page)
      const hideMain = async () => {
        await win.evaluate((w) => w.hide())
        await expect.poll(() => shown(app, MAIN)).toBe(false)
      }
      await expect.poll(() => shown(app, BAR), { timeout: 30_000 }).toBe(true)
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-desktop')).not.toHaveAttribute('data-day', 'none', { timeout: 30_000 })

      // PX4 – the bar: „×” in its own strip, beside 💧, the bar 504 px wide.
      const width = await app.evaluate(({ BrowserWindow }, t) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === t)!.getBounds().width, BAR)
      const xBox = (await bar.getByTestId('bar-close').boundingBox())!
      const boxes = await bar.locator('[data-testid="bar-buttons"] button, [data-testid="bar-water"], [data-testid="bar-quick"], [data-testid="bar-countdown"]').evaluateAll((els) =>
        els.map((e) => ({ id: (e as HTMLElement).dataset.testid ?? e.textContent, ...JSON.parse(JSON.stringify(e.getBoundingClientRect())) }))
      )
      console.log('PX4 szerokość paska', width, '× w', xBox, 'zasłania:', boxes.filter((b) => overlap(xBox, b)).map((b) => b.id))
      expect(width).toBe(504)
      expect(boxes.filter((b) => overlap(xBox, b))).toEqual([])
      await bar.setViewportSize({ width: 504, height: (await bar.evaluate(() => window.innerHeight)) || 80 }).catch(() => undefined)
      await shot(bar, 'PX4-1-pasek-z-x')

      // PX7 – the desktop bar's double click: free spot opens the main window, one release does nothing, 💧 twice – no window.
      await hideMain()
      await releases(bar, '[data-testid="bar-desktop"] > div', 1)
      await page.waitForTimeout(1500)
      expect(await shown(app, MAIN)).toBe(false)
      const drop = bar.locator('[data-testid="bar-water"], [data-testid="bar-drop"]').first()
      if ((await drop.count()) > 0) {
        await drop.dblclick()
        await page.waitForTimeout(1500)
        console.log('PX7 dwuklik 💧 – okno główne:', await shown(app, MAIN))
        expect(await shown(app, MAIN)).toBe(false)
      }
      await page.waitForTimeout(700)
      await releases(bar, '[data-testid="bar-block"]', 2)
      await expect.poll(() => shown(app, MAIN), { timeout: 15_000 }).toBe(true)
      console.log('PX7 dwuklik nazwy bloku – okno główne wychodzi')

      // PX1 – the panel's „×”: the panel goes, the bar stays, no main window.
      await hideMain()
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await expect.poll(() => shown(app, PANEL)).toBe(true)
      await expect(panel.getByTestId('panel-close')).toBeVisible()
      const px = (await panel.getByTestId('panel-close').boundingBox())!
      const pboxes = await panel.locator('button').evaluateAll((els) => els.filter((e) => (e as HTMLElement).dataset.testid !== 'panel-close').map((e) => ({ id: (e as HTMLElement).dataset.testid ?? e.textContent, ...JSON.parse(JSON.stringify(e.getBoundingClientRect())) })))
      console.log('PX1 × panelu zasłania:', pboxes.filter((b) => overlap(px, b)).map((b) => b.id))
      expect(pboxes.filter((b) => overlap(px, b))).toEqual([])
      await shot(panel, 'PX1-1-panel-z-x')
      await panel.getByTestId('panel-close').click()
      await expect.poll(() => shown(app, PANEL)).toBe(false)
      await page.waitForTimeout(1000)
      expect(await shown(app, MAIN)).toBe(false)
      expect(await shown(app, BAR)).toBe(true)
      expect(mainLog(userData)).toContain('panel zamknięty: ×')
      await page.evaluate(() => window.rd.barAction('openPanel'))
      await expect.poll(() => shown(app, PANEL)).toBe(true)
      console.log('PX1 × – panel zniknął, pasek i aplikacja zostały, ponowne otwarcie panelu działa')

      // PX3 – a button does its own thing (no window); a click on the block's name opens the main window.
      const pdrop = panel.locator('[data-testid="bar-water"], [data-testid="bar-drop"]').first()
      if ((await pdrop.count()) > 0) {
        await pdrop.click()
        await page.waitForTimeout(1200)
        expect(await shown(app, MAIN)).toBe(false)
        console.log('PX3 💧 w panelu – bez okna głównego')
      }
      // A press on a button, slid off and released beside it – nothing.
      const q = (await panel.getByTestId('bar-quick').boundingBox())!
      await panel.mouse.move(q.x + q.width / 2, q.y + q.height / 2)
      await panel.mouse.down()
      await panel.mouse.move(q.x + q.width / 2, q.y + q.height + 30, { steps: 4 })
      await panel.mouse.up()
      await page.waitForTimeout(1200)
      expect(await shown(app, MAIN)).toBe(false)
      // „+” unfolded: a click beside the field opens nothing.
      await panel.getByTestId('bar-quick').click()
      await expect(panel.getByTestId('quick-title').or(panel.getByTestId('bar-quick-title')).first()).toBeVisible()
      await shot(panel, 'PX3-1-panel-plus-rozwiniety')
      const pr = (await panel.getByTestId('panel').boundingBox())!
      await panel.mouse.click(pr.x + pr.width - 60, pr.y + pr.height - 6)
      await page.waitForTimeout(1200)
      console.log('PX3 klik obok rozwiniętego „+” – okno główne:', await shown(app, MAIN))
      expect(await shown(app, MAIN)).toBe(false)
      // PX6 – a double click on the block's name with „+” unfolded: the window, the panel goes.
      await panel.getByTestId('bar-block').dblclick()
      await expect.poll(() => shown(app, MAIN), { timeout: 15_000 }).toBe(true)
      await expect.poll(() => shown(app, PANEL)).toBe(false)
      console.log('PX6 dwuklik nazwy bloku przy rozwiniętym „+” – okno główne, panel znika')
      // PX3 – one click on the block's name (nothing unfolded): the window, the panel goes.
      await hideMain()
      await page.evaluate(() => window.rd.barAction('openPanel'))
      await expect.poll(() => shown(app, PANEL)).toBe(true)
      await expect(panel.getByTestId('bar-quick-field')).toHaveCount(0)
      await panel.getByTestId('bar-block').click()
      await expect.poll(() => shown(app, MAIN), { timeout: 15_000 }).toBe(true)
      await expect.poll(() => shown(app, PANEL)).toBe(false)
      console.log('PX3 klik w nazwę bloku – okno główne, panel znika')

      // PX4 – the bar's „×”: hidden, the app goes on; „Pasek pulpitu” (the tray's item = barToggle from the panel) brings it back in the same place.
      const before = await app.evaluate(({ BrowserWindow }, t) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === t)!.getBounds(), BAR)
      await bar.getByTestId('bar-close').click()
      await expect.poll(() => shown(app, BAR)).toBe(false)
      await page.evaluate(() => window.rd.barAction('openPanel'))
      await expect.poll(() => shown(app, PANEL)).toBe(true)
      await expect(panel.getByTestId('panel-bar-toggle')).toHaveText('▣ Pasek pulpitu: pokaż')
      await panel.getByTestId('panel-bar-toggle').click()
      await expect.poll(() => shown(app, BAR), { timeout: 30_000 }).toBe(true)
      const after = await app.evaluate(({ BrowserWindow }, t) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === t)!.getBounds(), BAR)
      console.log('PX4 miejsce paska przed / po:', before, after)
      expect(after).toEqual(before)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close().catch(() => undefined)
  }
})

for (const which of ['panel', 'bar'] as const) {
  test(`PX${which === 'panel' ? 2 : 5}: „×” ${which === 'panel' ? 'panelu' : 'paska'} z Shift kończy aplikację, ponowny start bez awarii`, async () => {
    test.setTimeout(300_000)
    const dir = await seeded(`px-${which}`)
    const first = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
    const userData = first.userData
    await withMainLog(userData, async () => {
      await expect.poll(() => shown(first.app, BAR), { timeout: 30_000 }).toBe(true)
      const closed = first.app.waitForEvent('close', { timeout: 60_000 })
      if (which === 'panel') {
        await first.page.evaluate(() => window.rd.barAction('openPanel'))
        const panel = await viewPage(first.app, 'panel')
        await expect.poll(() => shown(first.app, PANEL)).toBe(true)
        await panel.getByTestId('panel-close').click({ modifiers: ['Shift'] })
      } else {
        const bar = await viewPage(first.app, 'bar')
        await bar.getByTestId('bar-close').click({ modifiers: ['Shift'] })
      }
      await closed
    })
    const log1 = mainLog(userData)
    const want = which === 'panel' ? ['panel zamknięty: × z Shift – wyjście', 'zamykanie: wyjście z aplikacji'] : ['× paska z Shift – wyjście', 'zamykanie: wyjście z aplikacji']
    console.log(`PX ${which} log:`, want.map((w) => `${w}: ${log1.includes(w)}`).join(' · '))
    for (const w of want) expect(log1).toContain(w)
    const again = await launch({ env: { RD_DATA_DIR: dir }, now: NOW + 120_000, userData })
    try {
      await withMainLog(userData, async () => {
        await expect.poll(() => shown(again.app, BAR), { timeout: 30_000 }).toBe(true)
        await expect.poll(() => mainLog(userData).match(/poprzednie uruchomienie: [^\n]*/g)?.at(-1) ?? '', { timeout: 20_000 }).toMatch(/clean/)
        console.log(`PX ${which} ponowny start:`, mainLog(userData).match(/poprzednie uruchomienie: [^\n]*/g)?.at(-1))
        await expect(again.page.getByText('Raport kwartalny').first()).toBeVisible({ timeout: 30_000 })
        await shot(again.page, `PX${which === 'panel' ? 2 : 5}-1-ponowny-start`)
      })
      expect(again.errors).toEqual([])
    } finally {
      await again.app.close()
    }
  })
}
