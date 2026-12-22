// RD-pc25: UX10.1 („↗” of the desktop bar), UX10.2 (the panel's header and footer), UX10.3 („Pasek pulpitu: schowaj / pokaż”), UX10.4 („+ Do Skrzynki”
// of the desktop bar – the window „Do Skrzynki”), UX10.5 (a double click works once, the panel opens folded).
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { dataOpen, launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { SHOTS, shot, tmp, wait } from './helpers'

const shown = (app: ElectronApplication, title: string) => app.evaluate(({ BrowserWindow }, t) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === t && w.isVisible()), title)
const winInfo = (app: ElectronApplication, title: string) =>
  app.evaluate(({ BrowserWindow }, t) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === t)
    return w ? { visible: w.isVisible(), onTop: w.isAlwaysOnTop(), focusable: w.isFocusable() } : null
  }, title)
const QUICK_TITLE = 'Regulated Day – Do Skrzynki'

async function quickPage(app: ElectronApplication): Promise<Page> {
  for (let i = 0; i < 200; i++) {
    for (const p of app.windows()) if ((await p.evaluate(() => document.documentElement.dataset.view).catch(() => null)) === 'quick') return p
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('Okno „Do Skrzynki” nie pojawiło się.')
}

test('UX10.1 UX10.2 UX10.3 „↗” paska pulpitu – okno główne jednym kliknięciem; panel: nagłówek i stopka, klik obok przycisku nic nie robi; „Pasek pulpitu: schowaj / pokaż”', async () => {
  const { app, page, userData, errors } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      const win = await app.browserWindow(page)
      const mainShown = () => win.evaluate((w) => w.isVisible() && !w.isMinimized())
      await expect.poll(() => shown(app, 'Regulated Day – pasek'), { timeout: 30_000 }).toBe(true)
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-desktop')).not.toHaveAttribute('data-day', 'none', { timeout: 30_000 })
      await dataOpen(page)
      // UX10.1: „↗” in the right strip over „×”, overlapping no button.
      const open = (await bar.getByTestId('bar-open-main').boundingBox())!
      const close = (await bar.getByTestId('bar-close').boundingBox())!
      console.log('UX10.1 boxes', JSON.stringify({ open, close }))
      expect(open.y + open.height).toBeLessThanOrEqual(close.y + 1)
      expect(Math.abs(open.x + open.width / 2 - (close.x + close.width / 2))).toBeLessThan(6)
      const overlaps = await bar.evaluate(() => {
        const o = document.querySelector('[data-testid="bar-open-main"]')!.getBoundingClientRect()
        return [...document.querySelectorAll('button')]
          .filter((b) => b.getAttribute('data-testid') !== 'bar-open-main' && !b.contains(document.querySelector('[data-testid="bar-open-main"]')))
          .map((b) => ({ id: b.getAttribute('data-testid') ?? b.textContent, r: b.getBoundingClientRect() }))
          .filter(({ r }) => r.width > 0 && r.left < o.right - 1 && r.right > o.left + 1 && r.top < o.bottom - 1 && r.bottom > o.top + 1)
          .map((x) => x.id)
      })
      expect(overlaps).toEqual([])
      const barInfo = await winInfo(app, 'Regulated Day – pasek')
      expect(barInfo!.onTop).toBe(false)
      await bar.screenshot({ path: join(SHOTS, 'UX10.1-01-pasek-pulpitu.png') })
      await win.evaluate((w) => w.hide())
      await expect.poll(mainShown).toBe(false)
      await bar.getByTestId('bar-open-main').click()
      await expect.poll(mainShown, { timeout: 10_000 }).toBe(true)
      expect((await winInfo(app, 'Regulated Day – pasek'))!.onTop).toBe(false)

      // UX10.2: the panel – header „Regulated Day ×”, footer with three buttons.
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await expect.poll(() => shown(app, 'Regulated Day – panel')).toBe(true)
      await expect(panel.getByTestId('panel-head')).toContainText('Regulated Day')
      await expect(panel.getByTestId('panel-close')).toBeVisible()
      const foot = await panel.getByTestId('panel-foot').innerText()
      console.log('UX10.2 foot', JSON.stringify(foot), 'head', JSON.stringify(await panel.getByTestId('panel-head').innerText()))
      expect(foot.replace(/\s+/g, ' ').trim()).toBe('↗ Otwórz okno główne · ▣ Pasek pulpitu: schowaj · ⏻ Zakończ aplikację')
      await panel.screenshot({ path: join(SHOTS, 'UX10.2-01-panel.png') })
      // A click beside a footer button (the „·”, the gaps) and on the header's title: the main window stays hidden.
      await win.evaluate((w) => w.hide())
      await expect.poll(mainShown).toBe(false)
      const spots = await panel.evaluate(() => {
        const out: Array<{ x: number; y: number; what: string }> = []
        const foot = document.querySelector('[data-testid="panel-foot"]')!
        for (const el of foot.querySelectorAll('*')) {
          if (el.children.length === 0 && el.textContent?.trim() === '·') {
            const r = el.getBoundingClientRect()
            out.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, what: '·' })
          }
        }
        const btns = [...foot.querySelectorAll('button')].map((b) => b.getBoundingClientRect())
        if (btns.length > 1) out.push({ x: (btns[0]!.right + btns[1]!.left) / 2, y: btns[0]!.top + btns[0]!.height / 2, what: 'gap' })
        const fr = foot.getBoundingClientRect()
        out.push({ x: fr.right - 3, y: fr.top + fr.height / 2, what: 'foot-end' })
        const head = document.querySelector('[data-testid="panel-head"]')!
        const hr = head.getBoundingClientRect()
        out.push({ x: hr.left + 30, y: hr.top + hr.height / 2, what: 'head-title' })
        return out
      })
      console.log('UX10.2 spots', JSON.stringify(spots))
      for (const s of spots) {
        const hit = await panel.evaluate(({ x, y }) => {
          const e = document.elementFromPoint(x, y)
          return e ? `${e.tagName}:${e.getAttribute('data-testid') ?? ''}:${(e.textContent ?? '').slice(0, 20)}` : null
        }, s)
        if (hit?.startsWith('BUTTON')) continue
        await panel.mouse.click(s.x, s.y)
        await wait(600)
        expect(await mainShown(), `klik w ${s.what} (${hit}) nie otwiera okna głównego`).toBe(false)
      }
      // UX10.3: „schowaj” hides the bar, the label changes at once; „pokaż” brings it back.
      if (!(await shown(app, 'Regulated Day – panel'))) await page.evaluate(() => window.rd.barAction('openPanel'))
      await panel.getByTestId('panel-bar-toggle').click()
      await expect.poll(() => shown(app, 'Regulated Day – pasek')).toBe(false)
      await expect(panel.getByTestId('panel-bar-toggle')).toHaveText('▣ Pasek pulpitu: pokaż')
      await panel.screenshot({ path: join(SHOTS, 'UX10.3-01-panel-pokaz.png') })
      await panel.getByTestId('panel-bar-toggle').click()
      await expect.poll(() => shown(app, 'Regulated Day – pasek'), { timeout: 30_000 }).toBe(true)
      await expect(panel.getByTestId('panel-bar-toggle')).toHaveText('▣ Pasek pulpitu: schowaj')
      // A double click on „schowaj” – hidden once (not hidden and shown again).
      await panel.getByTestId('panel-bar-toggle').dblclick()
      await wait(1500)
      expect(await shown(app, 'Regulated Day – pasek')).toBe(false)
      await expect(panel.getByTestId('panel-bar-toggle')).toHaveText('▣ Pasek pulpitu: pokaż')
      await panel.getByTestId('panel-bar-toggle').click()
      await expect.poll(() => shown(app, 'Regulated Day – pasek'), { timeout: 30_000 }).toBe(true)
      // Switched off in the settings: „pokaż” switches it on on this computer.
      await page.evaluate(() => window.rd.setPrefs({ desktopBar: false }))
      await expect(panel.getByTestId('panel-bar-toggle')).toHaveText('▣ Pasek pulpitu: pokaż')
      await panel.getByTestId('panel-bar-toggle').click()
      await expect.poll(() => page.evaluate(async () => (await window.rd.prefs()).desktopBar)).toBe(true)
      await expect.poll(() => shown(app, 'Regulated Day – pasek'), { timeout: 30_000 }).toBe(true)
      await expect(panel.getByTestId('panel-bar-toggle')).toHaveText('▣ Pasek pulpitu: schowaj')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close().catch(() => undefined)
  }
})

test('UX10.4 „+ Do Skrzynki” na pasku pulpitu – okienko „Do Skrzynki” z kursorem, Enter zapisuje, drugi raz Esc chowa; w panelu pole w pasku', async () => {
  const { app, page, userData, errors } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      await dataOpen(page)
      const desktop = await viewPage(app, 'bar')
      await expect(desktop.getByTestId('bar-quick')).toHaveText('+ Do Skrzynki', { timeout: 30_000 })
      await desktop.getByTestId('bar-quick').click()
      await expect.poll(() => winInfo(app, QUICK_TITLE)).toMatchObject({ visible: true, onTop: true })
      expect(await shown(app, 'Regulated Day – panel')).toBe(false)
      const q = await quickPage(app)
      await expect(q.getByTestId('quick-title')).toBeFocused()
      await q.getByTestId('quick-title').fill('Kupić bilety')
      mkdirSync(SHOTS, { recursive: true })
      await q.screenshot({ path: join(SHOTS, 'UX10.4-01-okienko-do-skrzynki.png') })
      await q.getByTestId('quick-title').press('Enter')
      await expect.poll(() => winInfo(app, QUICK_TITLE)).toMatchObject({ visible: false, onTop: false })
      const dir = await app.evaluate(() => process.env.RD_DATA_DIR ?? '')
      await expect
        .poll(() => {
          try {
            return readdirSync(join(dir, 'requests'))
              .map((n) => JSON.parse(readFileSync(join(dir, 'requests', n), 'utf8')) as { title?: string; list?: string })
              .filter((r) => r.title === 'Kupić bilety' && r.list === 'inbox').length
          } catch {
            return 0
          }
        })
        .toBe(1)
      // Second time: Esc hides it, nothing on top.
      await desktop.getByTestId('bar-quick').click()
      await expect.poll(() => winInfo(app, QUICK_TITLE)).toMatchObject({ visible: true })
      await expect(q.getByTestId('quick-title')).toBeFocused()
      await q.keyboard.press('Escape')
      await expect.poll(() => winInfo(app, QUICK_TITLE)).toMatchObject({ visible: false, onTop: false })
      // In the panel „+ Do Skrzynki” unfolds the field in the bar.
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await expect.poll(() => shown(app, 'Regulated Day – panel')).toBe(true)
      await panel.getByTestId('bar-quick').click()
      await expect(panel.getByTestId('bar-quick-field')).toBeVisible()
      expect((await winInfo(app, QUICK_TITLE))!.visible).toBe(false)
      await panel.screenshot({ path: join(SHOTS, 'UX10.4-02-panel-pole.png') })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX10.5 dwuklik w „Dalej” w panelu i na pasku pulpitu – jedno „Dalej”; ponownie otwarty panel zwinięty', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux105')
  const b = (id: string, name: string, h: number) => ({ id, name, categoryId: 'inne', startMin: h, durationMin: 60, fixed: false, origin: 'user', note: '' })
  seedAwake(dir, [b('a', 'Alfa', 14 * 60 + 50), b('b', 'Beta', 15 * 60 + 50), b('c', 'Gamma', 16 * 60 + 50), b('d', 'Delta', 17 * 60 + 50)], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-a'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('bar-block')).toContainText('Alfa', { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await expect.poll(() => shown(app, 'Regulated Day – panel')).toBe(true)
      await expect(panel.getByTestId('bar-block')).toContainText('Alfa', { timeout: 15_000 })
      const next = panel.locator(':is([data-testid="bar-next"], [data-testid="bar-q-next"])').first()
      await next.dblclick()
      await expect(panel.getByTestId('bar-block')).toContainText('Beta', { timeout: 15_000 })
      await wait(1500)
      await expect(panel.getByTestId('bar-block')).toContainText('Beta')
      await panel.screenshot({ path: join(SHOTS, 'UX10.5-01-panel-po-dwukliku.png') })
      // The desktop bar: the same.
      const desktop = await viewPage(app, 'bar')
      await expect(desktop.getByTestId('bar-block')).toContainText('Beta', { timeout: 15_000 })
      await desktop.locator(':is([data-testid="bar-next"], [data-testid="bar-q-next"])').first().dblclick()
      await expect(desktop.getByTestId('bar-block')).toContainText('Gamma', { timeout: 15_000 })
      await wait(1500)
      await expect(desktop.getByTestId('bar-block')).toContainText('Gamma')
      await desktop.screenshot({ path: join(SHOTS, 'UX10.5-02-pasek-po-dwukliku.png') })
      // „⋯” unfolded in the panel, the panel hidden and opened again: nothing unfolded.
      if (!(await shown(app, 'Regulated Day – panel'))) await page.evaluate(() => window.rd.barAction('openPanel'))
      await panel.getByTestId('bar-group-more').click()
      await expect(panel.getByTestId('bar-unfold-more')).toBeVisible()
      const req = panel.getByTestId('bar-group-request')
      if (await req.isVisible().catch(() => false)) {
        await req.click()
        await expect(panel.getByTestId('bar-request-group')).toBeVisible()
      }
      await panel.keyboard.press('Escape')
      await expect.poll(() => shown(app, 'Regulated Day – panel')).toBe(false)
      await page.evaluate(() => window.rd.barAction('openPanel'))
      await expect.poll(() => shown(app, 'Regulated Day – panel')).toBe(true)
      await expect(panel.getByTestId('bar-unfold-more')).toHaveCount(0)
      await expect(panel.getByTestId('bar-request-group')).toHaveCount(0)
      await panel.screenshot({ path: join(SHOTS, 'UX10.5-03-panel-ponownie.png') })
      void shot
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
