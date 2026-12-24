// D883 (TELN4), D898, D900 on the phone: on „Dziś” the top (the bar „Teraz” with the sync's state in its row), the strip of the pools G E B C and the
// menu at the bottom can be put away – the top by the icon ⌃/⌄ in the day's row, the pools by their pill, the menu by the line on its upper edge – or by
// a swipe of a finger on the panel toward the screen's nearest edge; away, the icon ⌄ (with the sync's dot), the pools' tab and a round button in the
// bottom right corner bring them back (a tap or a drag toward the middle). A double tap of the day's row's empty part – the top and the menu together
// (D900). The state stays on the phone across a start. A swipe on the axis puts nothing away (it scrolls, as before – TEL6). Chromium takes real
// touches (CDP), WebKit pointer events of a touch dispatched to the page.
// Run after `npm run build:mobile:e2e`; WebKit: RD_PHONE_BROWSER=webkit. `RD_SHOTS=<folder>` saves the states.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { foldMorning, LANES_PREFS } from './przegladPhone'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = process.env.RD_SHOTS
const KEY = 'rd.dayPanels'

let srv: PhoneServer

const BLOCKS = {
  today: [
    { id: 'pcblock', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'shop', categoryId: 'inne', name: 'Zakupy', startMin: 20 * 60, durationMin: 45, fixed: false, origin: 'user' }
  ]
}

/** `density` – the phone's „Gęstość” kept before the start (the default is „Gęsta”); the tests of 1.48.0's sizes keep „Zwykła”. */
async function open(page: Page, density?: 'normal' | 'dense'): Promise<void> {
  srv = await startPhoneServer()
  seedDrive(srv.drive, FOLDER, BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  await page.addInitScript((cfg) => void ((window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  // D1032: the lanes beside the axis are off by default – this file measures them (the pools panel, the letters).
  await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [LANES_PREFS[0], LANES_PREFS[1]])
  if (density) await page.addInitScript((v) => localStorage.setItem('rd.phone.density', v), density)
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('block-shop')).toBeVisible()
  await expect(page.getByTestId('energy-track')).toBeAttached()
}

test.afterEach(async () => {
  await srv?.close()
})

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
  await page.screenshot({ path: `${SHOTS}/panels-${name}.png` })
}

const kept = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY)

interface Finger {
  /** From (`x`, `y`) by (`dx`, `dy`) in `steps` moves, then up. */
  swipe: (x: number, y: number, dx: number, dy: number, steps?: number) => Promise<void>
  /** A tap at (`x`, `y`): down and up where it went down. */
  tap: (x: number, y: number) => Promise<void>
}

/** One finger: real touches in Chromium (CDP), pointer events of a touch dispatched to the page elsewhere (ids never 1 – the mouse's own). */
async function finger(page: Page, browserName: string): Promise<Finger> {
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Array<{ x: number; y: number; id: number }>) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    return {
      swipe: async (x, y, dx, dy, steps = 8) => {
        await send('touchStart', [{ x, y, id: 0 }])
        for (let k = 1; k <= steps; k++) await send('touchMove', [{ x: x + (dx * k) / steps, y: y + (dy * k) / steps, id: 0 }])
        await send('touchEnd', [])
      },
      tap: async (x, y) => {
        await send('touchStart', [{ x, y, id: 0 }])
        await send('touchEnd', [])
      }
    }
  }
  const fire = (type: string, x: number, y: number, first: boolean) =>
    page.evaluate(
      ([type, x, y, first]) => {
        const w = window as unknown as { __rdFinger?: Element | null }
        const target = !first && w.__rdFinger ? w.__rdFinger : document.elementFromPoint(x, y)
        if (first) w.__rdFinger = target
        target?.dispatchEvent(new PointerEvent(type, { pointerId: 2, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }))
      },
      [type, x, y, first] as const
    )
  return {
    swipe: async (x, y, dx, dy, steps = 8) => {
      await fire('pointerdown', x, y, true)
      for (let k = 1; k <= steps; k++) await fire('pointermove', x + (dx * k) / steps, y + (dy * k) / steps, false)
      await fire('pointerup', x + dx, y + dy, false)
    },
    tap: async (x, y) => {
      await fire('pointerdown', x, y, true)
      await fire('pointerup', x, y, false)
    }
  }
}

/** The handle's area that takes a finger (its look is the pill): at least 44×44. */
async function hitOf(page: Page, id: string): Promise<{ width: number; height: number }> {
  return page.getByTestId(id).evaluate((el) => {
    const hit = el.querySelector('span[aria-hidden="true"]')!.getBoundingClientRect()
    return { width: Math.round(hit.width), height: Math.round(hit.height) }
  })
}

/**
 * The right edge of the day's view – the screen's on an iPhone (its scrollbar lies over the page; a desktop WebKit's takes 8 px of it). In the page's
 * own px: 130 % makes the layout narrower (`textSize.ts` – the screen's width ÷ the size).
 */
const viewEdge = (page: Page) => page.getByTestId('day-scroll').evaluate((el) => Math.round(el.getBoundingClientRect().left + el.clientWidth))

/** The strip of the pools in view at the top of the day's scroll (the page's own scroll – no finger, D830 does not hear it). */
async function poolsInView(page: Page): Promise<{ x: number; y: number }> {
  await page.getByTestId('energy-track').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  const track = (await page.getByTestId('energy-track').boundingBox())!
  const view = (await page.getByTestId('day-scroll').boundingBox())!
  // Left of the strip's middle, above its handle (kept at 30 % of the screen's height): the strip itself.
  return { x: track.x + 20, y: Math.max(track.y, view.y) + 60 }
}

test('uchwyty paneli „Dziś”: dotknięcie chowa górę, pule i dolne menu; zostają ikona, zakładka i okrągły przycisk; stan zostaje po ponownym starcie', async ({ page }) => {
  await open(page)
  for (const id of ['phone-top-hide', 'pools-hide', 'phone-nav-hide']) await expect(page.getByTestId(id)).toBeVisible()
  // D898: the icon of the top 32×32 in the day's row, its hit area 44 wide and the row's height; the pools' pill as before; the menu's line 28×4.
  const icon = (await page.getByTestId('phone-top-hide').boundingBox())!
  expect(icon.width).toBeCloseTo(32, 0)
  expect(icon.height).toBeCloseTo(32, 0)
  const iconHit = await hitOf(page, 'phone-top-hide')
  expect(iconHit.width).toBeGreaterThanOrEqual(44)
  expect(iconHit.height).toBeGreaterThanOrEqual(38.5)
  const poolsHit = await hitOf(page, 'pools-hide')
  expect(poolsHit.width).toBeGreaterThanOrEqual(44)
  expect(poolsHit.height).toBeGreaterThanOrEqual(44)
  expect((await page.getByTestId('pools-hide').boundingBox())!.height).toBeCloseTo(44, 0)
  const line = (await page.getByTestId('phone-nav-hide').locator('span').boundingBox())!
  expect(line.width).toBeCloseTo(28, 0)
  expect(line.height).toBeCloseTo(4, 0)
  await shot(page, 'telefon-widoczne')
  const tileWidth = (await page.getByTestId('block-shop').boundingBox())!.width
  const stripWidth = (await page.getByTestId('energy-track').boundingBox())!.width

  await page.getByTestId('phone-top-hide').click()
  await expect(page.getByTestId('phone-header')).toBeHidden()
  await expect(page.getByTestId('phone-sync')).toBeHidden()
  const top = (await page.getByTestId('phone-top-show').boundingBox())!
  expect(top.y).toBeLessThan(60)
  // The day's row stays (D848) – it holds the icon; nothing under the notch but the safe area (no row of a handle, D898).
  await expect(page.getByTestId('day-title')).toBeVisible()
  expect((await page.getByTestId('phone-content').boundingBox())!.y).toBeLessThan(1)

  await page.getByTestId('pools-hide').click()
  await expect(page.getByTestId('energy-track')).toHaveCount(0)
  const tab = (await page.getByTestId('pools-show').boundingBox())!
  expect(Math.round(tab.x + tab.width)).toBe(await viewEdge(page))
  expect(tab.width).toBeCloseTo(26, 0)
  expect(tab.height).toBeCloseTo(64, 0)
  await expect(page.getByTestId('pools-show').locator('[data-testid^="pools-dot-"]')).toHaveCount(4)
  // The axis takes the strip's room (63 px – 34 px on „Gęsta” – less the 28 px left beside the tab for its hit area – T4499).
  expect((await page.getByTestId('block-shop').boundingBox())!.width).toBeGreaterThan(tileWidth + stripWidth - 28 - 1)

  await page.getByTestId('phone-nav-hide').click()
  await expect(page.getByTestId('phone-nav')).toHaveCount(0)
  // A round button of 40 px in the bottom right corner, 8 px above the bottom (the home indicator's area – no safe area in a browser).
  const nav = (await page.getByTestId('phone-nav-show').boundingBox())!
  const size = page.viewportSize()!
  expect(nav.width).toBeCloseTo(40, 0)
  expect(nav.height).toBeCloseTo(40, 0)
  expect(nav.y + nav.height).toBeCloseTo(size.height - 8, 0)
  expect(nav.x + nav.width).toBeCloseTo(size.width - 12, 0)
  expect(JSON.parse((await kept(page))!)).toEqual(['top', 'pools', 'nav'])
  await shot(page, 'telefon-schowane')

  // Kept on the phone: the next start has them away.
  await page.reload()
  await expect(page.getByTestId('block-shop')).toBeVisible()
  await expect(page.getByTestId('phone-top-show')).toBeVisible()
  await expect(page.getByTestId('pools-show')).toBeVisible()
  await expect(page.getByTestId('phone-nav-show')).toBeVisible()
  await expect(page.getByTestId('phone-header')).toBeHidden()

  await page.getByTestId('phone-top-show').click()
  await page.getByTestId('pools-show').click()
  await page.getByTestId('phone-nav-show').click()
  await expect(page.getByTestId('phone-header')).toBeVisible()
  await expect(page.getByTestId('energy-track')).toBeAttached()
  await expect(page.getByTestId('phone-nav')).toBeVisible()
  expect(await kept(page)).toBeNull()
})

test('gest na panelu chowa (góra w górę, pule w prawo, menu w dół), na osi nie; przeciągnięcie uchwytu do środka pokazuje', async ({ page, browserName }) => {
  await open(page)
  const f = await finger(page, browserName)

  // The top first (a scroll of the axis below may take it away by D830): a swipe up on the bar.
  await expect(page.getByTestId('phone-header-away')).toHaveAttribute('data-away', 'off')
  const head = (await page.getByTestId('phone-header').boundingBox())!
  await f.swipe(head.x + 40, head.y + head.height / 2, 0, -40)
  await expect(page.getByTestId('phone-top-show')).toBeVisible()
  await expect(page.getByTestId('phone-header')).toBeHidden()
  expect(JSON.parse((await kept(page))!)).toEqual(['top'])

  // The axis: a finger moved sideways, down and up over a tile – no panel goes (the axis scrolls as before).
  await page.getByTestId('block-shop').scrollIntoViewIfNeeded()
  const tile = (await page.getByTestId('block-shop').boundingBox())!
  await f.swipe(tile.x + 30, tile.y + tile.height / 2, 60, 0)
  await f.swipe(tile.x + 30, tile.y + tile.height / 2, 0, 120)
  await f.swipe(tile.x + 30, tile.y + tile.height / 2, 0, -120)
  await expect(page.getByTestId('pools-panel')).toBeVisible()
  await expect(page.getByTestId('phone-nav')).toBeVisible()
  expect(JSON.parse((await kept(page))!)).toEqual(['top'])

  // The strip of the pools: a swipe to the right.
  const p = await poolsInView(page)
  await shot(page, 'telefon-pule')
  await f.swipe(p.x, p.y, 40, 0)
  await expect(page.getByTestId('pools-show')).toBeVisible()
  await expect(page.getByTestId('energy-track')).toHaveCount(0)

  // The menu at the bottom: a swipe down (begun on a place of the menu – the line is only 8 px tall, D898).
  const place = (await page.getByTestId('phone-nav-week').boundingBox())!
  await f.swipe(place.x + place.width / 2, place.y + place.height / 2, 0, 40)
  await expect(page.getByTestId('phone-nav-show')).toBeVisible()
  await expect(page.getByTestId('phone-nav')).toHaveCount(0)
  expect(JSON.parse((await kept(page))!)).toEqual(['top', 'pools', 'nav'])
  await shot(page, 'telefon-gesty')

  // Back: each handle dragged toward the middle.
  const drag = async (id: string, dx: number, dy: number) => {
    const b = (await page.getByTestId(id).boundingBox())!
    await f.swipe(b.x + b.width / 2, b.y + b.height / 2, dx, dy)
  }
  await drag('pools-show', -40, 0)
  await expect(page.getByTestId('energy-track')).toBeAttached()
  await drag('phone-nav-show', 0, -40)
  await expect(page.getByTestId('phone-nav')).toBeVisible()
  await drag('phone-top-show', 0, 40)
  await expect(page.getByTestId('phone-header')).toBeVisible()
  expect(await kept(page)).toBeNull()
})

test('poza „Dziś” wszystko widoczne i bez uchwytów; powrót do „Dziś” – nadal schowane', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-top-hide').click()
  await page.getByTestId('phone-nav-hide').click()
  await page.getByTestId('phone-nav-show').click()
  await page.getByTestId('phone-nav-week').click()
  await expect(page.getByTestId('page-week')).toBeVisible()
  await expect(page.getByTestId('phone-header')).toBeVisible()
  await expect(page.getByTestId('phone-sync')).toBeVisible()
  await expect(page.locator('[data-panel-handle]')).toHaveCount(0)
  await page.getByTestId('phone-nav-more').click()
  await expect(page.getByTestId('phone-sync')).toBeVisible()
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('phone-top-show')).toBeVisible()
  await expect(page.getByTestId('phone-header')).toBeHidden()
})

interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** The area of a handle that takes a finger (the transparent span around its pill) – the page's own coordinates. */
async function hitBox(page: Page, id: string): Promise<Box> {
  return page.getByTestId(id).evaluate((el) => {
    const r = el.querySelector('span[aria-hidden="true"]')!.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height }
  })
}

const boxOf = async (page: Page, id: string): Promise<Box> => (await page.getByTestId(id).boundingBox())!

/** `inner` within `outer` (half a pixel of rounding). */
function inside(inner: Box, outer: Box, what: string): void {
  expect.soft(inner.x, `${what}: left`).toBeGreaterThanOrEqual(outer.x - 0.5)
  expect.soft(inner.y, `${what}: top`).toBeGreaterThanOrEqual(outer.y - 0.5)
  expect.soft(inner.x + inner.width, `${what}: right`).toBeLessThanOrEqual(outer.x + outer.width + 0.5)
  expect.soft(inner.y + inner.height, `${what}: bottom`).toBeLessThanOrEqual(outer.y + outer.height + 0.5)
}

/** The element under (`x`, `y`) is inside the one of `id` (what a finger there taps). */
const under = (page: Page, x: number, y: number, id: string) => page.evaluate(([x, y, id]) => document.elementFromPoint(x, y)?.closest(`[data-testid="${id}"]`) != null, [x, y, id] as const)

/** Every corner of the hit area (a pixel inside) takes the handle: nothing stands over it, and it is the full 44×44. */
async function hitReached(page: Page, id: string): Promise<void> {
  const h = await hitBox(page, id)
  expect(h.width, id).toBeGreaterThanOrEqual(43.5)
  expect(h.height, id).toBeGreaterThanOrEqual(43.5)
  const corners: Array<[number, number]> = [
    [h.x + 1, h.y + 1],
    [h.x + h.width - 1, h.y + 1],
    [h.x + 1, h.y + h.height - 1],
    [h.x + h.width - 1, h.y + h.height - 1]
  ]
  for (const [x, y] of corners)
    expect.soft(await under(page, x, y, id), `${id} at ${Math.round(x)},${Math.round(y)}`).toBe(true)
}

/** Every corner of `box` (a pixel inside) takes the element of `id` – whatever its size (the icon of the top: the row's height, D898). */
async function cornersReached(page: Page, id: string, box: Box): Promise<void> {
  for (const [x, y] of [
    [box.x + 1, box.y + 1],
    [box.x + box.width - 1, box.y + 1],
    [box.x + 1, box.y + box.height - 1],
    [box.x + box.width - 1, box.y + box.height - 1]
  ] as Array<[number, number]>)
    expect.soft(await under(page, x, y, id), `${id} at ${Math.round(x)},${Math.round(y)}`).toBe(true)
}

test('pola dotyku uchwytów nie leżą na osi, na linii paska, na miejscach menu ani pod paskiem stanu (D883 p. 5, D898)', async ({ page }) => {
  await open(page)
  // Shown: the icon of the top in the day's row – its hit area 44 wide and the row's height, never over the bar above (its tap unfolds it, D827)
  // nor the day below (T4901).
  const row = await boxOf(page, 'day-head')
  const iconHit = await hitBox(page, 'phone-top-hide')
  inside(iconHit, row, 'phone-top-hide')
  // Exactly the row's own room (T4498): from its top edge to its bottom line (1 px) – not a pixel over the bar above nor the day below.
  expect(iconHit.y, 'the hit area under the bar').toBeGreaterThanOrEqual(row.y - 0.01)
  expect(iconHit.y + iconHit.height, 'the hit area above the row’s line').toBeLessThanOrEqual(row.y + row.height - 1 + 0.01)
  expect(iconHit.width).toBeGreaterThanOrEqual(43.5)
  expect(iconHit.height).toBeGreaterThanOrEqual(38.5)
  await cornersReached(page, 'phone-top-hide', iconHit)
  const line = await boxOf(page, 'bar-phone-open')
  expect.soft(await under(page, line.x + line.width / 2, line.y + line.height - 2, 'bar-phone-open')).toBe(true)
  // D898: the sync's short state in the bar's row – inside it, beside the bar's line.
  const header = await boxOf(page, 'phone-header')
  const sync = await boxOf(page, 'phone-sync')
  inside(sync, header, 'phone-sync')
  expect.soft(Math.abs(sync.y + sync.height / 2 - (line.y + line.height / 2)), 'the sync on the bar’s line').toBeLessThanOrEqual(2)
  // The menu: the line's hit area is its strip of 8 px – „+” and the menu's places stay theirs (T4902); the menu 56 px.
  const grip = await boxOf(page, 'phone-nav-hide')
  const places = await boxOf(page, 'phone-nav')
  inside(grip, await boxOf(page, 'phone-nav-grip'), 'phone-nav-hide')
  expect.soft(grip.y + grip.height, 'the line above the places').toBeLessThanOrEqual(places.y + 0.5)
  expect.soft((await boxOf(page, 'phone-nav-panel')).height, 'the menu').toBeCloseTo(56, 0)
  await cornersReached(page, 'phone-nav-hide', grip)
  // The upper arc of the round „+” (2 px inside it): a tap there is „+”'s.
  const plus = await page.getByTestId('phone-nav-quick').locator('span').boundingBox()
  const r = plus!.width / 2
  for (const dx of [-12, 0, 12]) {
    const x = plus!.x + r + dx
    const y = plus!.y + r - Math.sqrt(r * r - dx * dx) + 2
    expect.soft(await under(page, x, y, 'phone-nav-quick'), `„+” at ${Math.round(x)},${Math.round(y)}`).toBe(true)
  }
  // The pools' handle in the strip of the pools, never on the axis: its area of 44 pt starts at the strip's edge and, where the strip is narrower (34 px on „Gęsta”), ends in the page's
  // own right padding (16 px) – nothing stands there.
  const strip = await boxOf(page, 'pools-panel')
  inside(await hitBox(page, 'pools-hide'), { ...strip, width: strip.width + Math.max(0, 46 - strip.width) }, 'pools-hide')

  // The morning's list folded (D1108: a row for each matter, their number by the day): a card tall enough to push the axis' top to the bottom of the screen
  // takes the tab there with it (T4813), beside the menu's round button.
  await foldMorning(page)
  await page.getByTestId('phone-top-hide').click()
  await page.getByTestId('pools-hide').click()
  await page.getByTestId('phone-nav-hide').click()
  await expect(page.getByTestId('phone-nav-show')).toBeVisible()
  // Away: the icon ⌄ in the day's row, which stands right under the status bar's safe area (nothing of it where iOS takes the taps).
  const awayRow = await boxOf(page, 'day-head')
  const awayHit = await hitBox(page, 'phone-top-show')
  inside(awayHit, awayRow, 'phone-top-show')
  await cornersReached(page, 'phone-top-show', awayHit)
  // The menu's round button: its hit area (44 pt) above the home indicator's area, nothing over it.
  const show = await hitBox(page, 'phone-nav-show')
  expect.soft(show.y + show.height, 'above the home indicator').toBeLessThanOrEqual(page.viewportSize()!.height - 6 + 0.5)
  await hitReached(page, 'phone-nav-show')
  // The pools' tab: its hit area right of the axis' column (the tiles) – the column ends where the hit begins.
  const tab = await hitBox(page, 'pools-show')
  const axis = (await page.locator('[data-axis="true"] > div:nth-child(2)').first().boundingBox())!
  expect.soft(axis.x + axis.width, 'the axis ends before the tab’s hit area').toBeLessThanOrEqual(tab.x + 0.5)
  await hitReached(page, 'pools-show')
  // T4812: a handle names only a panel that is in the page (the top away is kept mounted; the pools and the menu away are not).
  const controls = await page.locator('[aria-controls]').evaluateAll((els) => els.map((el) => [el.getAttribute('data-testid'), document.getElementById(el.getAttribute('aria-controls')!) != null]))
  for (const [id, found] of controls) expect.soft(found, `${id}: its aria-controls in the page`).toBe(true)
  expect(controls.map(([id]) => id)).toEqual(expect.arrayContaining(['phone-top-show']))
  expect(controls.map(([id]) => id)).not.toEqual(expect.arrayContaining(['pools-show']))
  expect(controls.map(([id]) => id)).not.toEqual(expect.arrayContaining(['phone-nav-show']))
})

test('tryb skupienia (D900): dwukrotne dotknięcie pustej części wiersza daty chowa górę i dolne menu, kolejne pokazuje oba; data i strzałki – nie', async ({ page, browserName }) => {
  await open(page)
  const f = await finger(page, browserName)
  const gap = await boxOf(page, 'day-head-gap')
  // The room between „›” and the icon (D898): the row's empty part, never less than 24 px (a long date is cut first).
  expect(gap.width).toBeGreaterThanOrEqual(24)
  expect(await page.getByTestId('day-head').evaluate((el) => getComputedStyle(el).touchAction)).toBe('manipulation')
  const doubleTap = async () => {
    await f.tap(gap.x + gap.width / 2, gap.y + gap.height / 2)
    await f.tap(gap.x + gap.width / 2, gap.y + gap.height / 2)
  }
  await doubleTap()
  await expect(page.getByTestId('phone-header')).toBeHidden()
  await expect(page.getByTestId('phone-nav')).toHaveCount(0)
  await expect(page.getByTestId('phone-top-show')).toBeVisible()
  await expect(page.getByTestId('phone-nav-show')).toBeVisible()
  // The pools stay as they are.
  await expect(page.getByTestId('pools-hide')).toBeVisible()
  expect(JSON.parse((await kept(page))!)).toEqual(['top', 'nav'])
  await shot(page, 'telefon-skupienie')
  // The row moved up with the top: its empty part again.
  const again = await boxOf(page, 'day-head-gap')
  await f.tap(again.x + again.width / 2, again.y + again.height / 2)
  await f.tap(again.x + again.width / 2, again.y + again.height / 2)
  await expect(page.getByTestId('phone-header')).toBeVisible()
  await expect(page.getByTestId('phone-nav')).toBeVisible()
  expect(await kept(page)).toBeNull()
  // One away, the other shown: both back.
  await page.getByTestId('phone-nav-hide').click()
  await expect(page.getByTestId('phone-nav')).toHaveCount(0)
  await page.getByTestId('day-head-gap').dblclick()
  await expect(page.getByTestId('phone-nav')).toBeVisible()
  await expect(page.getByTestId('phone-header')).toBeVisible()
  expect(await kept(page)).toBeNull()
  // The date (another day): a double tap brings today back once and puts nothing away (D895).
  const title = page.getByTestId('day-title')
  const text = page.getByTestId('day-title-text')
  const today = await text.innerText()
  await page.getByTestId('day-next').click()
  await expect(text).not.toHaveText(today)
  await title.dblclick()
  await expect(text).toHaveText(today)
  // An arrow's double tap: two days on, no panel away.
  await page.getByTestId('day-next').dblclick()
  await expect(page.getByTestId('phone-header')).toBeVisible()
  await expect(page.getByTestId('phone-nav')).toBeVisible()
  expect(await kept(page)).toBeNull()
})

/** „Rozmiar tekstu” of the phone's settings (D863), then „Dziś” again. */
async function textSize(page: Page, label: string): Promise<void> {
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: label }).click()
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('block-shop')).toBeVisible()
}

test('wiersz „budżet pracy … · minimum regeneracji …” na telefonie („Zwykła”): cała szerokość, nad przyciskami (100, 115, 130 %)', async ({ page }) => {
  await open(page, 'normal')
  for (const label of ['100 %', '115 %', '130 %']) {
    if (label !== '100 %') await textSize(page, label)
    const summary = await boxOf(page, 'day-summary')
    const row = await page.getByTestId('day-summary').evaluate((el) => {
      const r = el.parentElement!.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    })
    // Its own row: as wide as the page's column (the words wrap only where the screen ends), the buttons under it.
    expect(summary.width, `${label}: the line's width`).toBeGreaterThanOrEqual(row.width - 1)
    // D978: the „?” is gone from the phone – the letters over the pool lanes (G E B C) open the legend, under the line.
    await expect(page.getByTestId('energy-legend-help')).toHaveCount(0)
    const help = await boxOf(page, 'energy-legend-toggle')
    expect(help.y, `${label}: the letters under the line`).toBeGreaterThanOrEqual(summary.y + summary.height - 0.5)
    if (await page.getByTestId('confirm-past').count()) expect((await boxOf(page, 'confirm-past')).y, `${label}: „Potwierdź” under the line`).toBeGreaterThanOrEqual(summary.y + summary.height - 0.5)
    await shotAt(page, label)
  }
})

/** At 130 % the panels away too – the screenshot of that state (`RD_SHOTS`). */
async function shotAt(page: Page, label: string): Promise<void> {
  if (label !== '130 %' || !SHOTS) return
  for (const id of ['phone-top-hide', 'pools-hide', 'phone-nav-hide']) await page.getByTestId(id).click()
  await expect(page.getByTestId('phone-nav-show')).toBeVisible()
  await page.getByTestId('day-summary').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await shot(page, 'telefon-schowane-130')
}

/** The boxes share more than half a pixel each way. */
const overlaps = (a: Box, b: Box) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5

test('schowane pule: zakładka tylko przy osi – nigdy nad kartą planu porannego ani wierszem budżetu nad osią; w środku widocznej osi (100 i 130 %)', async ({ page }) => {
  await open(page)
  await page.getByTestId('pools-hide').click()
  await expect(page.getByTestId('pools-show')).toBeVisible()
  for (const label of ['100 %', '130 %']) {
    if (label !== '100 %') await textSize(page, label)
    for (const where of ['góra', 'budżet', 'oś'] as const) {
      if (where === 'góra') await page.getByTestId('day-scroll').evaluate((el) => el.scrollTo(0, 0))
      else if (where === 'budżet') await page.getByTestId('day-summary').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      else await page.getByTestId('block-shop').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const at = `${label}, ${where}`
      const tab = await boxOf(page, 'pools-show')
      const axis = (await page.locator('[data-axis="true"]').first().boundingBox())!
      // The tab stands in the axis' gutter: never above the axis' top nor below its end.
      expect.soft(tab.y, `${at}: the tab under the axis' top`).toBeGreaterThanOrEqual(axis.y - 0.5)
      expect.soft(tab.y + tab.height, `${at}: the tab above the axis' end`).toBeLessThanOrEqual(axis.y + axis.height + 0.5)
      for (const id of ['day-summary-row', 'morning-plan']) expect.soft(overlaps(tab, await boxOf(page, id)), `${at}: the tab over ${id}`).toBe(false)
      expect.soft(Math.round(tab.x + tab.width), `${at}: the tab at the screen's edge`).toBe(await viewEdge(page))
      // The axis over the whole middle of the day's view: the tab in its middle.
      const view = await boxOf(page, 'day-scroll')
      const middle = view.y + view.height / 2
      if (where === 'oś' && axis.y <= middle - tab.height / 2 && axis.y + axis.height >= middle + tab.height / 2)
        expect.soft(Math.abs(tab.y + tab.height / 2 - middle), `${at}: the tab in the middle of the view`).toBeLessThanOrEqual(1)
    }
    await shot(page, `telefon-pule-schowane-${label.replace(' %', '')}`)
  }
})

test('nagłówek karty planu porannego na telefonie: żadne słowo nie łamie się w środku (100, 115, 130 %)', async ({ page }) => {
  await open(page)
  await expect(page.getByTestId('morning-plan-head')).toBeVisible()
  for (const label of ['100 %', '115 %', '130 %']) {
    if (label !== '100 %') await textSize(page, label)
    // Every word of the header's text on one line: its characters' boxes on one line top.
    const broken = await page.getByTestId('morning-plan-head').evaluate((head) => {
      const out: string[] = []
      const walk = document.createTreeWalker(head, NodeFilter.SHOW_TEXT)
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const text = n.textContent ?? ''
        for (const m of text.matchAll(/\S+/g)) {
          const range = document.createRange()
          range.setStart(n, m.index)
          range.setEnd(n, m.index + m[0].length)
          const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)))
          if (tops.size > 1) out.push(m[0])
        }
      }
      return out
    })
    expect.soft(broken, `${label}: words broken in the header`).toEqual([])
    // The header's buttons stay whole and inside the card.
    const card = await boxOf(page, 'morning-plan')
    for (const id of ['morning-toggle', 'worse-day']) if (await page.getByTestId(id).count()) inside(await boxOf(page, id), card, `${label}: ${id}`)
    if (label === '130 %' && SHOTS) {
      await page.getByTestId('morning-plan').evaluate((el) => el.scrollIntoView({ block: 'start' }))
      await shot(page, 'telefon-plan-130')
    }
  }
})
