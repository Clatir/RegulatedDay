// Machine acceptance RD-tel03: shared helpers (the phone web app on the fake OneDrive, the rich data of `przegladPhone.ts`).
import { expect, type Locator, type Page } from '@playwright/test'
export { openPhone, go, foldMorning, closePhones, backgroundBlock } from '../../../e2e-mobile/przegladPhone'

export const FOLDER = 'Dokumenty/Regulated Day'
export const SHOTS = 'test-results/odbior-maszynowy/RD-tel03'

export async function shot(page: Page, name: string): Promise<string> {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity)).catch(() => undefined)
  const p = `${SHOTS}/${name}.png`
  await page.screenshot({ path: p })
  return p
}

export const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

export async function bx(page: Page, id: string, n = 0): Promise<{ x: number; y: number; w: number; h: number; bottom: number; right: number }> {
  return page.evaluate(
    ([testId, i]) => {
      const e = document.querySelectorAll(`[data-testid="${testId}"]`)[i as number]
      if (!e) throw new Error('no ' + testId)
      const r = e.getBoundingClientRect()
      return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right }
    },
    [id, n] as const
  )
}

export interface Finger {
  down: (x: number, y: number) => Promise<void>
  move: (x: number, y: number, steps?: number) => Promise<void>
  up: () => Promise<void>
  tap: (x: number, y: number) => Promise<void>
}

/** One finger: real touches through the CDP (Chromium). */
export async function finger(page: Page): Promise<Finger> {
  let at = { x: 0, y: 0 }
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
    tap: async (x, y) => {
      await send('touchStart', [{ x, y, id: 0 }])
      await send('touchEnd', [])
    }
  }
}

export async function pointOf(tile: Locator, dy?: number): Promise<{ x: number; y: number }> {
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }))
  const box = (await tile.boundingBox())!
  return { x: box.x + Math.min(40, box.width / 3), y: box.y + (dy ?? box.height / 2) }
}

/** A finger held still on `tile` until it is held (`data-held`). */
export async function hold(f: Finger, tile: Locator, dy?: number, held: Locator = tile): Promise<{ x: number; y: number }> {
  const p = await pointOf(tile, dy)
  await f.down(p.x, p.y)
  await expect(held).toHaveAttribute('data-held', 'true')
  return p
}

/** The blocks of a day as the fake OneDrive has them. */
export function dayBlocks(srv: { drive: { read: (p: string) => string | null | undefined } }, rel: string): Array<Record<string, unknown>> {
  const raw = srv.drive.read(`${FOLDER}/${rel}`)
  if (!raw) return []
  return ((JSON.parse(raw) as { blocks?: Array<Record<string, unknown>> }).blocks ?? [])
}

/** Hit-test: the test id of the nearest ancestor with one at (x, y). */
export const hitAt = (page: Page, x: number, y: number): Promise<string | null> =>
  page.evaluate(([x, y]) => (document.elementFromPoint(x!, y!) as HTMLElement | null)?.closest('[data-testid]')?.getAttribute('data-testid') ?? null, [x, y] as const)
