// The phone's touch of a block (TEL6, D813): a finger held still grabs a block of the axis of „Dziś” (or of the columns of „3 dni”) – it then drags it
// and the save is the computer's drag's (the start, the length, another day; the line with „Cofnij”); a finger moved at once scrolls and moves nothing;
// held and let go – the menu of the right button as a sheet from the bottom; „Zaznacz” there – the pick mode (taps, the bar, „Działania”); „Kopiuj”
// of a grab (another finger) – a copy. Chromium takes real touches (`Input.dispatchTouchEvent` of the CDP: the browser's own pan, pointer events
// of `pointerType` „touch”); WebKit (macOS CI) has no CDP – the same pointer events dispatched to the page. `RD_SHOTS=<folder>` saves the states.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { DEFAULT_SESSIONS } from '../../src/shared/model/settings'
import { addDays } from '../../src/shared/time/zone'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = process.env.RD_SHOTS
/** Pixels a minute of the axis of „Dziś” on the phone's „Gęsta” (the default, D898: 44 px an hour – `usePpm`); „Zwykła” has 1.1. */
const PPM = 44 / 60

let srv: PhoneServer
let today = ''
let tomorrow = ''

const own = (id: string, startMin: number, durationMin = 60) => ({ id, categoryId: 'inne', name: id.toUpperCase(), startMin, durationMin, fixed: false, origin: 'user' })

async function prepare(page: Page): Promise<void> {
  srv = await startPhoneServer()
  ;({ today } = seedDrive(srv.drive, FOLDER, { today: [] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' }))
  tomorrow = addDays(today, 1)
  // Tomorrow – a day to come at any hour of the run: three blocks of yours (14:00, 15:00, 17:00), no sessions of a template between them.
  srv.drive.put(
    `${FOLDER}/${paths.day(tomorrow)}`,
    JSON.stringify({ schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 8 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [own('a', 14 * 60), own('b', 15 * 60), own('c', 17 * 60)] })
  )
  await page.addInitScript((cfg) => void (window.__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  page.on('pageerror', (e) => console.error('pageerror', e))
}

test.afterEach(async () => {
  await srv?.close()
})

async function connect(page: Page): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
}

/** „Dziś” of tomorrow, its axis with the three blocks. */
async function tomorrowAxis(page: Page): Promise<void> {
  await connect(page)
  await page.getByTestId('day-next').click()
  await expect(page.getByTestId('block-a')).toBeVisible()
}

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return
  // The slide-in of a sheet (160 ms) is over before the picture – every animation of the page that ends has ended (no fixed wait); the pictures are not
  // part of the checks.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
  await page.screenshot({ path: `${SHOTS}/tel6-${name}.png` })
}

/** The blocks of a day as the fake OneDrive has them now (what the phone sent). */
function blocksOn(date: string): Record<string, { startMin: number; durationMin: number }> {
  const raw = srv.drive.read(`${FOLDER}/${paths.day(date)}`)
  if (!raw) return {}
  const day = JSON.parse(raw) as { blocks?: Array<{ id: string; startMin: number; durationMin: number }> }
  return Object.fromEntries((day.blocks ?? []).map((b) => [b.id, { startMin: b.startMin, durationMin: b.durationMin }]))
}
const startsOn = (date: string) => Object.fromEntries(Object.entries(blocksOn(date)).map(([id, b]) => [id, b.startMin]))

interface Finger {
  down: (x: number, y: number) => Promise<void>
  /** To (`x`, `y`) in `steps` moves. */
  move: (x: number, y: number, steps?: number) => Promise<void>
  up: () => Promise<void>
  /** Another finger taps (`x`, `y`) while this one stays down. */
  tap2: (x: number, y: number) => Promise<void>
}

/** One finger on the screen: real touches in Chromium (CDP), pointer events of a touch dispatched to the page elsewhere. */
async function finger(page: Page, browserName: string): Promise<Finger> {
  let at = { x: 0, y: 0 }
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Array<{ x: number; y: number; id: number }>) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    return {
      down: async (x, y) => {
        at = { x, y }
        await send('touchStart', [{ ...at, id: 0 }])
      },
      move: async (x, y, steps = 6) => {
        const from = at
        for (let k = 1; k <= steps; k++) {
          at = { x: from.x + ((x - from.x) * k) / steps, y: from.y + ((y - from.y) * k) / steps }
          await send('touchMove', [{ ...at, id: 0 }])
        }
      },
      up: async () => void (await send('touchEnd', [])),
      tap2: async (x, y) => {
        await send('touchStart', [
          { ...at, id: 0 },
          { x, y, id: 1 }
        ])
        // The second finger off, the first one still down.
        await send('touchMove', [{ ...at, id: 0 }])
      }
    }
  }
  // The fingers' pointers: never 1 – the mouse's own, always there (a pointer's id is unique among the active ones); WebKit moves its mouse after a
  // scroll (the hover of what is under it now) – with the id 1 a finger would jump there.
  const FIRST = 2
  const SECOND = 3
  const fire = (type: string, x: number, y: number, id: number, same: boolean) =>
    page.evaluate(
      ([type, x, y, id, same, first]) => {
        const w = window as unknown as { __rdFinger?: Element | null }
        const target = same && w.__rdFinger ? w.__rdFinger : document.elementFromPoint(x, y)
        if (type === 'pointerdown' && id === first) w.__rdFinger = target
        target?.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === first, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }))
      },
      [type, x, y, id, same, FIRST] as const
    )
  return {
    down: async (x, y) => {
      at = { x, y }
      await fire('pointerdown', x, y, FIRST, false)
    },
    move: async (x, y, steps = 6) => {
      const from = at
      for (let k = 1; k <= steps; k++) {
        at = { x: from.x + ((x - from.x) * k) / steps, y: from.y + ((y - from.y) * k) / steps }
        await fire('pointermove', at.x, at.y, FIRST, true)
      }
    },
    up: async () => void (await fire('pointerup', at.x, at.y, FIRST, true)),
    tap2: async (x, y) => {
      await fire('pointerdown', x, y, SECOND, false)
      await fire('pointerup', x, y, SECOND, false)
    }
  }
}

/**
 * The middle of a tile's left part (its name and hours – no cost there), `dy` px from its top (default: its middle) – the tile in the middle of its view
 * first (far from the edges, where a held block scrolls the view).
 */
async function pointOf(tile: Locator, dy?: number): Promise<{ x: number; y: number }> {
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }))
  const box = (await tile.boundingBox())!
  return { x: box.x + Math.min(40, box.width / 3), y: box.y + (dy ?? box.height / 2) }
}

/** A finger held still on `tile` until the screen lifts it (450 ms – the screen says when, no fixed wait). */
async function hold(f: Finger, tile: Locator, dy?: number): Promise<{ x: number; y: number }> {
  const p = await pointOf(tile, dy)
  await f.down(p.x, p.y)
  await expect(tile).toHaveAttribute('data-held', 'true')
  return p
}

test('przytrzymanie i przeciągnięcie – nowy start bloku zapisany na OneDrive (jak przeciąganie myszą)', async ({ page, browserName }) => {
  await prepare(page)
  await tomorrowAxis(page)
  const f = await finger(page, browserName)
  const c = page.getByTestId('block-c')
  const p = await hold(f, c)
  await shot(page, 'chwyt')
  // An hour down: 44 px (44/60 px a minute) – 18:00.
  await f.move(p.x, p.y + 60 * PPM, 8)
  // D973: no hours on a tile – the block being moved says where it stands (`drag-hours`).
  await expect(page.getByTestId('drag-hours')).toContainText('18:00')
  await f.up()
  await expect.poll(() => startsOn(tomorrow)).toEqual({ a: 840, b: 900, c: 1080 })
})

test('ruch palca bez przytrzymania przewija oś i nie przesuwa bloku', async ({ page, browserName }) => {
  await prepare(page)
  await tomorrowAxis(page)
  const f = await finger(page, browserName)
  const a = page.getByTestId('block-a')
  const p = await pointOf(a)
  const scroll = page.getByTestId('day-scroll')
  const before = await scroll.evaluate((el) => el.scrollTop)
  // Where the tile stands on the axis (its top from the axis' top): the finger's pan scrolls the view, it must not move the block.
  const place = () => page.evaluate(() => (document.querySelector('[data-testid="block-a"]') as HTMLElement).getBoundingClientRect().top - (document.querySelector('[data-testid="timeline-axis"]') as HTMLElement).getBoundingClientRect().top)
  const placeBefore = await place()
  await f.down(p.x, p.y)
  await f.move(p.x, p.y - 200, 10)
  await f.up()
  // The axis scrolled (the browser's pan – real touches only), the block is where it was – on the screen and on OneDrive.
  if (browserName === 'chromium') await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(before + 50)
  await expect(a).not.toHaveAttribute('data-held', 'true')
  await expect(page.getByTestId('drag-hours')).toHaveCount(0)
  expect(Math.abs((await place()) - placeBefore), 'the tile stays where it was on the axis').toBeLessThanOrEqual(1)
  expect(startsOn(tomorrow)).toEqual({ a: 840, b: 900, c: 1020 })
})

test('chwycony blok przy dolnej krawędzi widoku przewija oś i idzie dalej; puszczenie zapisuje późniejszy start', async ({ page, browserName }) => {
  await prepare(page)
  await tomorrowAxis(page)
  const f = await finger(page, browserName)
  const a = page.getByTestId('block-a')
  const p = await hold(f, a)
  const scroll = page.getByTestId('day-scroll')
  const before = await scroll.evaluate((el) => el.scrollTop)
  const bottom = await scroll.evaluate((el) => el.getBoundingClientRect().bottom)
  // The finger at the bottom edge of the axis' view and kept there: the view scrolls on, the block with it.
  await f.move(p.x, p.y + 16, 3)
  await f.move(p.x, bottom - 6, 6)
  await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(before + 100)
  await f.up()
  await expect.poll(() => startsOn(tomorrow).a ?? 0).toBeGreaterThan(900)
})

test('rozciągnięcie: przytrzymanie przy dolnej krawędzi i ruch – nowa długość', async ({ page, browserName }) => {
  await prepare(page)
  // D898, D902: on „Gęsta” (44 px an hour) the edge zone is 16 px – a block of 60 min (a tile of 43 px) has its bottom edge by touch.
  await tomorrowAxis(page)
  const f = await finger(page, browserName)
  const c = page.getByTestId('block-c')
  const box = (await c.boundingBox())!
  // The bottom zone of the edge (16 px on „Gęsta”): 8 px over the tile's bottom.
  const p = await hold(f, c, box.height - 8)
  // 30 minutes down: 22 px – the end at 18:30.
  await f.move(p.x, p.y + 30 * PPM, 6)
  await expect(page.getByTestId('edge-hint')).toContainText('17:00–18:30')
  await f.up()
  await expect.poll(() => blocksOn(tomorrow).c).toEqual({ startMin: 1020, durationMin: 90 })
})

/** T5650: how far a measured 44 px may fall short – WebKit's layout rounding (43.99997), never a real half pixel. */
const SUBPIXEL = 0.5

test('przytrzymanie bez ruchu – menu bloku jako arkusz od dołu; tło zamyka', async ({ page, browserName }) => {
  await prepare(page)
  await tomorrowAxis(page)
  const f = await finger(page, browserName)
  await hold(f, page.getByTestId('block-a'))
  await f.up()
  const sheet = page.getByTestId('block-menu-sheet')
  await expect(sheet).toBeVisible()
  await expect(page.getByTestId('block-menu')).toBeVisible()
  await expect(page.getByTestId('block-menu-pick')).toHaveText(/Zaznacz/)
  // D953 a, D967: „Dodaj blok równolegle” on top (tomorrow's block – no „Start”), then „Zaznacz”; „Usuń” last.
  await expect(sheet.getByRole('menuitem').nth(0)).toHaveText(/^Dodaj blok równolegle/)
  await expect(sheet.getByRole('menuitem').nth(1)).toHaveText(/^Zaznacz/)
  await expect(sheet.getByRole('menuitem').last()).toHaveText(/^Usuń/)
  await expect(page.getByTestId('block-menu-shift')).toBeVisible()
  // From the bottom: its lower edge is the screen's.
  const view = page.viewportSize()!
  // (After its slide-in.)
  await expect.poll(async () => { const b = (await sheet.locator('[role="dialog"]').boundingBox())!; return Math.round(b.y + b.height) }).toBe(view.height)
  // Every entry a finger's size (T5650: WebKit lays 44 px out as 43.99997 – a sub-pixel, not a smaller entry).
  expect((await page.getByTestId('block-menu-shift').boundingBox())!.height).toBeGreaterThanOrEqual(44 - SUBPIXEL)
  await shot(page, 'menu')
  // A submenu in its place, „‹ Wstecz” back.
  await page.getByTestId('block-menu-shift').click()
  await expect(page.getByTestId('block-menu-shift-menu')).toBeVisible()
  await page.getByTestId('context-menu-back').click()
  await expect(page.getByTestId('block-menu')).toBeVisible()
  // D846: at least 44 pt of the backdrop above the sheet (the status bar's strip takes the first of them on a device), „×” of 44 pt in its header.
  const top = (await sheet.locator('[role="dialog"]').boundingBox())!.y
  expect(top, 'the backdrop above the sheet').toBeGreaterThanOrEqual(44)
  const close = (await page.getByTestId('sheet-close').boundingBox())!
  expect(close.height).toBeGreaterThanOrEqual(44 - SUBPIXEL)
  expect(close.width).toBeGreaterThanOrEqual(44 - SUBPIXEL)
  await page.getByTestId('sheet-close').click()
  await expect(sheet).toHaveCount(0)
  expect(startsOn(tomorrow)).toEqual({ a: 840, b: 900, c: 1020 })
  // The backdrop above the sheet (y = 20, over its 44 pt) closes it too – in the strip where the status bar of a device would be a touch of the screen's edge.
  await hold(f, page.getByTestId('block-a'))
  await f.up()
  await expect(sheet).toBeVisible()
  await page.mouse.click(view.width / 2, 20)
  await expect(sheet).toHaveCount(0)
  expect(startsOn(tomorrow)).toEqual({ a: 840, b: 900, c: 1020 })
})

test('menu bloku: ściągnięcie uchwytu w dół zamyka arkusz bez wyboru (P-25, D846)', async ({ page, browserName }) => {
  await prepare(page)
  await tomorrowAxis(page)
  const f = await finger(page, browserName)
  await hold(f, page.getByTestId('block-a'))
  await f.up()
  const sheet = page.getByTestId('block-menu-sheet')
  await expect(sheet).toBeVisible()
  // (After its slide-in.)
  await expect.poll(async () => Math.round((await page.getByTestId('sheet-grip').boundingBox())!.y)).toBeGreaterThan(0)
  const grip = (await page.getByTestId('sheet-grip').boundingBox())!
  const x = grip.x + grip.width / 2
  const y = grip.y + grip.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 40, { steps: 4 })
  await page.mouse.move(x, y + 200, { steps: 4 })
  await page.mouse.up()
  await expect(sheet).toHaveCount(0)
  expect(startsOn(tomorrow)).toEqual({ a: 840, b: 900, c: 1020 })
})

test('zaznaczanie: „Zaznacz” z menu, dotknięcie drugiego bloku, „Działania” → „Przesuń o… 15 min” – oba później, „Gotowe”', async ({ page, browserName }) => {
  await prepare(page)
  await tomorrowAxis(page)
  const f = await finger(page, browserName)
  await hold(f, page.getByTestId('block-a'))
  await f.up()
  await page.getByTestId('block-menu-pick').click()
  const bar = page.getByTestId('pick-bar')
  await expect(bar).toBeVisible()
  await expect(page.getByTestId('block-a')).toHaveAttribute('data-marked', 'true')
  // A tap adds a block (its sheet does not open).
  await page.getByTestId('block-b').tap({ position: { x: 20, y: 10 } })
  await expect(page.getByTestId('block-b')).toHaveAttribute('data-marked', 'true')
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
  await expect(page.getByTestId('pick-bar-text')).toContainText('Zaznaczone: 2')
  await shot(page, 'zaznaczanie')
  await page.getByTestId('pick-bar-actions').click()
  await page.getByTestId('block-menu-shift').click()
  await page.getByTestId('block-menu-later').click()
  await page.getByTestId('block-menu-later-15').click()
  await expect.poll(() => startsOn(tomorrow)).toEqual({ a: 855, b: 915, c: 1020 })
  await page.getByTestId('pick-bar-done').click()
  await expect(bar).toHaveCount(0)
  await expect(page.locator('[data-marked="true"]')).toHaveCount(0)
})

test('tryb „Zaznacz”: przytrzymanie dokłada blok i otwiera menu całości (D870); „Więcej” kończy tryb i czyści zaznaczenie (D871)', async ({ page, browserName }) => {
  await prepare(page)
  await tomorrowAxis(page)
  const f = await finger(page, browserName)
  await hold(f, page.getByTestId('block-a'))
  await f.up()
  await page.getByTestId('block-menu-pick').click()
  await expect(page.getByTestId('pick-bar')).toBeVisible()
  // D870: a hold on B (not selected) adds it – the menu is „Zmień 2 bloki”.
  await hold(f, page.getByTestId('block-b'))
  await f.up()
  await expect(page.getByTestId('block-menu')).toHaveAttribute('aria-label', 'Zmień 2 bloki')
  for (const id of ['block-a', 'block-b']) await expect(page.getByTestId(id)).toHaveAttribute('data-marked', 'true')
  await page.getByTestId('sheet-close').click()
  // D871, T4771: the bar of the selection stands above the bottom menu – both on view, „Więcej” at a tap; leaving the window for it ends
  // the mode – back in the window: no mode, nothing selected.
  const bar = (await page.getByTestId('pick-bar').boundingBox())!
  const nav = (await page.getByTestId('phone-nav').boundingBox())!
  expect(bar.y + bar.height).toBeLessThanOrEqual(nav.y + 1)
  await expect(page.getByTestId('phone-nav-more')).toBeVisible()
  await page.getByTestId('phone-nav-more').click()
  await expect(page.getByTestId('phone-more')).toBeVisible()
  await expect(page.getByTestId('pick-bar')).toHaveCount(0)
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('block-a')).toBeVisible()
  await expect(page.getByTestId('pick-bar')).toHaveCount(0)
  await expect(page.locator('[data-marked="true"]')).toHaveCount(0)
})

test('„Kopiuj” w trakcie chwytu (drugi palec) – kopia bloku, oryginał zostaje', async ({ page, browserName }) => {
  await prepare(page)
  await tomorrowAxis(page)
  const f = await finger(page, browserName)
  const c = page.getByTestId('block-c')
  const p = await hold(f, c)
  const toggle = page.getByTestId('grab-copy')
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await f.move(p.x, p.y + 60 * PPM, 8)
  const t = (await toggle.boundingBox())!
  await f.tap2(t.x + t.width / 2, t.y + t.height / 2)
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('copy-ghost')).toHaveAttribute('data-start', '1080')
  await shot(page, 'kopiuj')
  await f.up()
  await expect.poll(() => Object.values(startsOn(tomorrow)).sort((x, y) => x - y)).toEqual([840, 900, 1020, 1080])
  expect(startsOn(tomorrow).c).toBe(1020)
})

test('cofanie: blok przeciągnięty na zajęte miejsce – linia „Nakłada się…” z „Cofnij” przywraca go', async ({ page, browserName }) => {
  await prepare(page)
  await tomorrowAxis(page)
  const f = await finger(page, browserName)
  const p = await hold(f, page.getByTestId('block-a'))
  await f.move(p.x, p.y + 60 * PPM, 8)
  await f.up()
  await expect.poll(() => startsOn(tomorrow)).toEqual({ a: 900, b: 900, c: 1020 })
  await expect(page.getByTestId('group-line-today')).toContainText('Nakłada się na 1 blok')
  await page.getByTestId('group-line-today-undo').click()
  await expect.poll(() => startsOn(tomorrow)).toEqual({ a: 840, b: 900, c: 1020 })
})

test('„3 dni”: przytrzymanie i przeniesienie bloku na następny dzień; „Cofnij” linii wraca', async ({ page, browserName }) => {
  await prepare(page)
  const after = addDays(tomorrow, 1)
  srv.drive.put(
    `${FOLDER}/${paths.day(after)}`,
    JSON.stringify({ schema: 1, date: after, dayType: 'zwykly', wakeMin: 8 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [own('d', 14 * 60)] })
  )
  await connect(page)
  await page.getByTestId('phone-nav-week').click()
  await expect(page.getByTestId('page-week')).toBeVisible()
  // „3 dni” from today in the middle; one day on – today, tomorrow, the day after.
  await page.getByTestId('three-next').click()
  const a = page.getByTestId(`week-block-${tomorrow}-a`)
  await expect(a).toBeVisible()
  const f = await finger(page, browserName)
  const p = await hold(f, a)
  await shot(page, 'tydzien-chwyt')
  const col = (await page.getByTestId(`week-col-${after}`).boundingBox())!
  // Down past the slop, then across to the next column at the hour it had.
  await f.move(p.x, p.y + 12, 3)
  await f.move(col.x + col.width / 2, p.y, 8)
  await expect(page.getByTestId('week-drop')).toHaveAttribute('data-start', '840')
  await shot(page, 'tydzien')
  await f.up()
  // The day after has a block of its own at that hour (T6093): a move onto nothing is the D975 message, not the line – and the day after
  // is a weekend or a workday by the date, with other sessions of the template; its own file makes the test the same on every day of the week.
  await expect.poll(() => startsOn(after)).toEqual({ a: 840, d: 840 })
  // Two files, written one after the other (the target first): the source is awaited too, not read at once.
  await expect.poll(() => startsOn(tomorrow)).toEqual({ b: 900, c: 1020 })
  await page.getByTestId('week-pushed-undo').click()
  await expect.poll(() => startsOn(tomorrow)).toEqual({ a: 840, b: 900, c: 1020 })
  await expect.poll(() => startsOn(after)).toEqual({ d: 840 })
})

test('przeniesienie palcem (D975, D976): dymek „Przeniesiono „C” na 18:00 · Cofnij”; drugie przeniesienie pod rząd zastępuje go – jeden dymek „Cofnij” naraz; „Cofnij” cofa ostatnie', async ({ page, browserName }) => {
  await prepare(page)
  await tomorrowAxis(page)
  const f = await finger(page, browserName)
  const cofnij = page.locator('[data-toast] [role="status"]').filter({ has: page.getByTestId('toast-action') })
  const c = page.getByTestId('block-c')
  const pc = await hold(f, c)
  await f.move(pc.x, pc.y + 60 * PPM, 8)
  // D973, D986: no hours on a tile – the pill over the held block says them.
  await expect(page.getByTestId('drag-hours')).toContainText('18:00')
  await f.up()
  await expect.poll(() => startsOn(tomorrow)).toEqual({ a: 840, b: 900, c: 1080 })
  await expect(cofnij).toHaveCount(1)
  await expect(cofnij).toContainText('Przeniesiono „C” na 18:00')
  // A second move at once: a free hour after 15:00 (16:00 – between B and the moved C).
  const b = page.getByTestId('block-b')
  const pb = await hold(f, b)
  await f.move(pb.x, pb.y + 60 * PPM, 8)
  await f.up()
  await expect.poll(() => startsOn(tomorrow)).toEqual({ a: 840, b: 960, c: 1080 })
  await expect(cofnij).toHaveCount(1)
  await expect(cofnij).toContainText('Przeniesiono „B” na 16:00')
  await cofnij.getByTestId('toast-action').click()
  await expect.poll(() => startsOn(tomorrow)).toEqual({ a: 840, b: 900, c: 1080 })
})
