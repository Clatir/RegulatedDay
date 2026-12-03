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

async function open(page: Page): Promise<void> {
  srv = await startPhoneServer()
  seedDrive(srv.drive, FOLDER, BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  await page.addInitScript((cfg) => void ((window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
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

  await page.getByTestId('phone-top-hide').click()
  await expect(page.getByTestId('phone-header')).toHaveCount(0)
  await expect(page.getByTestId('phone-sync')).toHaveCount(0)
  const top = (await page.getByTestId('phone-top-show').boundingBox())!
  expect(top.y).toBeLessThan(60)
  // The day's row stays (D848).
  await expect(page.getByTestId('day-title')).toBeVisible()

  await page.getByTestId('pools-hide').click()
  await expect(page.getByTestId('energy-track')).toHaveCount(0)
  const tab = (await page.getByTestId('pools-show').boundingBox())!
  expect(Math.round(tab.x + tab.width)).toBe(page.viewportSize()!.width)
  expect(tab.width).toBeCloseTo(26, 0)
  expect(tab.height).toBeCloseTo(64, 0)
  await expect(page.getByTestId('pools-show').locator('[data-testid^="pools-dot-"]')).toHaveCount(4)
  // The axis takes the strip's room (63 px less the 10 px left beside the tab).
  expect((await page.getByTestId('block-shop').boundingBox())!.width).toBeGreaterThan(tileWidth + 40)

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
  await expect(page.getByTestId('phone-header')).toHaveCount(0)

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
  await expect(page.getByTestId('phone-header')).toHaveCount(0)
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
  await expect(page.getByTestId('phone-header')).toHaveCount(0)
})
