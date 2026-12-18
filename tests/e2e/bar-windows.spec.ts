/**
 * Windows with the real helper (spec „Widget”, D229): the desktop bar lies under a normal window that overlaps it and
 * right above the desktop; the real cursor (SendInput) over every button of the bar – each one records that it was
 * entered – opens no new window and changes no order of windows; the control – an active window with one title
 * attribute – must open a tooltip window, or the check proves nothing. The windows lying over the bar (CI's console)
 * are minimized first, and every point must be the bar's own – or the cursor never reaches it. The bar dragged by its
 * handle with the real mouse follows it and stays where it is let go (E4b.12). A hidden „WorkerW” at the top of the order
 * is no desktop – the bar stays under the windows (G4) – and after „failed” the helper tries again by itself (D341). A
 * line's button clicked with the real cursor (the gap's „Przesuń resztę wcześniej”, D368) writes its change and opens no
 * window, the bar staying where it lay in the order. The bar's „↗” clicked for real brings the main window to the foreground
 * with one click (D564 P12), its „+ Do Skrzynki” the window „Do Skrzynki” on top with the focus (P15) – the bar stays under the
 * other windows. Hidden by its „×” and shown again by the settings (P16), it lies under them too. The row of a block of work stands in
 * one line at 100% and 125% (C4, P17 – with a shot of the bar), and a real „Dalej” with its „Cofnij” (P18) opens no window, nor do the
 * real clicks of „⋯”, „Koszt ▸” and its [+] (D585) – the cost unfolds inside the bar, which stays under the other windows; a chain at the
 * computer (N1, D620) – its line „Dalej: … · Cofnij” and a real „Cofnij” – opens none either.
 */
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication } from '@playwright/test'
import { logicalDayOf, logicalMinuteOf } from '../../src/shared/time/day'
import { runDayAt } from '../helpers/testClock'
import { launch, settledBarBounds, viewPage, withMainLog } from './app'
import { seedAwake } from './seedAwake'
import { background, click, drag, foreground, hover, keys, placeUnder, topMost, topWindows, uncover, windowsAt, type TopWindow } from './win32'

test.skip(process.platform !== 'win32' || process.env.RD_E2E_REAL_HELPER !== '1', 'Windows with the real helper only')

async function barInfo(app: ElectronApplication) {
  return app.evaluate(({ BrowserWindow, screen }) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Regulated Day – pasek')!
    const buf = w.getNativeWindowHandle()
    return { hwnd: buf.readBigUInt64LE(0).toString(), bounds: w.getBounds(), visible: w.isVisible(), pid: process.pid, scale: screen.getDisplayMatching(w.getBounds()).scaleFactor, zoom: w.webContents.getZoomFactor() }
  })
}

const pidWindows = (pid: number) =>
  topWindows()
    .filter((w) => w.pid === pid && w.visible)
    .map((w) => `${w.cls}`)
    .sort()

/** Index of a window in the z-order (0 = the top). */
const zIndex = (list: TopWindow[], hwnd: string) => list.findIndex((w) => w.hwnd === hwnd)

/**
 * Index of the highest desktop window counting for the bar, by the helper's rule (WindowOrder.IsDesktopWindow, Counts):
 * Progman, a WorkerW with the icons, or a WorkerW that shows – visible, not cloaked, with an area – and overlaps the bar.
 * A hidden WorkerW is none (G4), nor an old file dialog holding SHELLDLL_DefView.
 */
function desktopIndex(list: TopWindow[], barHwnd: string): number {
  const bar = list.find((w) => w.hwnd === barHwnd)
  const [l, t, r, b] = bar?.rect ?? [0, 0, 0, 0]
  const overlaps = (x: TopWindow['rect']) => x[0] < r && l < x[2] && x[1] < b && t < x[3]
  const shows = (w: TopWindow) => w.visible && !w.cloaked && w.rect[2] > w.rect[0] && w.rect[3] > w.rect[1]
  return list.findIndex((w) => w.hwnd !== barHwnd && (w.cls === 'Progman' || (w.cls === 'WorkerW' && (w.defView || (shows(w) && overlaps(w.rect))))))
}

/**
 * This computer leads and is settled (its presence says so): the leader's tasks – the automatic actions – wait for a settled computer,
 * at least 3 min after the start and at most 10 min (spec „Kilka komputerów”, `Settle`); the presence is written within 15 s of it.
 */
async function leaderSettled(dataDir: string): Promise<void> {
  const settled = () => {
    try {
      const dir = join(dataDir, '.presence')
      return readdirSync(dir).some((name) => {
        const p = JSON.parse(readFileSync(join(dir, name), 'utf8')) as { computer?: unknown; seenLeader?: unknown; settled?: unknown }
        return p.settled === true && typeof p.computer === 'string' && p.seenLeader === p.computer
      })
    } catch {
      return false
    }
  }
  await expect.poll(settled, { message: 'komputer nie ustalił się jako prowadzący', timeout: 11 * 60_000, intervals: [5_000] }).toBe(true)
}

/** The day's events of the kinds of input, observation, blocks and questions from every computer's log (what a failure shows). */
function dayTrail(dataDir: string, day: string): string {
  try {
    const dir = join(dataDir, 'log', day.slice(0, 4), day)
    const kinds = /^(gap|observe|block|question|day\.create)/
    return readdirSync(dir)
      .flatMap((name) => readFileSync(join(dir, name), 'utf8').split(/\r?\n/))
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter((e) => typeof e.k === 'string' && kinds.test(e.k))
      .map((e) => `${e.k} ${JSON.stringify({ at: e.at, from: e.from, to: e.to, block: e.block, gap: e.gap, rule: e.autoRule ?? e.rule, question: e.question })}`)
      .join('\n')
  } catch (e) {
    return `(log dnia nieczytelny: ${String(e)})`
  }
}

const logOf = (userData: string, name: 'main' | 'helper') => {
  try {
    return readFileSync(join(userData, 'logs', `${name}.log`), 'utf8')
  } catch {
    return ''
  }
}

/** A window over the bar's bounds and 20 DIP around them, shown with activation or without. */
async function windowOverBar(app: ElectronApplication, title: string, active: boolean): Promise<string> {
  const b = (await barInfo(app)).bounds
  return app.evaluate(
    ({ BrowserWindow }, a) => {
      const w = new BrowserWindow({ x: a.b.x - 20, y: a.b.y - 20, width: a.b.width + 40, height: a.b.height + 40, show: false, title: a.title })
      void w.loadURL(`data:text/html,<body style="background:%23333">${a.title}</body>`)
      if (a.active) {
        w.show()
        w.focus()
      } else w.showInactive()
      return w.getNativeWindowHandle().readBigUInt64LE(0).toString()
    },
    { b, title, active }
  )
}

/**
 * The visible windows that moved to the other side of the bar (above ↔ below) between two lists; windows in only one
 * list (the test's own PowerShell consoles come and go) do not count – an absolute index changes with them.
 */
function movedAcross(before: TopWindow[], after: TopWindow[], hwnd: string): string[] {
  const side = (list: TopWindow[]) => {
    const at = zIndex(list, hwnd)
    return new Map(list.flatMap((w, i) => (w.visible && w.hwnd !== hwnd ? [[w.hwnd, i < at] as const] : [])))
  }
  const a = side(before)
  const b = side(after)
  return [...a].filter(([h, above]) => b.has(h) && b.get(h) !== above).map(([h]) => `${h} ${after.find((w) => w.hwnd === h)?.cls ?? ''}`)
}

/**
 * The visible windows the bar came up over between two lists (above it before, below it after) – what D229 forbids. A bar that grows
 * (an unfold, a second line – D673) may come to overlap a window it did not touch before and goes under it: windows moving from
 * below to above the bar are that placement, not a fault (T3252).
 */
function roseOver(before: TopWindow[], after: TopWindow[], hwnd: string): string[] {
  const above = (list: TopWindow[]) => {
    const at = zIndex(list, hwnd)
    return new Map(list.flatMap((w, i) => (w.visible && w.hwnd !== hwnd ? [[w.hwnd, i < at] as const] : [])))
  }
  const a = above(before)
  const b = above(after)
  return [...a].filter(([h, up]) => up && b.get(h) === false).map(([h]) => `${h} ${after.find((w) => w.hwnd === h)?.cls ?? ''}`)
}

test('pasek pulpitu pod oknem, które na niego nachodzi, i tuż nad pulpitem', async () => {
  const { app, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 30_000 }).toBe(true)
      const bar = await barInfo(app)
      // A normal window over the bar (like TradingView maximized): it must lie above the bar.
      const cover = await app.evaluate(({ BrowserWindow }, b) => {
        const w = new BrowserWindow({ x: b.x - 20, y: b.y - 20, width: b.width + 40, height: b.height + 40, show: true, title: 'RD-CI-okno' })
        void w.loadURL('data:text/html,<body style="background:%23333">okno</body>')
        w.focus()
        return w.getNativeWindowHandle().readBigUInt64LE(0).toString()
      }, bar.bounds)
      await new Promise((r) => setTimeout(r, 3000))
      const list = topWindows()
      expect(zIndex(list, cover)).toBeLessThan(zIndex(list, bar.hwnd))
      expect(zIndex(list, bar.hwnd)).toBeLessThan(desktopIndex(list, bar.hwnd))
      expect((await barInfo(app)).visible).toBe(true)
    })
  } finally {
    await app.close()
  }
})

/**
 * G4 (D229): Explorer keeps hidden WorkerW windows, also at the very top of the order; taken for the desktop, one laid
 * the bar over every window (over Edge on full screen in the VM). Here a hidden „WorkerW” stays at the top, a normal
 * window lies over the bar, and a second one is put right under it – the helper lays the bar again, and it stays under
 * both, right above the desktop.
 */
test('pasek pulpitu zostaje pod zwykłym oknem, gdy na szczycie leży ukryte okno klasy WorkerW (G4)', async () => {
  const { app, userData } = await launch()
  let stopWorker = () => {}
  try {
    await withMainLog(userData, async () => {
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 30_000 }).toBe(true)
      const bar = await barInfo(app)
      const probe = await windowOverBar(app, 'RD-CI-pod-paskiem', false)
      const cover = await windowOverBar(app, 'RD-CI-okno', true)
      await expect.poll(() => {
        const l = topWindows()
        return zIndex(l, cover) >= 0 && zIndex(l, cover) < zIndex(l, bar.hwnd)
      }, { timeout: 10_000 }).toBe(true)
      const worker = await background('[RdWin]::HiddenWorkerW(120)')
      stopWorker = worker.stop
      // The case holds only with the hidden WorkerW over the normal window.
      await expect.poll(() => {
        const l = topWindows()
        const i = zIndex(l, worker.first)
        return i >= 0 && l[i]!.cls === 'WorkerW' && !l[i]!.visible && i < zIndex(l, cover)
      }, { timeout: 10_000 }).toBe(true)
      // A window right under the bar: the helper must lay it again – now, with the WorkerW at the top.
      const from = logOf(userData, 'main').length
      placeUnder(probe, bar.hwnd)
      await expect.poll(() => /pasek pulpitu: placing[\s\S]*pasek pulpitu: (confirmed|failed)/.test(logOf(userData, 'main').slice(from)), { timeout: 20_000 }).toBe(true)
      const list = topWindows()
      const names = `kolejność: ${JSON.stringify(list.slice(0, 12).map((w) => `${w.hwnd} ${w.cls}${w.visible ? '' : ' (ukryte)'}`))}; pasek ${bar.hwnd}`
      expect(zIndex(list, worker.first), names).toBeLessThan(zIndex(list, cover))
      expect(zIndex(list, cover), names).toBeLessThan(zIndex(list, bar.hwnd))
      expect(zIndex(list, probe), names).toBeLessThan(zIndex(list, bar.hwnd))
      expect(zIndex(list, bar.hwnd), names).toBeLessThan(desktopIndex(list, bar.hwnd))
      expect((await barInfo(app)).visible).toBe(true)
    })
  } finally {
    stopWorker()
    await app.close()
  }
})

/**
 * D341: after „nie udało się położyć pod oknami” the helper tries again by itself every 5 min – here every 3 s
 * (RD_TEST_BAR_RETRY_MS). Another program keeps its window right under the bar until the bar hides; then that window
 * stays there and nothing else happens – only the retry by itself lays the bar under it again and shows it.
 */
test('pasek pulpitu po „nie udało się położyć pod oknami” sam ponawia co 5 min i wraca pod okna (D341)', async () => {
  const { app, userData } = await launch({ env: { RD_TEST_BAR_RETRY_MS: '3000' } })
  let stopFight = () => {}
  try {
    await withMainLog(userData, async () => {
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 30_000 }).toBe(true)
      const bar = await barInfo(app)
      const probe = await windowOverBar(app, 'RD-CI-pod-paskiem', false)
      const fight = await background(`[RdWin]::KeepUnder(${probe}, ${bar.hwnd}, 120)`)
      stopFight = fight.stop
      await expect.poll(() => logOf(userData, 'main'), { timeout: 30_000 }).toContain('pasek pulpitu: failed')
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 10_000 }).toBe(false)
      fight.stop()
      // Only a retry after the fight counts: one during it would prove nothing.
      const from = logOf(userData, 'helper').length
      // What holds it, in the helper's log: the top windows, without their titles (logs go into reports, D279).
      expect(logOf(userData, 'helper')).toMatch(/pasek: \d+ górnych okien \(pasek #\d+, najwyższe okno pulpitu #\d+ /)
      expect(logOf(userData, 'helper')).not.toContain('RD-CI-pod-paskiem')
      placeUnder(probe, bar.hwnd)
      await expect.poll(() => logOf(userData, 'helper').slice(from), { timeout: 30_000 }).toContain('pasek: ponowna próba (co 5 min)')
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 15_000 }).toBe(true)
      // Shown, it may stand over the window for a moment, until the next check of the second lays it again.
      await expect.poll(() => {
        const l = topWindows()
        return zIndex(l, probe) < zIndex(l, bar.hwnd) && zIndex(l, bar.hwnd) < desktopIndex(l, bar.hwnd)
      }, { timeout: 10_000 }).toBe(true)
    })
  } finally {
    stopFight()
    await app.close()
  }
})

test('„Zawsze na wierzchu”: pasek znika, gdy okno na pierwszym planie przechodzi na pełny ekran w miejscu (film w przeglądarce, E4b.9), i wraca po nim', async () => {
  const { app, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      const barPage = await viewPage(app, 'bar')
      await barPage.evaluate(() => window.rd.setPrefs({ onTop: 'bar' }))
      // The main window is in front after the start: the bar „na wierzchu” steps aside (D302) until the film's window is.
      const bar = await barInfo(app)
      const k = bar.scale
      // A normal window (the browser with the film), made the foreground by a real click away from the bar.
      const film = await app.evaluate(({ BrowserWindow }) => {
        const w = new BrowserWindow({ x: 60, y: 60, width: 640, height: 400, show: true, title: 'RD-CI-film' })
        void w.loadURL('data:text/html,<title>RD-CI-film</title><body style="background:%23000;color:%23fff">film</body>')
        ;(globalThis as unknown as { rdFilm: typeof w }).rdFilm = w
        return { ...w.getBounds(), hwnd: w.getNativeWindowHandle().readBigUInt64LE(0).toString() }
      })
      uncover(film.hwnd)
      const middle: [number, number] = [(film.x + film.width / 2) * k, (film.y + film.height / 2) * k]
      await expect.poll(() => windowsAt([middle])[0], { timeout: 10_000 }).toBe(film.hwnd)
      click(...middle)
      await expect.poll(() => foreground(), { timeout: 10_000 }).toBe(film.hwnd)
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 10_000 }).toBe(true)
      // Its full screen in place: no change of the foreground window, the bar hides within the helper's check.
      await app.evaluate(() => (globalThis as unknown as { rdFilm: Electron.BrowserWindow }).rdFilm.setFullScreen(true))
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 10_000 }).toBe(false)
      expect(foreground()).toBe(film.hwnd)
      await app.evaluate(() => (globalThis as unknown as { rdFilm: Electron.BrowserWindow }).rdFilm.setFullScreen(false))
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 10_000 }).toBe(true)
    })
  } finally {
    await app.close()
  }
})

test('„Zawsze na wierzchu”: pasek pulpitu chowa się, gdy okno główne (z tym samym paskiem u góry) jest na pierwszym planie (D302)', async () => {
  const { app, page, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      await page.evaluate(() => window.rd.setPrefs({ onTop: 'bar' }))
      const k = (await barInfo(app)).scale
      // Another window, small, over the main window's top left part.
      const other = await app.evaluate(({ BrowserWindow }) => {
        const w = new BrowserWindow({ x: 60, y: 60, width: 300, height: 200, show: true, title: 'RD-CI-inne' })
        void w.loadURL('data:text/html,<title>RD-CI-inne</title><body style="background:%23333">inne</body>')
        ;(globalThis as unknown as { rdOther: typeof w }).rdOther = w
        return { ...w.getBounds(), hwnd: w.getNativeWindowHandle().readBigUInt64LE(0).toString() }
      })
      const main = await (await app.browserWindow(page)).evaluate((w) => ({ ...w.getBounds(), hwnd: w.getNativeWindowHandle().readBigUInt64LE(0).toString() }))
      // A real click in a window makes it the foreground (focus() from a test may be refused by Windows).
      const activate = async (w: { x: number; y: number; width: number; height: number; hwnd: string }, at: [number, number]) => {
        uncover(w.hwnd)
        await expect.poll(() => windowsAt([at])[0], { timeout: 10_000 }).toBe(w.hwnd)
        click(...at)
        await expect.poll(() => foreground(), { timeout: 10_000 }).toBe(w.hwnd)
      }
      await activate(other, [(other.x + other.width / 2) * k, (other.y + other.height / 2) * k])
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 10_000 }).toBe(true)
      // The main window's empty right bottom part (no button there); the other window is minimized as covering it.
      await activate(main, [(main.x + main.width - 30) * k, (main.y + main.height - 30) * k])
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 10_000 }).toBe(false)
      await app.evaluate(() => (globalThis as unknown as { rdOther: Electron.BrowserWindow }).rdOther.restore())
      await activate(other, [(other.x + other.width / 2) * k, (other.y + other.height / 2) * k])
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 10_000 }).toBe(true)
    })
  } finally {
    await app.close()
  }
})

test('kursor nad każdym przyciskiem paska nie otwiera okna i nie zmienia kolejności; próba kontrolna z title daje okno', async () => {
  test.setTimeout(180_000)
  // A data folder and a block running: the bar's own buttons stand (without a folder it has one line, D327).
  const { app, page: main, userData } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 30_000 }).toBe(true)
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
      await main.evaluate(() => window.rd.timer({ a: 'startNew', block: 'e2e-hover', categoryId: 'inne', durationMin: 60 }))
      const page = await viewPage(app, 'bar')
      await expect(page.getByTestId('bar-next')).toBeVisible({ timeout: 30_000 })
      await settledBarBounds(app)
      const bar = await barInfo(app)
      const covers = uncover(bar.hwnd)
      await new Promise((r) => setTimeout(r, 1000))
      const before = pidWindows(bar.pid)
      const orderBefore = topWindows()
      // The visible buttons (folded ones have no box), each recording that the real cursor entered it.
      const rects = await page.evaluate(() => {
        const w = window as unknown as { rdEntered: Set<number> }
        w.rdEntered = new Set()
        const shown = [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0 && b.getBoundingClientRect().height > 0)
        shown.forEach((b, i) => b.addEventListener('pointerenter', () => w.rdEntered.add(i)))
        return shown.map((b) => b.getBoundingClientRect()).map((r) => [r.x + r.width / 2, r.y + r.height / 2])
      })
      // At least Dalej, Pauza and Przedłuż (the night's quiet keeps only Dalej, Przedłuż, Koniec pracy and what runs).
      expect(rects.length).toBeGreaterThan(2)
      const k = bar.scale
      const points = rects.map(([x, y]) => [(bar.bounds.x + x! * bar.zoom) * k, (bar.bounds.y + y! * bar.zoom) * k] as [number, number])
      const atPoints = windowsAt(points)
      expect(atPoints.filter((h) => h !== bar.hwnd), `punkty paska zasłonięte (${covers.join(', ') || 'nic nie zminimalizowano'}): ${JSON.stringify(topWindows().filter((w) => atPoints.includes(w.hwnd) && w.hwnd !== bar.hwnd).map((w) => w.cls))}`).toEqual([])
      hover(points, 1200)
      expect(await page.evaluate(() => (window as unknown as { rdEntered: Set<number> }).rdEntered.size), 'kursor nie doszedł do każdego przycisku').toBe(rects.length)
      expect(pidWindows(bar.pid)).toEqual(before)
      const orderAfter = topWindows()
      expect(movedAcross(orderBefore, orderAfter, bar.hwnd)).toEqual([])
      expect(zIndex(orderAfter, bar.hwnd)).toBeLessThan(desktopIndex(orderAfter, bar.hwnd))
      // The control: one title attribute must open a tooltip window, or counting the windows proves nothing. Chromium
      // shows a page's tooltip only in the active window, so the control is activated by a real click beside its button
      // (the bar is never active – no tooltip shows there, and no other popup may).
      const probe = await app.evaluate(({ BrowserWindow }) => {
        const w = new BrowserWindow({ x: 300, y: 300, width: 300, height: 120, show: false, frame: false, title: 'RD-CI-kontrola' })
        void w.loadURL('data:text/html,<body style="margin:0"><button title="podpowiedź kontrolna" style="width:150px;height:120px" onpointerenter="window.entered=true">x</button></body>')
        w.show()
        ;(globalThis as unknown as { rdControl: typeof w }).rdControl = w
        return { ...w.getBounds(), hwnd: w.getNativeWindowHandle().readBigUInt64LE(0).toString() }
      })
      const control = <T,>(js: string) => app.evaluate((_e, code) => (globalThis as unknown as { rdControl: Electron.BrowserWindow }).rdControl.webContents.executeJavaScript(code), js) as Promise<T>
      await expect.poll(() => control<boolean>('document.readyState === "complete"'), { timeout: 10_000 }).toBe(true)
      const probeCovers = uncover(probe.hwnd)
      await new Promise((r) => setTimeout(r, 1000))
      const probePoints: Array<[number, number]> = [
        [(probe.x + 225) * k, (probe.y + 60) * k],
        [(probe.x + 75) * k, (probe.y + 60) * k]
      ]
      expect(windowsAt(probePoints), `okno kontrolne zasłonięte (${probeCovers.join(', ') || 'nic nie zminimalizowano'})`).toEqual([probe.hwnd, probe.hwnd])
      click(...probePoints[0]!)
      const probeBefore = pidWindows(bar.pid)
      hover(
        [
          [(probe.x + 75) * k, (probe.y + 60) * k],
          [(probe.x + 80) * k, (probe.y + 62) * k]
        ],
        2500
      )
      expect(await control<boolean>('window.entered === true'), 'kursor nie doszedł do przycisku kontrolnego').toBe(true)
      expect(pidWindows(bar.pid).length, `kontrola: ${JSON.stringify(pidWindows(bar.pid))}`).toBeGreaterThan(probeBefore.length)
    })
  } finally {
    await app.close()
  }
})

/**
 * The bar dragged by its handle with the real mouse (E4b.12): it follows the cursor and stays where it is let go. With
 * „Zawsze na wierzchu” the main window steps aside first (D302 – the bar hides while it is in front): another window is
 * made the foreground by a real click, as on a desktop with TradingView in front.
 */
async function dragByHandle(onTop: boolean, approach = false): Promise<void> {
  const { app, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 30_000 }).toBe(true)
      const page = await viewPage(app, 'bar')
      if (onTop) {
        await page.evaluate(() => window.rd.setPrefs({ onTop: 'bar' }))
        const other = await app.evaluate(({ BrowserWindow }) => {
          const w = new BrowserWindow({ x: 60, y: 60, width: 400, height: 260, show: true, title: 'RD-CI-inne' })
          void w.loadURL('data:text/html,<title>RD-CI-inne</title><body style="background:%23333">inne</body>')
          return { ...w.getBounds(), hwnd: w.getNativeWindowHandle().readBigUInt64LE(0).toString() }
        })
        const k0 = (await barInfo(app)).scale
        const middle: [number, number] = [(other.x + other.width / 2) * k0, (other.y + other.height / 2) * k0]
        uncover(other.hwnd)
        await expect.poll(() => windowsAt([middle])[0], { timeout: 10_000 }).toBe(other.hwnd)
        click(...middle)
        await expect.poll(() => foreground(), { timeout: 10_000 }).toBe(other.hwnd)
        await expect.poll(async () => (await barInfo(app)).visible, { timeout: 10_000 }).toBe(true)
      }
      const bar = await barInfo(app)
      const covers = uncover(bar.hwnd)
      await new Promise((r) => setTimeout(r, 1000))
      // What the handle hears of the pointer and what the main process gets – the cause when the bar stays put.
      await app.evaluate(({ ipcMain }) => {
        const g = globalThis as unknown as { rdDrag: string[] }
        g.rdDrag = []
        ipcMain.on('rd:barDrag', (_e, phase: string, why?: string) => g.rdDrag.push(why ? `${phase}(${why})` : phase))
      })
      const grip = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="bar-drag"]')!
        const w = window as unknown as { rdGrip: string[] }
        w.rdGrip = []
        let moves = 0
        for (const t of ['pointerdown', 'gotpointercapture', 'lostpointercapture', 'pointerup', 'pointercancel']) el.addEventListener(t, () => w.rdGrip.push(t))
        el.addEventListener('pointermove', () => void (moves++ % 4 === 0 && w.rdGrip.push('pointermove')))
        const r = el.getBoundingClientRect()
        return [r.x + r.width / 2, r.y + r.height / 2]
      })
      const k = bar.scale
      const from: [number, number] = [(bar.bounds.x + grip[0]! * bar.zoom) * k, (bar.bounds.y + grip[1]! * bar.zoom) * k]
      expect(windowsAt([from]), `uchwyt zasłonięty (${covers.join(', ') || 'nic nie zminimalizowano'})`).toEqual([bar.hwnd])
      // As a hand does it (T1500): the cursor comes onto the handle from the bar's middle and stays a moment – on your
      // computer the press after such a way never reached the page.
      if (approach) hover([[from[0] + 80 * k, from[1]], [from[0] + 40 * k, from[1]], [from[0] + 10 * k, from[1]], from], 60)
      // Up by 120 DIP – into the work area (the bar stands at its bottom at the start).
      drag(from, [from[0], from[1] - 120 * k])
      const heard = async () => `uchwyt: ${(await page.evaluate(() => (window as unknown as { rdGrip: string[] }).rdGrip)).join(' ')}; proces główny: ${(await app.evaluate(() => (globalThis as unknown as { rdDrag: string[] }).rdDrag)).join(' ')}`
      await expect.poll(async () => (await barInfo(app)).bounds.y, { timeout: 5_000, message: await heard() }).toBeLessThan(bar.bounds.y - 100)
      // Let go there, it stays: the place is saved (the mock-up's bar comes from it).
      const moved = (await barInfo(app)).bounds
      expect(Math.abs(moved.x - bar.bounds.x), await heard()).toBeLessThanOrEqual(4)
      await expect.poll(async () => (await page.evaluate(() => window.rd.barScreens())).bar.bounds.y, { timeout: 5_000 }).toBe(moved.y)
      // The trace in main.log (what a drag on your computer tells, E4b.12): grabbed, let go with the button's release.
      const log = () => readFileSync(join(userData, 'logs', 'main.log'), 'utf8')
      await expect.poll(log, { timeout: 5_000 }).toContain('pasek: chwycony za uchwyt')
      // Let go: heard by the page – or, when it never heard the press, said by the helper (T1500).
      await expect.poll(log, { timeout: 5_000 }).toMatch(/pasek: puszczony \((up|pomocnik)\) po \d+ ruchach/)
    })
  } finally {
    await app.close()
  }
}

test('luka na pasku pulpitu (D368): prawdziwe kliknięcie „Przesuń resztę wcześniej” zapisuje nowe godziny – bez nowego okna, pasek dalej pod oknami', async () => {
  test.setTimeout(120_000)
  // Today without the night's quiet (`seedAwake`), „c” of yours an hour and a half from now; the app's clock at 15:00 of the logical day (ZT1) – the
  // block never reaches past 04:00, whatever the hour CI runs at.
  const now = runDayAt()
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  const planned = Math.ceil((nowMin + 90) / 5) * 5
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-gap-bar-'))
  const { dayFile } = seedAwake(dataDir, [{ id: 'c', categoryId: 'inne', startMin: planned, durationMin: 60, fixed: false, origin: 'user' }], { at: now })
  const startOfC = () => (JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string; startMin: number }> }).blocks.find((b) => b.id === 'c')!.startMin
  const { app, page: main, userData } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 30_000 }).toBe(true)
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
      // A block of an hour begun now and finished at once: about an hour freed – the gap before „c”.
      await main.evaluate(() => window.rd.timer({ a: 'startNew', block: 'e2e-gap', categoryId: 'inne', durationMin: 60 }))
      await main.evaluate(() => window.rd.timer({ a: 'finish', block: 'e2e-gap' }))
      const page = await viewPage(app, 'bar')
      // The gap's line in the view; the day's own lines before it (the morning's questions …) may put it in „⋯” – two fit.
      await expect.poll(async () => (await main.evaluate(async () => (await window.rd.widget()).lines.map((l) => l.id))).some((id) => id.startsWith('gap:')), { timeout: 30_000 }).toBe(true)
      const gapLine = page.locator('[data-testid^="bar-line-gap:"]')
      if (!(await gapLine.count())) await page.getByTestId('bar-group-more').click()
      await expect(gapLine).toContainText('Luka', { timeout: 30_000 })
      const close = page.getByTestId('bar-act-gap-close')
      await expect(close).toBeVisible()
      await settledBarBounds(app)
      const bar = await barInfo(app)
      const covers = uncover(bar.hwnd)
      const r = (await close.boundingBox())!
      const k = bar.scale
      const point: [number, number] = [(bar.bounds.x + (r.x + r.width / 2) * bar.zoom) * k, (bar.bounds.y + (r.y + r.height / 2) * bar.zoom) * k]
      // The windows minimized by `uncover` are gone from the point once their animation ends – waited for, no fixed delay.
      await expect.poll(() => windowsAt([point]), { message: `przycisk paska zasłonięty (${covers.join(', ') || 'nic nie zminimalizowano'})`, timeout: 10_000 }).toEqual([bar.hwnd])
      const before = pidWindows(bar.pid)
      const orderBefore = topWindows()
      click(...point)
      await expect.poll(startOfC, { timeout: 15_000 }).toBeLessThan(planned)
      // „Przesunięto 1 blok · Cofnij” – in the view (in the bar or in „⋯”).
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).lines.find((l) => l.id === 'moved:push')?.text ?? null)).toBe('Przesunięto 1 blok')
      expect(pidWindows(bar.pid)).toEqual(before)
      const orderAfter = topWindows()
      expect(movedAcross(orderBefore, orderAfter, bar.hwnd)).toEqual([])
      expect(zIndex(orderAfter, bar.hwnd)).toBeLessThan(desktopIndex(orderAfter, bar.hwnd))
    })
  } finally {
    await app.close()
  }
})

test('pasek pulpitu przeciągnięty za uchwyt prawdziwą myszą idzie za kursorem i zostaje tam, gdzie go puszczono (E4b.12)', () => dragByHandle(false))

test('„Zawsze na wierzchu”: pasek przeciągnięty za uchwyt prawdziwą myszą, gdy na pierwszym planie jest inne okno (E4b.12)', () => dragByHandle(true))

test('pasek przeciągnięty prawdziwą myszą, gdy kursor wjeżdża na uchwyt z paska (E4b.12, T1500)', () => dragByHandle(false, true))

/** The point on the screen (physical px) of a control of the desktop bar, by its test id. */
async function barPoint(app: ElectronApplication, id: string): Promise<[number, number]> {
  const page = await viewPage(app, 'bar')
  const r = (await page.getByTestId(id).boundingBox())!
  const bar = await barInfo(app)
  const k = bar.scale
  return [(bar.bounds.x + (r.x + r.width / 2) * bar.zoom) * k, (bar.bounds.y + (r.y + r.height / 2) * bar.zoom) * k]
}

test('„↗” i „+ Do Skrzynki” paska pulpitu prawdziwym kliknięciem: okno główne na pierwszym planie, okienko „Do Skrzynki” na wierzchu z fokusem – pasek dalej pod oknami (D564 P12, P15)', async () => {
  test.setTimeout(120_000)
  const { app, page: main, userData } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 30_000 }).toBe(true)
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
      const win = await app.browserWindow(main)
      const mainHwnd = await win.evaluate((w) => w.getNativeWindowHandle().readBigUInt64LE(0).toString())
      // The main window into the tray: only the bar's „↗” can bring it now.
      await win.evaluate((w) => w.hide())
      await settledBarBounds(app)
      const bar = await barInfo(app)
      const covers = uncover(bar.hwnd)
      const open = await barPoint(app, 'bar-open-main')
      await expect.poll(() => windowsAt([open]), { message: `„↗” zasłonięty (${covers.join(', ') || 'nic nie zminimalizowano'})`, timeout: 10_000 }).toEqual([bar.hwnd])
      click(...open)
      await expect.poll(() => foreground(), { timeout: 10_000 }).toBe(mainHwnd)
      let order = topWindows()
      expect(zIndex(order, bar.hwnd)).toBeLessThan(desktopIndex(order, bar.hwnd))

      // „+ Do Skrzynki”: the window „Do Skrzynki” as by its shortcut.
      const quickHwnd = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day – Do Skrzynki')!.getNativeWindowHandle().readBigUInt64LE(0).toString())
      // The main window over the bar now: into the tray again, the bar's point free.
      await win.evaluate((w) => w.hide())
      uncover(bar.hwnd)
      const plus = await barPoint(app, 'bar-quick')
      await expect.poll(() => windowsAt([plus]), { timeout: 10_000 }).toEqual([bar.hwnd])
      click(...plus)
      await expect.poll(() => foreground(), { timeout: 10_000 }).toBe(quickHwnd)
      expect(topMost(quickHwnd)).toBe(true)
      expect(readFileSync(join(userData, 'logs', 'main.log'), 'utf8')).toContain('okienko „Do Skrzynki” otwarte przyciskiem „+ Do Skrzynki” paska pulpitu')
      keys(['1B'])
      await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day – Do Skrzynki')!.isVisible())).toBe(false)
      expect(topMost(quickHwnd)).toBe(false)
      order = topWindows()
      expect(zIndex(order, bar.hwnd)).toBeLessThan(desktopIndex(order, bar.hwnd))
    })
  } finally {
    await app.close()
  }
})


/**
 * UX11 (D564 P16): the bar hidden by its „×” and shown again by the settings – the switch turned on (it already was) and its
 * place chosen in the mock-up (the same place) – is laid by the helper as at every showing: under the window that overlaps it,
 * right above the desktop.
 */
test('pasek schowany „×” pokazany z ustawień (przełącznik, miejsce paska) leży pod oknem, które na niego nachodzi, i nad pulpitem (D564 P16)', async () => {
  const { app, page, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 30_000 }).toBe(true)
      await settledBarBounds(app)
      const bar = await barInfo(app)
      const cover = await windowOverBar(app, 'RD-CI-okno', true)
      const barPage = await viewPage(app, 'bar')
      const screens = await page.evaluate(() => window.rd.barScreens())
      for (const how of ['switch', 'place'] as const) {
        await barPage.getByTestId('bar-close').click()
        await expect.poll(async () => (await barInfo(app)).visible).toBe(false)
        if (how === 'switch') await page.evaluate(() => window.rd.setPrefs({ desktopBar: true }))
        else await page.evaluate((s) => window.rd.placeBar(s.bar.display, s.bar.spot ?? 'bottom-left'), screens)
        await expect.poll(async () => (await barInfo(app)).visible, { message: how, timeout: 30_000 }).toBe(true)
        // Shown, it may stand over the window for a moment, until the next check of the second lays it again.
        await expect
          .poll(() => {
            const l = topWindows()
            return zIndex(l, cover) < zIndex(l, bar.hwnd) && zIndex(l, bar.hwnd) < desktopIndex(l, bar.hwnd)
          }, { message: how, timeout: 10_000 })
          .toBe(true)
      }
      expect(logOf(userData, 'main')).toContain('pasek pulpitu pokazany ponownie po „×” – włączony w ustawieniach')
      expect(logOf(userData, 'main')).toContain('pasek pulpitu pokazany ponownie po „×” – miejsce wybrane w ustawieniach')
    })
  } finally {
    await app.close()
  }
})

/**
 * The row of the desktop bar at 100% and at 125% (a scale forced on the app – the text is drawn at it as on such a screen): with one name
 * („Start: <nazwa>”, nothing in front) one line (C4, D564 P17); a block of work – „Dalej: <nazwa>”, Pauza, Przedłuż,
 * „Skończyłem: <nazwa>” (D666), „+ Do Skrzynki” and „⋯” (D960: „Koniec pracy” in „⋯”) – may go on in a second line, both names whole (D673, it replaces that part of P17), and the
 * bar grows to it (its height from the content – nothing cut). The shot of the bar is attached to the report of the run.
 */
test('wiersz paska pulpitu przy 100 % i 125 %: jedna nazwa – jedna linia; „Dalej: <nazwa>” i „Skończyłem: <nazwa>” – najwyżej dwie, nazwy całe – zrzut paska (C4, D564 P17, D673)', async () => {
  test.setTimeout(180_000)
  // The app's clock at 15:00 of the logical day (ZT1): the next block an hour later fits before 04:00, whatever the hour CI runs at.
  const now = runDayAt()
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  for (const scale of [1, 1.25]) {
    const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-bar-row-'))
    const planned = Math.ceil((nowMin + 70) / 5) * 5
    seedAwake(dataDir, [{ id: 'n', categoryId: 'inne', name: 'Przegląd tygodnia i planowanie kolejnych dni', startMin: planned, durationMin: 60, fixed: false, origin: 'user' }], { at: now })
    const { app, page: main, userData } = await launch({ env: { RD_DATA_DIR: dataDir }, now, args: scale === 1 ? [] : [`--force-device-scale-factor=${scale}`] })
    try {
      await withMainLog(userData, async () => {
        await expect.poll(async () => (await barInfo(app)).visible, { timeout: 30_000 }).toBe(true)
        await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
        const page = await viewPage(app, 'bar')
        const rowOf = () =>
          page.getByTestId('bar-buttons').evaluate((el) =>
            [...el.querySelectorAll('button')].map((b) => ({ id: b.getAttribute('data-testid'), top: Math.round(b.getBoundingClientRect().top), right: Math.round(b.getBoundingClientRect().right) }))
          )
        // One name in the row (nothing in front): one line.
        await expect(page.getByTestId('bar-start')).toContainText('Start: Przegląd', { timeout: 30_000 })
        await settledBarBounds(app)
        const one = await rowOf()
        expect(new Set(one.map((b) => b.top)).size, `wiersz w kilku liniach: ${JSON.stringify(one)}`).toBe(1)
        await main.evaluate(() => window.rd.timer({ a: 'startNew', block: 'e2e-row', categoryId: 'inne', durationMin: 30 }))
        await expect(page.getByTestId('bar-next')).toContainText('Dalej: Przegląd', { timeout: 30_000 })
        await expect(page.getByTestId('bar-finished')).toContainText('Skończyłem: Inne obowiązki', { timeout: 30_000 })
        await settledBarBounds(app)
        expect((await barInfo(app)).scale).toBeCloseTo(scale, 2)
        const row = await rowOf()
        const shot = await page.screenshot()
        await test.info().attach(`pasek-pulpitu-${scale * 100}.png`, { body: shot, contentType: 'image/png' })
        if (process.env.RD_E2E_SHOTS) writeFileSync(join(process.env.RD_E2E_SHOTS, `ux12-pasek-${scale * 100}.png`), shot)
        // D960: „Koniec pracy” is no longer in the row – „Kończę pracę na dziś” waits in „⋯”; D1040 (T5947): „Zaparkuj” after „Pauza”.
        expect(row.map((b) => b.id)).toEqual(['bar-next', 'bar-pause', 'bar-park', 'bar-extend', 'bar-finished', 'bar-quick', 'bar-group-more'])
        // D673: at most two lines, both names whole (not cut), the bar's window as high as its content (the second line not cut off).
        expect(new Set(row.map((b) => b.top)).size, `wiersz w więcej niż dwóch liniach: ${JSON.stringify(row)}`).toBeLessThanOrEqual(2)
        for (const id of ['bar-next', 'bar-finished']) {
          const whole = await page.getByTestId(id).evaluate((b) => {
            const s = b.querySelector('span')!
            return s.scrollWidth <= s.clientWidth + 1
          })
          expect(whole, id).toBe(true)
        }
        expect(await page.getByTestId('bar-buttons').evaluate((el) => el.getBoundingClientRect().bottom <= window.innerHeight + 1)).toBe(true)
        // Within the content (the strip of „↗” and „×” stays free): every button ends left of it.
        const corner = await page.getByTestId('bar-corner').evaluate((el) => el.getBoundingClientRect().left)
        for (const b of row) expect(b.right, b.id ?? '').toBeLessThanOrEqual(Math.round(corner))
      })
    } finally {
      await app.close()
    }
  }
})

/**
 * „Dalej” clicked for real on the desktop bar (D564 P18, B7): „Skończono: … · Cofnij” stands in the bar, and its „Cofnij” clicked for
 * real within its 10 s brings the block back – no new window, the bar still under the other windows.
 */
test('„Dalej” i „Cofnij” paska pulpitu prawdziwym kliknięciem: linia „Skończono: … · Cofnij”, blok wraca – bez nowego okna, pasek dalej pod oknami (D564 P18)', async () => {
  test.setTimeout(120_000)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-bar-undo-'))
  seedAwake(dataDir, [])
  const { app, page: main, userData } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 30_000 }).toBe(true)
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
      await main.evaluate(() => window.rd.timer({ a: 'startNew', block: 'e2e-undo', categoryId: 'inne', durationMin: 60 }))
      const page = await viewPage(app, 'bar')
      await expect(page.getByTestId('bar-next')).toBeVisible({ timeout: 30_000 })
      await settledBarBounds(app)
      const bar = await barInfo(app)
      const covers = uncover(bar.hwnd)
      const next = await barPoint(app, 'bar-next')
      await expect.poll(() => windowsAt([next]), { message: `„Dalej” zasłonięte (${covers.join(', ') || 'nic nie zminimalizowano'})`, timeout: 10_000 }).toEqual([bar.hwnd])
      const before = pidWindows(bar.pid)
      const orderBefore = topWindows()
      click(...next)
      await expect(page.locator('[data-testid^="bar-line-clickUndo:next:"]')).toContainText('Skończono: Inne obowiązki', { timeout: 5_000 })
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).block)).toBeNull()
      // The bar grew by the line: its new place first, then the real click on „Cofnij” (well within its 10 s).
      await settledBarBounds(app)
      const undo = await barPoint(app, 'bar-act-clickUndo-undo')
      await expect.poll(() => windowsAt([undo]), { timeout: 5_000 }).toEqual([bar.hwnd])
      click(...undo)
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).block?.name ?? null), { timeout: 5_000 }).toBe('Inne obowiązki')
      await expect(page.locator('[data-testid^="bar-line-clickUndo:next:"]')).toHaveCount(0)
      expect(pidWindows(bar.pid)).toEqual(before)
      const orderAfter = topWindows()
      expect(movedAcross(orderBefore, orderAfter, bar.hwnd)).toEqual([])
      expect(zIndex(orderAfter, bar.hwnd)).toBeLessThan(desktopIndex(orderAfter, bar.hwnd))
    })
  } finally {
    await app.close()
  }
})

/**
 * „Koszt ▸” of the desktop bar (D585, N12) clicked for real: „⋯”, „Koszt ▸” and [+] of the head – the unfolded cost stays inside the bar
 * (no new window, nothing takes the focus), the bar under the window that overlaps it and right above the desktop (D229); the click is a
 * `block.cost` – the view's cost of the head one more.
 */
test('„Koszt ▸” paska pulpitu prawdziwym kliknięciem: rozwinięcie w pasku, [+] zapisuje koszt od teraz – bez nowego okna, pasek dalej pod oknami (D585)', async () => {
  test.setTimeout(120_000)
  // The cost of a block of a day gone by is never changed (T2509): the app's clock at 15:00 of the logical day (ZT1), far from its end at 04:00.
  const now = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-bar-cost-real-'))
  seedAwake(dataDir, [], { at: now })
  const { app, page: main, userData } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 30_000 }).toBe(true)
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
      await main.evaluate(() => window.rd.timer({ a: 'startNew', block: 'e2e-cost', categoryId: 'inne', durationMin: 60 }))
      const head = () => main.evaluate(async () => (await window.rd.widget()).cost?.costs.head ?? null)
      // D697 p.3: the built-in „Inne” costs 3 for the whole block (1 an hour × 3 × 1 h).
      await expect.poll(head, { timeout: 30_000 }).toBe(3)
      const page = await viewPage(app, 'bar')
      await expect(page.getByTestId('bar-group-more')).toBeVisible({ timeout: 30_000 })
      await settledBarBounds(app)
      const bar = await barInfo(app)
      const covers = uncover(bar.hwnd)
      const before = pidWindows(bar.pid)
      const orderBefore = topWindows()
      const more = await barPoint(app, 'bar-group-more')
      await expect.poll(() => windowsAt([more]), { message: `„⋯” zasłonięte (${covers.join(', ') || 'nic nie zminimalizowano'})`, timeout: 10_000 }).toEqual([bar.hwnd])
      click(...more)
      await expect(page.getByTestId('bar-group-cost')).toBeVisible({ timeout: 5_000 })
      // The bar grew by the unfold: its new place first, then each real click.
      await settledBarBounds(app)
      const open = await barPoint(app, 'bar-group-cost')
      await expect.poll(() => windowsAt([open]), { timeout: 5_000 }).toEqual([bar.hwnd])
      click(...open)
      await expect(page.getByTestId('bar-cost-title')).toHaveText('Koszt bloku: Inne obowiązki', { timeout: 5_000 })
      await settledBarBounds(app)
      const plus = await barPoint(app, 'bar-cost-head-plus')
      await expect.poll(() => windowsAt([plus]), { timeout: 5_000 }).toEqual([bar.hwnd])
      click(...plus)
      await expect.poll(head, { timeout: 10_000 }).toBe(4)
      await expect(page.getByTestId('bar-cost-head-value')).toHaveText('4')
      expect(pidWindows(bar.pid)).toEqual(before)
      const orderAfter = topWindows()
      // The unfolded bar (two lines since D673) may now overlap a window and go under it (T3252): only a rise over a window counts.
      expect(roseOver(orderBefore, orderAfter, bar.hwnd)).toEqual([])
      expect(zIndex(orderAfter, bar.hwnd)).toBeLessThan(desktopIndex(orderAfter, bar.hwnd))
      // A window over the unfolded bar lies above it (the bar never comes up over it).
      const cover = await windowOverBar(app, 'RD-CI-okno-koszt', true)
      await expect
        .poll(() => {
          const l = topWindows()
          return zIndex(l, cover) < zIndex(l, bar.hwnd) && zIndex(l, bar.hwnd) < desktopIndex(l, bar.hwnd)
        }, { timeout: 10_000 })
        .toBe(true)
    })
  } finally {
    await app.close()
  }
})

/**
 * „Bloki przy komputerze jednym ciągiem” (N1, D620): a block at the computer reaching its end while the real cursor moved over the bar
 * (SendInput – input in the last 2 min, no click) ends there and the next one begins by itself; the desktop bar says „Dalej: <nazwa> ·
 * Cofnij” for 10 s, and its „Cofnij” clicked for real brings the first block back – no new window, the bar still under the other windows
 * (D229). Only the leader writes the chain, once settled (at least 3 min after the start): the block begins after that.
 */
test('ciąg przy komputerze na pasku pulpitu: „Dalej: Raport · Cofnij” o końcu bloku, prawdziwe „Cofnij” przywraca blok – bez nowego okna, pasek dalej pod oknami (N1, D620)', async () => {
  // The settling first (3–10 min), then the block of one minute and its chain.
  test.setTimeout(15 * 60_000)
  // A whole minute (T2979): a day's file with a fractional `startMin` has no such block – the plan was empty, the block begun now the
  // day's last work („Dalej?” with „Koniec pracy”), no next one to chain to (rounds 2–5 of PR #113).
  // The app's clock at 15:00 of the logical day (ZT1): the work an hour later fits before 04:00, whatever the hour CI runs at.
  const now = runDayAt()
  const nowMin = Math.floor(logicalMinuteOf(logicalDayOf(now), now))
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-desk-chain-'))
  // The next block at the computer by its own hour 5 min from now – about when the block begun once settled ends; one due earlier (a
  // longer settling) begins by the chain as well (a project – no cost after the boundary); work an hour later, so the block begun is no
  // last work block (its „Dalej?” would have „Koniec pracy”).
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'e2e-next', categoryId: 'projekty', name: 'Raport', startMin: nowMin + 5, durationMin: 30, fixed: false, origin: 'user' },
      { id: 'e2e-later', categoryId: 'inne', startMin: nowMin + 60, durationMin: 30, fixed: false, origin: 'user' }
    ],
    { deskChain: true, at: now }
  )
  const { app, page: main, userData } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(async () => (await barInfo(app)).visible, { timeout: 30_000 }).toBe(true)
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
      // The leader settled (a block ending sooner has its chain's minute over before anyone writes it – „Dalej?” as before, T2863).
      await leaderSettled(dataDir)
      // A block of one minute begun now: its end comes within the test.
      await main.evaluate(() => window.rd.timer({ a: 'startNew', block: 'e2e-chain', categoryId: 'inne', durationMin: 1 }))
      const page = await viewPage(app, 'bar')
      await expect(page.getByTestId('bar-next')).toBeVisible({ timeout: 30_000 })
      // The plan as seeded: „Dalej” begins „Raport” (T2979 – a block the day's file did not have left nothing to chain to).
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).buttons.nextName ?? null), { timeout: 10_000 }).toBe('Raport')
      await settledBarBounds(app)
      const bar = await barInfo(app)
      const covers = uncover(bar.hwnd)
      const next = await barPoint(app, 'bar-next')
      await expect.poll(() => windowsAt([next]), { message: `pasek zasłonięty (${covers.join(', ') || 'nic nie zminimalizowano'})`, timeout: 10_000 }).toEqual([bar.hwnd])
      // Input: the real cursor over the bar, no click (the CI runner has no other input – idle 2 min would be „bezczynny”).
      hover([next, [next[0] + 12, next[1]]], 200)
      // The app reads input from the system's idle time (GetLastInputInfo, T464): the cursor moved for real counts there (round 5 of PR #113:
      // 0 s – T2979); more would leave the chain without input, so the test says it here.
      const idleAfter = await app.evaluate(({ powerMonitor }) => powerMonitor.getSystemIdleTime())
      expect(idleAfter, 'bezczynność systemu po SendInput – wejście niepoliczone').toBeLessThan(5)
      const before = pidWindows(bar.pid)
      const orderBefore = topWindows()
      const line = page.locator('[data-testid^="bar-line-deskChain:"]')
      await expect(line)
        .toContainText('Dalej: Raport', { timeout: 90_000 })
        .catch((e: unknown) => {
          if (e instanceof Error) e.message += `\n--- bezczynność po SendInput: ${idleAfter} s; log dnia ---\n${dayTrail(dataDir, today)}`
          throw e
        })
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).block?.name ?? null), { timeout: 5_000 }).toBe('Raport')
      // The bar grew by the line: its new place first, then the real click on „Cofnij” (within its 10 s).
      await settledBarBounds(app)
      const undo = await barPoint(app, 'bar-act-deskChain-undo')
      await expect.poll(() => windowsAt([undo]), { timeout: 5_000 }).toEqual([bar.hwnd])
      click(...undo)
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).block?.name ?? null), { timeout: 5_000 }).toBe('Inne obowiązki')
      await expect(line).toHaveCount(0)
      // „Raport” never began: the next is it again, not begun.
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).buttons.nextName ?? null), { timeout: 5_000 }).toBe('Raport')
      expect(pidWindows(bar.pid)).toEqual(before)
      const orderAfter = topWindows()
      expect(movedAcross(orderBefore, orderAfter, bar.hwnd)).toEqual([])
      expect(zIndex(orderAfter, bar.hwnd)).toBeLessThan(desktopIndex(orderAfter, bar.hwnd))
    })
  } finally {
    await app.close()
  }
})
