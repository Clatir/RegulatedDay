// D883 (TELN4) on the phone: on „Dziś” the top (the sync line and the bar „Teraz”), the strip of the pools G E B C and the menu at the bottom can be
// put away – a handle on each panel's edge (a pill, a hit area of 44 pt) or a swipe of a finger on the panel toward the screen's nearest edge;
// away, a handle by that edge brings it back (a tap or a drag toward the middle). The state stays on the phone across a start. A swipe on the axis
// puts nothing away (it scrolls, as before – TEL6). Chromium takes real touches (CDP), WebKit pointer events of a touch dispatched to the page.
// Run after `npm run build:mobile:e2e`; WebKit: RD_PHONE_BROWSER=webkit. `RD_SHOTS=<folder>` saves the states.
import { expect, test, type Page } from '@playwright/test'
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
  if (density) await page.addInitScript((v) => localStorage.setItem('rd.phone.density', v), density)
  page.on('pageerror', (e) => console.error('pageerror', e))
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

test('uchwyty paneli „Dziś”: dotknięcie chowa górę, pule i dolne menu; zostają uchwyty przy krawędziach; stan zostaje po ponownym starcie', async ({ page }) => {
  await open(page)
  for (const id of ['phone-top-hide', 'pools-hide', 'phone-nav-hide']) {
    await expect(page.getByTestId(id)).toBeVisible()
    const hit = await hitOf(page, id)
    expect(hit.width, id).toBeGreaterThanOrEqual(44)
    expect(hit.height, id).toBeGreaterThanOrEqual(44)
  }
  expect((await page.getByTestId('phone-top-hide').boundingBox())!.width).toBeCloseTo(44, 0)
  expect((await page.getByTestId('pools-hide').boundingBox())!.height).toBeCloseTo(44, 0)
  await shot(page, 'telefon-widoczne')
  const tileWidth = (await page.getByTestId('block-shop').boundingBox())!.width
  const stripWidth = (await page.getByTestId('energy-track').boundingBox())!.width

  await page.getByTestId('phone-top-hide').click()
  await expect(page.getByTestId('phone-header')).toBeHidden()
  await expect(page.getByTestId('phone-sync')).toHaveCount(0)
  const top = (await page.getByTestId('phone-top-show').boundingBox())!
  expect(top.y).toBeLessThan(60)
  // The day's row stays (D848).
  await expect(page.getByTestId('day-title')).toBeVisible()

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
  const nav = (await page.getByTestId('phone-nav-show').boundingBox())!
  expect(nav.y + nav.height).toBeLessThanOrEqual(page.viewportSize()!.height)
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

  // The menu at the bottom: a swipe down (begun on its strip, beside the handle).
  const grip = (await page.getByTestId('phone-nav-grip').boundingBox())!
  await f.swipe(grip.x + 30, grip.y + grip.height / 2, 0, 40)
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

test('pola dotyku uchwytów (44 pt) nie leżą na osi, na linii paska, na „+” ani pod paskiem stanu – każde w swoim pasie (D883 p. 5)', async ({ page }) => {
  await open(page)
  // Shown: the top's handle in its strip under the bar – the bar's line stays the bar's (its tap unfolds it, D827).
  inside(await hitBox(page, 'phone-top-hide'), await boxOf(page, 'phone-top-grip'), 'phone-top-hide')
  await hitReached(page, 'phone-top-hide')
  const line = await boxOf(page, 'bar-phone-open')
  const handle = await boxOf(page, 'phone-top-hide')
  expect.soft(await under(page, handle.x + handle.width / 2, line.y + line.height - 2, 'bar-phone-open')).toBe(true)
  // The menu's handle in its strip above the menu – „+” and the menu's places stay theirs.
  inside(await hitBox(page, 'phone-nav-hide'), await boxOf(page, 'phone-nav-grip'), 'phone-nav-hide')
  await hitReached(page, 'phone-nav-hide')
  // The upper arc of the round „+” (2 px inside it): a tap there is „+”'s.
  const plus = await boxOf(page, 'phone-nav-quick')
  const r = plus.width / 2
  for (const dx of [-12, 0, 12]) {
    const x = plus.x + r + dx
    const y = plus.y + r - Math.sqrt(r * r - dx * dx) + 2
    expect.soft(await under(page, x, y, 'phone-nav-quick'), `„+” at ${Math.round(x)},${Math.round(y)}`).toBe(true)
  }
  // The pools' handle in the strip of the pools, never on the axis: its area of 44 pt starts at the strip's edge and, where the strip is narrower (34 px on „Gęsta”), ends in the page's
  // own right padding (16 px) – nothing stands there.
  const strip = await boxOf(page, 'pools-panel')
  inside(await hitBox(page, 'pools-hide'), { ...strip, width: strip.width + Math.max(0, 46 - strip.width) }, 'pools-hide')

  await page.getByTestId('phone-top-hide').click()
  await page.getByTestId('pools-hide').click()
  await page.getByTestId('phone-nav-hide').click()
  await expect(page.getByTestId('phone-nav-show')).toBeVisible()
  // Away: the top's handle in its row under the status bar (no part of it where iOS takes the taps), nothing over the day's row below.
  inside(await hitBox(page, 'phone-top-show'), await boxOf(page, 'phone-top-away'), 'phone-top-show')
  await hitReached(page, 'phone-top-show')
  // The menu's handle in its row above the home indicator – nothing over the day above it.
  inside(await hitBox(page, 'phone-nav-show'), await boxOf(page, 'phone-nav-away'), 'phone-nav-show')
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
    const help = await boxOf(page, 'energy-legend-help')
    expect(help.y, `${label}: „?” under the line`).toBeGreaterThanOrEqual(summary.y + summary.height - 0.5)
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
