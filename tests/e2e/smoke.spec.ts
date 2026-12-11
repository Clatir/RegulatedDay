import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launch, launchSecondCopy, settledBarBounds, viewPage, withMainLog } from './app'

const PAGES = ['today', 'calendar', 'week', 'stats', 'requests', 'templates', 'routines', 'room', 'history', 'settings']

async function noHorizontalOverflow(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-testid="main-window"], main, nav, header')].filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.dataset.testid ?? el.tagName)
  )
}

test('start: okno główne z menu bocznym, nazwą i paskiem; tożsamość testowa', async () => {
  const { app, page, userData, errors } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('app-name')).toHaveText('Regulated Day')
      // The bar at the top of the window: the engine's view once the folder is open (E4b).
      await expect(page.getByTestId('bar-main')).toBeVisible()
      // „Bez bloku”, or the hour in the night's quiet (the test runs at any hour).
      await expect(page.getByTestId('bar-block')).toHaveText(/Bez bloku|^\d{2}:\d{2}$/)
      for (const p of PAGES) await expect(page.getByTestId(`nav-${p}`)).toBeVisible()
      // One list in this order, without a gap: the settings right under the history (D306), „Tydzień” right after the calendar (D361); no „Próba” (D286, D327).
      // „Szukaj” (D469) and „Skróty” (UX15) are no screens: they stand apart at the bottom of the menu, after the list.
      const items = page.getByTestId('side-menu').locator('[data-testid^="nav-"]:not([data-testid="nav-search"]):not([data-testid="nav-shortcuts"])')
      await expect(page.getByTestId('side-menu').getByTestId('nav-search')).toHaveAttribute('title', 'Szukaj (Ctrl+K)')
      await expect(page.getByTestId('side-menu').getByTestId('nav-shortcuts')).toHaveAttribute('title', 'Skróty (F1)')
      const searchTop = (await page.getByTestId('nav-search').boundingBox())!.y
      expect(searchTop).toBeGreaterThan((await page.getByTestId(`nav-${PAGES.at(-1)}`).boundingBox())!.y)
      expect(await items.evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')))).toEqual(PAGES.map((p) => `nav-${p}`))
      const gaps = await items.evaluateAll((els) => els.slice(1).map((el, i) => el.getBoundingClientRect().top - els[i]!.getBoundingClientRect().bottom))
      // 6a (T5753): the rows of the menu stand one under another, 2 px apart (the settings right under the history – no spacer between them).
      for (const gap of gaps) expect(Math.abs(gap - 2)).toBeLessThan(1)
      // The shortcuts by the physical keys, the same as next to the names: Ctrl+9 – the history, Ctrl+, – the settings.
      await expect(page.getByTestId('nav-history')).toHaveAttribute('title', 'Historia (Ctrl+9)')
      await expect(page.getByTestId('nav-settings')).toHaveAttribute('title', 'Ustawienia (Ctrl+,)')
      await expect(page.getByTestId('nav-trial')).toHaveCount(0)
      await page.keyboard.press('Control+Digit9')
      await expect(page.getByTestId('page-history')).toBeVisible()
      await page.keyboard.press('Control+Comma')
      await expect(page.getByTestId('page-settings')).toBeVisible()
      await page.getByTestId('nav-settings').click()
      // „Wersja” (D344, UX14): one – the number with what the installation is (no second „Wersja” in the updates).
      const version = await app.evaluate(({ app }) => app.getVersion())
      await expect(page.getByTestId('identity')).toHaveText(`${version} · testowa (Regulated Day Test)`)
      await expect(page.getByTestId('user-data')).toHaveText(userData)
      await expect(page.getByTestId('helper-state')).toHaveText('działa')
      // The test identity has no Run entry (only with RD_TEST_SYSTEM in CI).
      await expect(page.getByTestId('autostart')).toBeDisabled()
      const name = await app.evaluate(({ app }) => app.getName())
      expect(name).toBe('Regulated Day Test')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('zamknięcie: aplikacja zamknięta bez nieobsłużonych wyjątków, także gdy pomocnik kończy się po oknach', async () => {
  const { app, page, userData } = await launch()
  await expect(page.getByTestId('bar-main')).toBeVisible()
  await expect.poll(() => readFile(join(userData, 'logs', 'main.log'), 'utf8').catch(() => ''), { timeout: 30_000 }).toContain('pomocnik działa')
  // app.close() returns when the process has ended: the log is complete. The helper's end and its last events (the
  // foreground, the bar) come after the windows are gone – none may reach a destroyed window.
  await app.close()
  const log = await readFile(join(userData, 'logs', 'main.log'), 'utf8')
  expect(log).toContain('aplikacja zamknięta')
  expect(log.split('\n').filter((l) => /nieobsłużon/.test(l)), log).toEqual([])
})

/**
 * A real WM_CLOSE (PostMessage) to the window of `pid` with this title – what an installer's or your taskkill sends to
 * one window. Answers the windows of the process seen and whether one was posted to.
 */
function postClose(pid: number, title: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'rd-e2e-close-'))
  const script = join(dir, 'close.ps1')
  writeFileSync(
    script,
    `$src = @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class RdClose {
  delegate bool E(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(E f, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  public static string Post(uint want, string title) {
    var sb = new StringBuilder();
    EnumWindows((h, l) => { uint p; GetWindowThreadProcessId(h, out p); if (p != want) return true;
      var t = new StringBuilder(256); GetWindowText(h, t, 256); sb.Append("[" + t + "] ");
      if (t.ToString() == title) { PostMessage(h, 0x10, IntPtr.Zero, IntPtr.Zero); sb.Append("<- WM_CLOSE "); }
      return true; }, IntPtr.Zero);
    return sb.ToString();
  }
}
'@
Add-Type -TypeDefinition $src
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
[RdClose]::Post([uint32]$args[0], [string]$args[1])
`,
    'utf8'
  )
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, String(pid), title], { encoding: 'utf8', timeout: 60_000 })
  rmSync(dir, { recursive: true, force: true })
  return `${r.stdout ?? ''}${r.stderr ?? ''}`.trim()
}

// A WM_CLOSE from outside (an installer's or your taskkill) to a hidden window – or the bar – is that window's close event,
// which it prevents and ends the app (T396, E4a.13). A quit begun inside that event was cancelled: the windows closed,
// the app went on without them until the installer killed it (CI) – seen only with a real WM_CLOSE (Windows); elsewhere
// the same event from code.
for (const title of ['Regulated Day – panel', 'Regulated Day – dźwięk', 'Regulated Day – pasek', 'Regulated Day – Do Skrzynki']) {
  test(`zamknięcie z zewnątrz okna „${title}”: aplikacja kończy pracę do końca – „aplikacja zamknięta”`, async () => {
    const { app, page, userData } = await launch()
    await expect(page.getByTestId('bar-main')).toBeVisible()
    const closed = app.waitForEvent('close', { timeout: 30_000 })
    if (process.platform === 'win32') {
      // The main process itself: Playwright starts it through a shell on Windows (app.process() is cmd.exe).
      const pid = await app.evaluate(() => process.pid)
      const seen = postClose(pid, title)
      expect(seen, seen).toContain('<- WM_CLOSE')
    } else {
      await app.evaluate(({ BrowserWindow }, t) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === t)?.close(), title).catch(() => undefined)
    }
    await closed
    const log = await readFile(join(userData, 'logs', 'main.log'), 'utf8')
    expect(log).toContain('zamknięcie z zewnątrz (instalator albo taskkill)')
    expect(log).toContain('aplikacja zamknięta')
  })
}

// Minimized, then closed into the tray from the taskbar: the hidden window keeps its minimized state – a WM_CLOSE from
// outside still ends the app (D560 review; only a real minimize and WM_CLOSE – Windows).
test('okno zminimalizowane i schowane do zasobnika: zamknięcie z zewnątrz kończy aplikację do końca', async () => {
  test.skip(process.platform !== 'win32', 'minimize needs a window manager; a real WM_CLOSE – Windows only')
  const { app, page, userData } = await launch()
  let ended = false
  try {
    await expect(page.getByTestId('bar-main')).toBeVisible()
    const win = await app.browserWindow(page)
    const title = await win.evaluate((w) => w.getTitle())
    await win.evaluate((w) => w.minimize())
    await expect.poll(() => win.evaluate((w) => w.isMinimized())).toBe(true)
    await win.evaluate((w) => w.close())
    await expect.poll(() => readFile(join(userData, 'logs', 'main.log'), 'utf8').catch(() => '')).toContain('okno ukryte w zasobniku')
    const closed = app.waitForEvent('close', { timeout: 30_000 })
    const seen = postClose(await app.evaluate(() => process.pid), title)
    expect(seen, seen).toContain('<- WM_CLOSE')
    await closed
    ended = true
  } finally {
    // The regression (the hidden window only hides again): no Electron left behind, and the log's tail in the failure.
    if (!ended) {
      console.log((await readFile(join(userData, 'logs', 'main.log'), 'utf8').catch(() => '')).split('\n').slice(-20).join('\n'))
      await app.close().catch(() => undefined)
    }
  }
  const log = await readFile(join(userData, 'logs', 'main.log'), 'utf8')
  expect(log).toContain('zamknięcie z zewnątrz (instalator albo taskkill)')
  expect(log).toContain('aplikacja zamknięta')
})

test('druga kopia na tej samej tożsamości: przekazuje start działającej (okno wraca) i kończy się bez „koniec pracy” i „aplikacja zamknięta” (F2)', async () => {
  const { app, page, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('bar-main')).toBeVisible()
      // The running copy's window goes to the tray: the second start hands its argv over, and that shows it again.
      const win = await app.browserWindow(page)
      await win.evaluate((w) => w.hide())
      await expect.poll(() => win.evaluate((w) => w.isVisible())).toBe(false)
      expect(await launchSecondCopy(userData)).toBe(0)
      await expect.poll(() => win.evaluate((w) => w.isVisible()), { timeout: 15_000 }).toBe(true)
      const log = await readFile(join(userData, 'logs', 'main.log'), 'utf8')
      expect(log).toContain('druga kopia – przekazano do działającej')
      expect(log).not.toMatch(/koniec pracy|aplikacja zamknięta/)
    })
  } finally {
    await app.close()
  }
  const log = await readFile(join(userData, 'logs', 'main.log'), 'utf8')
  expect(log.split('\n').filter((l) => /druga kopia/.test(l)).length).toBe(1)
  expect(log.split('\n').filter((l) => /aplikacja zamknięta/.test(l)).length).toBe(1)
  expect(log).not.toMatch(/koniec pracy/)
})

test('koniec sesji Windows odwołany: zapis zamknięcia, potem znacznik życia znowu bije, okno chowa się do zasobnika', async () => {
  const { app, userData } = await launch({ env: { RD_TEST_SESSION_RESUME_MS: '1500' } })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(() => readFile(join(userData, 'life.json'), 'utf8').catch(() => ''), { timeout: 30_000 }).toContain('lastAt')
      // Only asked (WM_QUERYENDSESSION); another app cancels the logoff, so no „session-end” follows.
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')!.emit('query-session-end', { preventDefault: () => undefined, reasons: [] }))
      const closing = JSON.parse(await readFile(join(userData, 'closing.json'), 'utf8')) as { at: number; why: string }
      expect(closing.why).toBe('system')
      await expect.poll(() => readFile(join(userData, 'logs', 'main.log'), 'utf8'), { timeout: 15_000 }).toContain('koniec sesji Windows odwołany')
      // The record is stale: a crash from here on is told as one.
      const life = JSON.parse(await readFile(join(userData, 'life.json'), 'utf8')) as { lastAt: number }
      expect(life.lastAt).toBeGreaterThan(closing.at)
      // The app is not quitting: its window's close hides it to the tray, as always.
      const shown = await app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Regulated Day Test')!
        w.close()
        return new Promise<{ destroyed: boolean; visible: boolean }>((r) => setTimeout(() => r({ destroyed: w.isDestroyed(), visible: !w.isDestroyed() && w.isVisible() }), 500))
      })
      expect(shown).toEqual({ destroyed: false, visible: false })
    })
  } finally {
    await app.close()
  }
})

test('pasek pulpitu: okno narzędziowe bez aktywacji, nigdy na wierzchu, pokazane po potwierdzeniu pomocnika', async () => {
  const { app, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-desktop')).toBeVisible()
      const props = await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
          .filter((w) => w.getTitle() === 'Regulated Day – pasek')
          .map((w) => ({ visible: w.isVisible(), focusable: w.isFocusable(), onTop: w.isAlwaysOnTop(), resizable: w.isResizable(), maximizable: w.isMaximizable(), minimizable: w.isMinimizable() }))
      )
      await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day – pasek' && w.isVisible()))).toBe(true)
      expect(props[0]).toMatchObject({ focusable: false, onTop: false, resizable: false })
      // Linux reports maximizable/minimizable always true; Windows keeps what the window was made with.
      if (process.platform === 'win32') expect(props[0]).toMatchObject({ maximizable: false, minimizable: false })
      // No tooltip anywhere in the bar (each would be a window on top).
      expect(await bar.locator('[title]').count()).toBe(0)
    })
  } finally {
    await app.close()
  }
})

test('pasek pulpitu przeciągnięty za uchwyt idzie za kursorem i zostaje tam, gdzie go puszczono (D303)', async () => {
  const { app, page, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      const barBounds = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day – pasek')!.getBounds())
      await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day – pasek' && w.isVisible())), { timeout: 30_000 }).toBe(true)
      const bar = await viewPage(app, 'bar')
      const handle = bar.getByTestId('bar-drag')
      await expect(handle).toHaveAttribute('aria-label', 'przeciągnij pasek')
      // Its place once its view is drawn (a line coming at the start changes its height and so its place).
      const start = await settledBarBounds(app)
      // The cursor where the test puts it (the synthetic mouse moves no real cursor).
      const wa = await app.evaluate(({ screen }, b) => {
        const g = globalThis as unknown as { rdCursor: { x: number; y: number } }
        g.rdCursor = { x: b.x + 6, y: b.y + 10 }
        screen.getCursorScreenPoint = () => g.rdCursor
        return screen.getPrimaryDisplay().workArea
      }, start)
      const box = (await handle.boundingBox())!
      await bar.mouse.move(box.x + box.width / 2, box.y + 10)
      // A click on the handle (the cursor where it was): nothing moves, nothing is saved.
      await bar.mouse.down()
      await bar.mouse.up()
      expect((await page.evaluate(() => window.rd.prefs())).barPlacement).toBeNull()
      expect(await barBounds()).toEqual(start)
      await bar.mouse.down()
      await app.evaluate((_e, b) => ((globalThis as unknown as { rdCursor: { x: number; y: number } }).rdCursor = { x: b.x + 6 + 200, y: b.y + 10 - 150 }), start)
      await bar.mouse.move(box.x + box.width / 2 + 5, box.y + 5)
      await expect.poll(barBounds).toMatchObject({ x: start.x + 200, y: start.y - 150 })
      await bar.mouse.up()
      // Remembered on this computer: the folded bar's place in the work area.
      await expect.poll(async () => (await page.evaluate(() => window.rd.prefs())).barPlacement?.offset).toEqual({ x: start.x + 200 - wa.x, y: start.y - 150 - wa.y })
      expect(await barBounds()).toMatchObject({ x: start.x + 200, y: start.y - 150 })
    })
  } finally {
    await app.close()
  }
})

test('uchwyt paska bez wciśnięcia w oknie (E4b.12): chwyta ruch z przyciskiem, pasek sam idzie za kursorem, puszczenie nad przyciskiem nic nie klika, puszczenie mówi pomocnik (T1500)', async () => {
  // The real helper reads the real button – up at once under the test's synthetic events; its release is the stand-in's file.
  test.skip(process.env.RD_E2E_REAL_HELPER === '1', 'the stand-in helper only (fake-mouse-up)')
  const { app, page, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      const barBounds = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day – pasek')!.getBounds())
      await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day – pasek' && w.isVisible())), { timeout: 30_000 }).toBe(true)
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-drag')).toHaveAttribute('aria-label', 'przeciągnij pasek')
      await expect(bar.getByTestId('bar-quick')).toBeVisible()
      const start = await settledBarBounds(app)
      const wa = await app.evaluate(({ ipcMain, screen }, b) => {
        const g = globalThis as unknown as { rdCursor: { x: number; y: number }; rdDrag: string[] }
        g.rdCursor = { x: b.x + 6, y: b.y + 10 }
        screen.getCursorScreenPoint = () => g.rdCursor
        // What the main process hears from the bar's view.
        g.rdDrag = []
        ipcMain.on('rd:barDrag', (_e, phase: string, why?: string) => g.rdDrag.push(why ? `${phase}(${why})` : phase))
        return screen.getPrimaryDisplay().workArea
      }, start)
      const heard = () => app.evaluate(() => (globalThis as unknown as { rdDrag: string[] }).rdDrag)
      const cursor = (x: number, y: number) => app.evaluate((_e, p) => void ((globalThis as unknown as { rdCursor: { x: number; y: number } }).rdCursor = p), { x, y })
      // What Windows hands the page when it eats the press: moves (no button, then the left one held) and the release –
      // under a pointer id of its own (the real mouse's moves over the window are another pointer).
      const fire = (type: 'pointermove' | 'pointerup', buttons: number, on: string) =>
        bar.evaluate(
          ([t, b, id]) =>
            document.querySelector(`[data-testid="${id}"]`)!.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'mouse', isPrimary: true, buttons: b, button: t === 'pointerup' ? 0 : -1 })),
          [type, buttons, on] as const
        )
      // A click reaching the bar after the drag's end (its buttons and its own click act on the release).
      await bar.evaluate(() => {
        const w = window as unknown as { rdUps: string[] }
        w.rdUps = []
        document.addEventListener('pointerup', (e) => w.rdUps.push((e.target as HTMLElement).dataset.testid ?? '?'))
      })
      const ups = () => bar.evaluate(() => (window as unknown as { rdUps: string[] }).rdUps)
      const placed = async () => (await page.evaluate(() => window.rd.prefs())).barPlacement?.offset
      // Two frames of the bar's view – past a frame of the main process's drag (16 ms) – before a check that nothing moved.
      const frames = () => bar.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
      await fire('pointermove', 0, 'bar-drag')
      await fire('pointermove', 1, 'bar-drag')
      await expect.poll(heard).toEqual(['start(move)'])
      // The cursor goes on and the view hears nothing more (it left the bar): the main process moves the bar by itself.
      await cursor(start.x + 6 + 200, start.y + 10 - 150)
      await expect.poll(barBounds).toMatchObject({ x: start.x + 200, y: start.y - 150 })
      expect(await heard()).toEqual(['start(move)'])
      // Let go over „+” of the bar (the bar lagging behind the cursor): the drag's end – „+” never hears it.
      await fire('pointerup', 0, 'bar-quick')
      expect(await ups()).toEqual([])
      await expect.poll(heard).toEqual(['start(move)', 'end(up)'])
      await expect.poll(placed).toEqual({ x: start.x + 200 - wa.x, y: start.y - 150 - wa.y })
      // Let go and gone: the cursor's way no longer moves it (the main process's frame stopped with the end).
      await cursor(start.x + 6, start.y + 10)
      await frames()
      expect(await barBounds()).toMatchObject({ x: start.x + 200, y: start.y - 150 })
      // A release with no drag held is the bar's own again (the listener hears releases at all).
      await fire('pointerup', 0, 'bar-desktop')
      expect(await ups()).toEqual(['bar-desktop'])
      // Grabbed the same way – the first move with the button already past the handle (moves come once a frame) – and let
      // go where the page could not hear it: its next move without the button ends the drag.
      await cursor(start.x + 6 + 200, start.y + 10 - 150)
      await fire('pointermove', 0, 'bar-drag')
      await fire('pointermove', 1, 'bar-desktop')
      await cursor(start.x + 6 + 100, start.y + 10 - 150)
      await expect.poll(barBounds).toMatchObject({ x: start.x + 100, y: start.y - 150 })
      await fire('pointermove', 0, 'bar-drag')
      await expect.poll(heard).toEqual(['start(move)', 'end(up)', 'start(move)', 'end(up)'])
      await expect.poll(placed).toEqual({ x: start.x + 100 - wa.x, y: start.y - 150 - wa.y })
      // Let go where the page hears nothing at all (the bar under a window): the helper says the button's release.
      await cursor(start.x + 6 + 100, start.y + 10 - 150)
      await fire('pointermove', 0, 'bar-drag')
      await fire('pointermove', 1, 'bar-drag')
      await expect.poll(heard).toHaveLength(5)
      await cursor(start.x + 6 + 40, start.y + 10 - 100)
      await expect.poll(barBounds).toMatchObject({ x: start.x + 40, y: start.y - 100 })
      writeFileSync(join(userData, 'fake-mouse-up'), '')
      await expect.poll(placed).toEqual({ x: start.x + 40 - wa.x, y: start.y - 100 - wa.y })
      await expect.poll(async () => readFile(join(userData, 'logs', 'main.log'), 'utf8')).toMatch(/pasek: puszczony \(pomocnik\) po \d+ ruchach/)
      expect(await heard()).toHaveLength(5)
      await cursor(start.x + 6, start.y + 10)
      await frames()
      expect(await barBounds()).toMatchObject({ x: start.x + 40, y: start.y - 100 })
      // The page let go of its grip with it: the next press it does not hear grabs anew.
      await fire('pointermove', 0, 'bar-drag')
      await fire('pointermove', 1, 'bar-drag')
      await expect.poll(heard).toEqual(['start(move)', 'end(up)', 'start(move)', 'end(up)', 'start(move)', 'start(move)'])
      await fire('pointermove', 0, 'bar-drag')
      await expect.poll(heard).toHaveLength(7)
    })
  } finally {
    await app.close()
  }
})

test('pasek pulpitu wyłączony tuż po włączeniu: spóźnione potwierdzenie pomocnika go nie pokazuje', async () => {
  test.skip(process.env.RD_E2E_REAL_HELPER === '1', 'the stand-in helper only (it confirms 50 ms after a watch, even one taken back)')
  const { app, page, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      const barVisible = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day – pasek' && w.isVisible()))
      await expect.poll(barVisible, { timeout: 30_000 }).toBe(true)
      await page.evaluate(() => window.rd.setPrefs({ desktopBar: false }))
      await expect.poll(barVisible).toBe(false)
      // On and at once off: the watch's confirmation comes after the bar was switched off.
      await page.evaluate(async () => {
        void window.rd.setPrefs({ desktopBar: true })
        await window.rd.setPrefs({ desktopBar: false })
      })
      await new Promise((r) => setTimeout(r, 1000))
      expect(await barVisible()).toBe(false)
    })
  } finally {
    await app.close()
  }
})

test('„×” paska pulpitu (D559): 504 px, chowa pasek tylko z jego okna; włączony znowu w ustawieniach wraca', async () => {
  const { app, page, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      const barWin = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.getTitle() === 'Regulated Day – pasek').map((w) => ({ visible: w.isVisible(), width: w.getBounds().width }))[0])
      await expect.poll(async () => (await barWin())?.visible, { timeout: 30_000 }).toBe(true)
      expect((await barWin())!.width).toBe(504)
      // Another window asking it changes nothing.
      await page.evaluate(() => window.rd.barClose('x'))
      await expect.poll(() => readFile(join(userData, 'logs', 'main.log'), 'utf8').catch(() => '')).toContain('× paska – odmowa (okno main)')
      expect((await barWin())!.visible).toBe(true)
      const bar = await viewPage(app, 'bar')
      await bar.getByTestId('bar-close').click()
      await expect.poll(async () => (await barWin())!.visible).toBe(false)
      // Off and on again in the settings: the bar hidden by its „×” shows.
      await page.evaluate(async () => {
        await window.rd.setPrefs({ desktopBar: false })
        await window.rd.setPrefs({ desktopBar: true })
      })
      await expect.poll(async () => (await barWin())!.visible, { timeout: 30_000 }).toBe(true)
    })
  } finally {
    await app.close()
  }
})

test('pasek schowany „×” (UX11, D564 P16): Ustawienia i panel to mówią i jednym kliknięciem go pokazują – „Pokaż pasek”, przełącznik, miejsce paska', async () => {
  const { app, page, userData } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      const barShown = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day – pasek' && w.isVisible()))
      const log = () => readFile(join(userData, 'logs', 'main.log'), 'utf8').catch(() => '')
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      // The main window stays in front all along (no „Pasek wraca z oknem głównym” here).
      const bar = await viewPage(app, 'bar')
      const close = async () => {
        await bar.getByTestId('bar-close').click()
        await expect.poll(barShown).toBe(false)
      }
      await page.getByTestId('nav-settings').click()
      const sw = page.getByTestId('pref-desktop-bar')
      const line = page.getByTestId('settings-bar-closed')
      await expect(sw).toHaveAttribute('aria-checked', 'true')
      await expect(sw.locator('xpath=..')).toHaveText('włączony')
      await expect(line).toHaveCount(0)

      // Hidden by „×”: the settings say „schowany” – no „włączony” – with the line; „Pokaż pasek” brings it back.
      await close()
      await expect(sw).toHaveAttribute('aria-checked', 'false')
      await expect(sw.locator('xpath=..')).toHaveText('schowany')
      await expect(line).toHaveText('Pasek pulpitu schowanyPokaż pasek')
      await page.getByTestId('settings-bar-show').click()
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      await expect(line).toHaveCount(0)
      await expect(sw).toHaveAttribute('aria-checked', 'true')
      await expect.poll(log).toContain('pasek pulpitu pokazany ponownie po „×” – włączony w ustawieniach')

      // One click on the switch shows it (in 1.33 only off → on did).
      await close()
      await sw.click()
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      expect(await page.evaluate(async () => (await window.rd.prefs()).desktopBar)).toBe(true)

      // A place chosen in the settings shows it – at the new place (the open question of 1.32).
      await close()
      await page.getByTestId('bar-place-1-bottom-right').click()
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      await expect(page.getByTestId('bar-place-1-bottom-right')).toHaveAttribute('aria-pressed', 'true')
      await expect.poll(log).toContain('pasek pulpitu pokazany ponownie po „×” – miejsce wybrane w ustawieniach')

      // The icon's panel: the same line above its footer; „Pokaż pasek” there brings it back too.
      await close()
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await expect(panel.getByTestId('bar-closed')).toHaveText('Pasek pulpitu schowanyPokaż pasek')
      await expect(panel.getByTestId('panel-bar-toggle')).toHaveText('▣ Pasek pulpitu: pokaż')
      await panel.getByTestId('bar-closed-show').click()
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      await expect(panel.getByTestId('bar-closed')).toHaveCount(0)
      await expect(panel.getByTestId('panel-bar-toggle')).toHaveText('▣ Pasek pulpitu: schowaj')
      await expect.poll(log).toContain('pasek pulpitu pokazany z panelu ikony')
      // The window's own bar never has the line (P16: the panel and the settings).
      await close()
      // Opened again if anything closed it meanwhile (asked while open, it only stays).
      await page.evaluate(() => window.rd.barAction('openPanel'))
      await expect(panel.getByTestId('bar-closed')).toBeVisible()
      await expect(page.getByTestId('bar-main').getByTestId('bar-closed')).toHaveCount(0)

      // Switched off with the old „×” still kept: nothing is „schowany” any more – the panel's line, standing a moment ago, goes
      // (only the main process's mask takes it: the panel's bar reads `barClosed` alone), the footer says „pokaż”, the settings
      // have no line; the switch turns it on and it shows.
      await page.evaluate(() => window.rd.setPrefs({ desktopBar: false }))
      await expect(panel.getByTestId('bar-closed')).toHaveCount(0)
      expect(await page.evaluate(async () => (await window.rd.widget()).barClosed)).toBe(false)
      await expect(panel.getByTestId('panel-bar-toggle')).toHaveText('▣ Pasek pulpitu: pokaż')
      await expect(sw.locator('xpath=..')).toHaveText('wyłączony')
      await expect(line).toHaveCount(0)
      await panel.keyboard.press('Escape')
      await sw.click()
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
    })
  } finally {
    await app.close()
  }
})

test('pasek schowany „×” wraca z oknem głównym, przełącznik w ustawieniach; dwuklik paska otwiera okno (D560)', async () => {
  const { app, page, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      const barShown = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day – pasek' && w.isVisible()))
      const win = await app.browserWindow(page)
      const mainDo = (what: 'minimize' | 'hide') => win.evaluate((w, what) => (what === 'minimize' ? w.minimize() : w.close()), what)
      const mainShown = () => win.evaluate((w) => w.isVisible() && !w.isMinimized())
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      const bar = await viewPage(app, 'bar')
      const log = () => readFile(join(userData, 'logs', 'main.log'), 'utf8').catch(() => '')
      const doubleClick = () =>
        bar.evaluate(() => {
          // The double click of a free spot on the bar, from its releases only (T1500).
          const free = document.querySelector('[data-testid="bar-desktop"] > div')!
          for (let i = 0; i < 2; i++) free.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, screenX: 10, screenY: 10 }))
        })
      // Minimizing needs a window manager – Xvfb has none; Windows only.
      if (process.platform === 'win32') {
        // On by default: hidden by „×”, back after the main window's minimize.
        await bar.getByTestId('bar-close').click()
        await expect.poll(barShown).toBe(false)
        await mainDo('minimize')
        await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
        // Closed while minimized (the taskbar's „Zamknij okno”): into the tray, the app goes on.
        await mainDo('hide')
        await expect.poll(log).toContain('okno ukryte w zasobniku')
        expect(await log()).not.toContain('kończę pracę')
        await doubleClick()
        await expect.poll(mainShown, { timeout: 30_000 }).toBe(true)
      }
      // Back after the main window's close into the tray.
      await bar.getByTestId('bar-close').click()
      await expect.poll(barShown).toBe(false)
      await mainDo('hide')
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      await doubleClick()
      await expect.poll(mainShown, { timeout: 30_000 }).toBe(true)
      // Off: hidden by „×”, it stays hidden after the close.
      await page.evaluate(() => window.rd.setPrefs({ barBackWithMain: false }))
      await bar.getByTestId('bar-close').click()
      await expect.poll(barShown).toBe(false)
      await mainDo('hide')
      await expect.poll(log).toContain('pasek pulpitu zostaje schowany po zamknięciu okna głównego')
      expect(await barShown()).toBe(false)
    })
  } finally {
    await app.close()
  }
})

test('pasek pulpitu bez potwierdzenia pomocnika zostaje ukryty z komunikatem', async () => {
  test.skip(process.env.RD_E2E_REAL_HELPER === '1', 'the stand-in of the helper refuses the bar; the real one confirms it')
  const { app, page, userData } = await launch({ env: { RD_FAKE_HELPER_BAR: 'fail' } })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('bar-note')).toContainText('Paska pulpitu nie udało się położyć pod oknami')
      expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day – pasek' && w.isVisible()))).toBe(false)
    })
  } finally {
    await app.close()
  }
})

test('pasek we wszystkich oknach z widoku silnika; panel ikony otwiera się i zamyka Esc', async () => {
  const { app, page, userData } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      const bar = await viewPage(app, 'bar')
      // The engine's view (a day, its block line) in the window, on the desktop and in the panel – never the bar without
      // a folder; „Bez bloku” or the night's hour.
      for (const b of [page.getByTestId('bar-main'), bar.getByTestId('bar-desktop')]) await expect(b).not.toHaveAttribute('data-day', 'none', { timeout: 30_000 })
      await expect(page.getByTestId('bar-block')).toHaveText(/Bez bloku|^\d{2}:\d{2}$/)
      await expect(bar.getByTestId('bar-block')).toHaveText(/Bez bloku|^\d{2}:\d{2}$/)
      await expect.poll(async () => (await bar.getByTestId('bar-desktop').getAttribute('data-tone')) === (await page.getByTestId('bar-main').getAttribute('data-tone'))).toBe(true)
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await expect(panel.getByTestId('panel')).toBeVisible()
      await expect(panel.getByTestId('bar-block')).toHaveText(/Bez bloku|^\d{2}:\d{2}$/)
      await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day – panel' && w.isVisible()))).toBe(true)
      await panel.keyboard.press('Escape')
      await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day – panel' && w.isVisible()))).toBe(false)
    })
  } finally {
    await app.close()
  }
})

test('role powierzchni (UX10, D564): „↗” paska pulpitu otwiera okno główne; panel z nagłówkiem i stopką – „Pasek pulpitu: schowaj / pokaż”, dwuklik w przycisk raz, ponowne otwarcie zwija', async () => {
  const { app, page, userData } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      const shown = (title: string) => app.evaluate(({ BrowserWindow }, t) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === t && w.isVisible()), title)
      const barShown = () => shown('Regulated Day – pasek')
      const panelShown = () => shown('Regulated Day – panel')
      const win = await app.browserWindow(page)
      const mainShown = () => win.evaluate((w) => w.isVisible() && !w.isMinimized())
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-desktop')).not.toHaveAttribute('data-day', 'none', { timeout: 30_000 })
      await expect(bar.getByTestId('bar-quick')).toHaveText('+ Do Skrzynki')
      // P12, C2: the main window in the tray – one click on the bar's „↗” brings it.
      await win.evaluate((w) => w.hide())
      await expect.poll(mainShown).toBe(false)
      await bar.getByTestId('bar-open-main').click()
      await expect.poll(mainShown, { timeout: 10_000 }).toBe(true)

      // P13 (variant A): the panel – a header and a footer around the same bar.
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await expect.poll(panelShown).toBe(true)
      await expect(panel.getByTestId('panel-head')).toContainText('Regulated Day')
      await expect(panel.getByTestId('panel-open-main')).toHaveText('↗ Otwórz okno główne')
      await expect(panel.getByTestId('panel-bar-toggle')).toHaveText('▣ Pasek pulpitu: schowaj')
      await expect(panel.getByTestId('panel-quit')).toHaveText('⏻ Zakończ aplikację')
      // C8: a double click on „⋯” – unfolded once, its second click does nothing (in the night's quiet, without „⋯”, on „Prośba ▸”).
      const night = await page.evaluate(async () => (await window.rd.widget()).night)
      const unfolded = night ? 'bar-request-group' : 'bar-unfold-more'
      await panel.getByTestId(night ? 'bar-group-request' : 'bar-group-more').dblclick()
      await expect(panel.getByTestId(unfolded)).toBeVisible()
      // Hidden (Esc) and opened again: nothing unfolded from before.
      await panel.keyboard.press('Escape')
      await expect.poll(panelShown).toBe(false)
      await page.evaluate(() => window.rd.barAction('openPanel'))
      await expect.poll(panelShown).toBe(true)
      await expect(panel.getByTestId(unfolded)).toHaveCount(0)

      // „▣ Pasek pulpitu: schowaj” hides the bar as its „×” does; „pokaż” brings it back.
      await panel.getByTestId('panel-bar-toggle').click()
      await expect.poll(barShown).toBe(false)
      await expect(panel.getByTestId('panel-bar-toggle')).toHaveText('▣ Pasek pulpitu: pokaż')
      await panel.getByTestId('panel-bar-toggle').click()
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      await expect(panel.getByTestId('panel-bar-toggle')).toHaveText('▣ Pasek pulpitu: schowaj')
      // Switched off in the settings: „pokaż” switches it on on this computer.
      await page.evaluate(() => window.rd.setPrefs({ desktopBar: false }))
      await expect(panel.getByTestId('panel-bar-toggle')).toHaveText('▣ Pasek pulpitu: pokaż')
      await panel.getByTestId('panel-bar-toggle').click()
      await expect.poll(() => page.evaluate(async () => (await window.rd.prefs()).desktopBar)).toBe(true)
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      await expect.poll(() => readFile(join(userData, 'logs', 'main.log'), 'utf8')).toContain('pasek pulpitu włączony i pokazany z panelu ikony')

      // „↗ Otwórz okno główne” of the footer: the main window, the panel goes.
      await win.evaluate((w) => w.hide())
      await expect.poll(mainShown).toBe(false)
      if (!(await panelShown())) await page.evaluate(() => window.rd.barAction('openPanel'))
      await panel.getByTestId('panel-open-main').click()
      await expect.poll(mainShown, { timeout: 10_000 }).toBe(true)
      await expect.poll(panelShown).toBe(false)

      // „⏻ Zakończ aplikację”: the app ends its own way.
      await page.evaluate(() => window.rd.barAction('openPanel'))
      await expect.poll(panelShown).toBe(true)
      const closed = app.waitForEvent('close', { timeout: 30_000 })
      await panel.getByTestId('panel-quit').click()
      await closed
      expect(await readFile(join(userData, 'logs', 'main.log'), 'utf8')).toContain('aplikacja zamknięta')
    })
  } finally {
    // Ended by its own „Zakończ aplikację” already – or not, when a step above failed.
    await app.close().catch(() => undefined)
  }
})

test('bez folderu danych: pasek pulpitu i panel z jedną linią „Brak folderu danych · Otwórz okno główne” (D327, C7)', async () => {
  const { app, page, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-desktop')).toHaveAttribute('data-day', 'none')
      await expect(bar.getByTestId('bar-line-nofolder')).toContainText('Brak folderu danych')
      await expect(bar.getByTestId('bar-countdown')).toHaveCount(0)
      // In the window itself no way to the window.
      await expect(page.getByTestId('bar-main')).toContainText('Brak folderu danych')
      await expect(page.getByTestId('bar-act-nofolder-open')).toHaveCount(0)
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await expect(panel.getByTestId('bar-act-nofolder-open')).toHaveText('Otwórz okno główne')
    })
  } finally {
    await app.close()
  }
})

test('panel przy kursorze (ikona pod strzałką ukrytych ikon): rośnie w miejscu, nie skacze za kursorem', async () => {
  const { app, page, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      // No usable icon rectangle (the icon among the hidden ones), the cursor at a known point.
      const at = await app.evaluate(({ Tray, screen }) => {
        Tray.prototype.getBounds = () => ({ x: 0, y: 0, width: 0, height: 0 })
        const wa = screen.getPrimaryDisplay().workArea
        const p = { x: wa.x + Math.round(wa.width * 0.7), y: wa.y + Math.round(wa.height * 0.8) }
        screen.getCursorScreenPoint = () => p
        return p
      })
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await expect(panel.getByTestId('panel')).toBeVisible()
      const bounds = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day – panel')!.getBounds())
      await expect.poll(async () => { const b = await bounds(); return [b.x + b.width, b.y + b.height] }).toEqual([at.x, at.y])
      // The cursor goes on (into the panel, to „Przedłuż”); then the content grows.
      await app.evaluate(({ screen }, p) => {
        screen.getCursorScreenPoint = () => ({ x: p.x - 150, y: p.y - 60 })
      }, at)
      const before = await bounds()
      await panel.evaluate(() => {
        const more = document.createElement('div')
        more.style.height = '80px'
        document.querySelector('[data-testid="panel"]')!.appendChild(more)
      })
      await expect.poll(async () => (await bounds()).height, { timeout: 10_000 }).toBeGreaterThan(before.height)
      const after = await bounds()
      expect([after.x + after.width, after.y + after.height]).toEqual([at.x, at.y])
    })
  } finally {
    await app.close()
  }
})

test('konwencje: długość „1h30”, ułamek odrzucony z komunikatem, Esc cofa edycję, usunięcie z „Cofnij”, filtry (Sprawy)', async () => {
  const { app, page, userData } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      await page.getByTestId('nav-requests').click()
      for (let i = 0; i < 3; i++) await page.getByTestId('request-new').click()
      await expect(page.getByTestId('case-row')).toHaveCount(3)
      const d = page.getByTestId('request-estimate').first()
      await d.fill('1h30')
      await d.press('Enter')
      await expect(d).toHaveValue('1 h 30 min')
      await d.fill('1,5')
      await d.press('Tab')
      await expect(d).toHaveValue('1 h 30 min')
      // D959: the reason stands under the field (no red message in the corner – `cofnij-dymki.spec.ts`).
      await expect(page.getByTestId('request-estimate-error')).toContainText('pełnych minutach')
      await d.fill('45')
      await d.press('Escape')
      await expect(d).toHaveValue('1 h 30 min')
      const note = page.getByTestId('request-note').first()
      await note.fill('spacer z psem')
      await note.press('Enter')
      await expect(note).toHaveValue('spacer z psem')
      await page.getByTestId('case-row').first().getByTestId('case-expand').click()
      await page.getByTestId('request-remove').first().click()
      await expect(page.getByTestId('case-row')).toHaveCount(2)
      await page.getByTestId('toast-action').click()
      await expect(page.getByTestId('case-row')).toHaveCount(3)
      await expect(page.getByTestId('request-note').first()).toHaveValue('spacer z psem')
      // „Zrobione” moves it to the list of done (Sprawy, D383); a task added with Ctrl+N and a filter by kind: one of four, then all again.
      // The restored row is closed again (its mark went with it).
      await page.getByTestId('case-row').first().getByTestId('case-expand').click()
      await page.getByTestId('case-row').first().getByTestId('case-done').click()
      await expect(page.getByTestId('cases-done-list').getByTestId('case-row')).toHaveCount(1)
      await page.keyboard.press('Control+KeyN')
      await page.getByTestId('case-add-title').fill('Zadanie z Ctrl N')
      await page.getByTestId('case-add-title').press('Enter')
      await page.getByTestId('filter-kind:task').click()
      await expect(page.getByTestId('count-cases')).toHaveText('1 z 4')
      await page.getByTestId('filters-clear').click()
      await expect(page.getByTestId('count-cases')).toHaveText('4 z 4')
    })
  } finally {
    await app.close()
  }
})

for (const [label, area, zoom] of [
  ['najmniejsze okno 1024×700 przy skali 150 %', '1024x700', 1.5],
  ['obszar roboczy 1280×672 (laptop 14" przy 150 %)', '1280x672', 1]
] as const) {
  test(`układ: ${label} – bez przewijania w poziomie na żadnym ekranie`, async () => {
    const { app, page, userData } = await launch({ data: true, env: { RD_WORK_AREA: area } })
    try {
      await withMainLog(userData, async () => {
        if (zoom !== 1) await page.evaluate((z) => window.rd.setPrefs({ zoom: z }), zoom)
        const [w, h] = area.split('x').map(Number) as [number, number]
        const b = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Regulated Day Test')!.getBounds())
        expect(b.width).toBeLessThanOrEqual(w)
        expect(b.height).toBeLessThanOrEqual(h)
        for (const p of PAGES) {
          await page.getByTestId(`nav-${p}`).click()
          expect(await noHorizontalOverflow(page), p).toEqual([])
        }
      })
    } finally {
      await app.close()
    }
  })
}

test('proces pomocniczy (zadania w tle, T190) startuje ze zbudowanej aplikacji i odpowiada', async () => {
  const { app, userData } = await launch({ env: { RD_E2E_WORKER: '1' } })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(() => readFile(join(userData, 'logs', 'main.log'), 'utf8').catch(() => ''), { timeout: 30_000 }).toContain('proces pomocniczy: ok')
    })
  } finally {
    await app.close()
  }
})

test('folder danych (RD_DATA_DIR): obecność, lokalny dziennik i log dnia; przy zamknięciu obecność „zamknięty”', async () => {
  const { mkdtemp } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const dataDir = await mkdtemp(join(tmpdir(), 'rd-e2e-data-'))
  const { app, userData } = await launch({ env: { RD_DATA_DIR: dataDir } })
  let computer = ''
  try {
    await withMainLog(userData, async () => {
      await expect.poll(() => readFile(join(userData, 'logs', 'main.log'), 'utf8').catch(() => ''), { timeout: 30_000 }).toContain('folder danych otwarty')
      computer = (JSON.parse(await readFile(join(userData, 'computer-id'), 'utf8')) as { id: string }).id
      const presence = JSON.parse(await readFile(join(dataDir, '.presence', `${computer}.json`), 'utf8')) as { computer: string; state: string }
      expect(presence.computer).toBe(computer)
      // The observation's start goes to the log of the logical day on the folder (after the local journal).
      const { readdir } = await import('node:fs/promises')
      await expect.poll(async () => (await readdir(join(dataDir, 'log'), { recursive: true }).catch(() => [] as string[])).some((n) => String(n).endsWith(`${computer}.jsonl`)), { timeout: 30_000 }).toBe(true)
    })
  } finally {
    await app.close()
  }
  const presence = JSON.parse(await readFile(join(dataDir, '.presence', `${computer}.json`), 'utf8')) as { state: string }
  expect(presence.state).toBe('closed')
})

test('start z Windows w zasobniku: zapamiętane zmaksymalizowane okno się nie pokazuje (A4-02)', async () => {
  const { mkdtemp, mkdir, writeFile } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const userData = join(await mkdtemp(join(tmpdir(), 'rd-e2e-')), 'userData')
  await mkdir(userData, { recursive: true })
  await writeFile(join(userData, 'config.json'), JSON.stringify({ format: 1, window: { x: 100, y: 100, width: 1200, height: 800, maximized: true } }))
  const { app } = await launch({ userData, args: ['--hidden'], hidden: true })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(() => readFile(join(userData, 'logs', 'main.log'), 'utf8').catch(() => ''), { timeout: 30_000 }).toContain('start w zasobniku')
      expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isVisible() && w.getTitle() === 'Regulated Day Test'))).toBe(false)
    })
  } finally {
    await app.close()
  }
})

test('Alt+F4 w otwartym panelu ikony zamyka tylko panel – aplikacja działa dalej (A4-05)', async () => {
  const { app, page, userData } = await launch({ data: true })
  const panelVisible = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day – panel' && w.isVisible()))
  try {
    await withMainLog(userData, async () => {
      await page.evaluate(() => window.rd.barAction('openPanel'))
      await expect.poll(panelVisible).toBe(true)
      // Alt+F4 is WM_CLOSE to the window with the focus – the panel.
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day – panel')?.close())
      await expect.poll(panelVisible).toBe(false)
      // The quit would be written at once, in the same close.
      expect(await readFile(join(userData, 'logs', 'main.log'), 'utf8')).not.toContain('zamykanie: wyjście z aplikacji')
      expect(await page.evaluate(() => document.title.length > 0)).toBe(true)
    })
  } finally {
    await app.close()
  }
})
