/**
 * D1116 in the app: „Skróty paska” of the settings – empty at the start (no key taken from any program), a typed one registered at once, refused in words; a pressed one
 * clicks the button on the bar and leaves its line with „Cofnij” on the desktop bar, no window comes up; with the desktop bar hidden the icon's tooltip says it.
 * The keys themselves are Windows' (a test presses none): the registration is watched, the press is the callback the app gave it.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { runDayAt } from '../helpers/testClock'
import { launch, viewPage, withMainLog } from './app'
import { seedAwake } from './seedAwake'

const SHOTS = 'test-results/bar-keys'

interface Watched {
  rdKeys: Map<string, () => void>
  rdTip: string
}

/** From now on the app's registrations are kept (and always given), and the icon's tooltip. */
const watch = (app: ElectronApplication) =>
  app.evaluate(({ globalShortcut, Tray }) => {
    const g = globalThis as unknown as Watched
    g.rdKeys = new Map()
    g.rdTip = ''
    globalShortcut.register = ((key: string, cb: () => void) => !g.rdKeys.has(key) && !!g.rdKeys.set(key, cb)) as typeof globalShortcut.register
    globalShortcut.unregister = (key) => void g.rdKeys.delete(key as string)
    const set = Tray.prototype.setToolTip
    Tray.prototype.setToolTip = function (text) {
      g.rdTip = text
      return set.call(this, text)
    }
  })
const registered = (app: ElectronApplication) => app.evaluate(() => [...(globalThis as unknown as Watched).rdKeys.keys()].sort())
const press = (app: ElectronApplication, key: string) => app.evaluate((_e, k) => (globalThis as unknown as Watched).rdKeys.get(k)!(), key)
const tip = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as Watched).rdTip)
/** The main process's monotonic clock (ms). */
const mono = (app: ElectronApplication) => app.evaluate(() => performance.now())
/** The windows as they stand: which are on the screen, on top, with the focus. */
const windows = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => [w.getTitle(), w.isVisible(), w.isAlwaysOnTop(), w.isFocused()].join(' ')).sort())

const line = (bar: Page, text: string) => bar.locator('[data-testid^="bar-line-clickUndo"]').filter({ hasText: text })

async function start(): Promise<Awaited<ReturnType<typeof launch>>> {
  const at = runDayAt(14 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-bar-keys-'))
  const block = (id: string, name: string, startMin: number) => ({ id, categoryId: 'inne', name, startMin, durationMin: 60, fixed: false, origin: 'user' })
  seedAwake(dataDir, [block('pi', 'Pisanie', 14 * 60), block('po', 'Porządki', 15 * 60)], { at })
  return launch({ env: { RD_DATA_DIR: dataDir }, now: at })
}

test('skróty paska: puste na start, wpisane w Ustawieniach działają na pasku pulpitu z „Cofnij”; bez paska mówi dymek ikony; żadne okno nie wychodzi', async () => {
  const { app, page, userData, errors } = await start()
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const desktop = await viewPage(app, 'bar')
      await expect(desktop.getByTestId('bar-start')).toContainText('Pisanie', { timeout: 30_000 })
      await watch(app)
      await page.getByTestId('nav-settings').click()
      const key = (k: string) => page.getByTestId(`pref-bar-key-${k}`)
      for (const k of ['main', 'next', 'extend']) await expect(key(k)).toHaveValue('')

      for (const [text, why] of [['Ctrl+Alt+N', 'polski znak'], ['Win+Alt+N', 'ma już „Do Skrzynki”'], ['Ctrl+K', 'w oknie aplikacji']] as const) {
        await key('main').fill(text)
        await key('main').press('Enter')
        await expect(page.getByTestId('pref-bar-key-main-error')).toContainText(why)
      }
      expect(await registered(app)).toEqual([])
      for (const [k, text] of [['main', 'win+alt+j'], ['next', 'win+alt+k'], ['extend', 'win+alt+l']] as const) {
        await key(k).fill(text)
        await key(k).press('Enter')
      }
      await expect.poll(() => registered(app)).toEqual(['Super+Alt+J', 'Super+Alt+K', 'Super+Alt+L'])
      await expect(key('main')).toHaveValue('Win+Alt+J')

      // „Główna akcja” – the button on the bar: „Start: Pisanie”; its line with „Cofnij” on the desktop bar and nothing over the other windows.
      const before = await windows(app)
      await press(app, 'Super+Alt+J')
      const pressedAt = await mono(app)
      await expect(line(desktop, 'Zaczęto: Pisanie')).toBeVisible({ timeout: 15_000 })
      await expect(desktop.getByTestId('bar-finished')).toContainText('Pisanie')
      expect(await tip(app)).not.toContain('Cofnij')
      await press(app, 'Super+Alt+L')
      await expect(line(desktop, 'Przedłużono do')).toBeVisible({ timeout: 15_000 })
      await press(app, 'Super+Alt+K')
      await expect(line(desktop, 'Skończono: Pisanie, zaczęto: Porządki')).toBeVisible({ timeout: 15_000 })
      expect(await windows(app)).toEqual(before)
      await line(desktop, 'Skończono: Pisanie').getByRole('button', { name: 'Cofnij' }).click()
      await expect(desktop.getByTestId('bar-finished')).toContainText('Pisanie', { timeout: 15_000 })

      // The desktop bar hidden by its „×”: the icon's tooltip says it, the line waits in the icon's panel.
      await desktop.getByTestId('bar-close').click()
      await expect.poll(async () => (await windows(app)).filter((w) => w.includes('true')).length).toBe(before.filter((w) => w.includes('true')).length - 1)
      const hidden = await windows(app)
      // A press this soon after the last one of the same shortcut is a key held down (`HELD_FIRST_MS`).
      await expect.poll(() => mono(app)).toBeGreaterThan(pressedAt + 1_100)
      await press(app, 'Super+Alt+J')
      await expect.poll(() => tip(app), { timeout: 15_000 }).toContain('Skończono: Pisanie · „Cofnij” w panelu tej ikony')
      const panel = await viewPage(app, 'panel')
      await expect(line(panel, 'Skończono: Pisanie').getByRole('button', { name: 'Cofnij' })).toHaveCount(1)
      expect(await windows(app)).toEqual(hidden)

      // An empty field gives the keys back.
      await key('main').fill('')
      await key('main').press('Enter')
      await expect.poll(() => registered(app)).toEqual(['Super+Alt+K', 'Super+Alt+L'])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

for (const theme of ['light', 'dark'] as const)
  test(`„Skróty paska” w Ustawieniach – odmowa i uwaga całe (${theme})`, async () => {
    const { app, page, userData, errors } = await start()
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1100, height: 900 }).catch(() => undefined)
        await page.evaluate((t) => window.rd.setPrefs({ theme: t, barKeys: { main: 'Super+Alt+N', next: 'Super+Alt+K', extend: null } }), theme)
        await page.getByTestId('nav-settings').click()
        const field = page.getByTestId('field-bar-keys')
        await field.scrollIntoViewIfNeeded()
        await expect(page.getByTestId('pref-bar-key-main-note')).toContainText('ma już „Do Skrzynki”')
        await page.getByTestId('pref-bar-key-extend').fill('Ctrl+Alt+L')
        await page.getByTestId('pref-bar-key-extend').press('Enter')
        await expect(page.getByTestId('pref-bar-key-extend-error')).toContainText('AltGr')
        const cut = await field.evaluate((el) => [...el.querySelectorAll<HTMLElement>('span, input, div')].filter((x) => x.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 || x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map((x) => x.textContent))
        expect(cut).toEqual([])
        await page.screenshot({ path: `${SHOTS}/ustawienia-${theme}.png` })
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  })
