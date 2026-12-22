// Machine acceptance RD-tel02: shared helpers (phone app on the fake OneDrive).
import { expect, type Page } from '@playwright/test'
import { startPhoneServer, seedDrive, type PhoneServer } from '../../../e2e-mobile/server'
import { pinClock, runDayAt } from '../../../e2e-mobile/clock'
export { runDayAt }

export const FOLDER = 'Dokumenty/Regulated Day'
export const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
export const SHOTS = 'test-results/odbior-maszynowy/RD-tel02'

export const servers: PhoneServer[] = []
export async function closeAll(): Promise<void> {
  for (const s of servers.splice(0)) await s.close()
}

export const BLOCKS = {
  today: [
    { id: 'pcblock', categoryId: 'inne', name: 'Raport z komputera', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'pc2', categoryId: 'analiza', name: 'Analiza danych', startMin: 12 * 60, durationMin: 90, fixed: false, origin: 'user' }
  ],
  tomorrow: [{ id: 'tsess', categoryId: 'sesja', name: 'Sesja testowa', startMin: 15 * 60, durationMin: 30, fixed: true, origin: 'user' }]
}

export async function prepare(page: Page, opts: { blocks?: typeof BLOCKS; pcVersion?: string; pcState?: string; phoneVersion?: string; minute?: number; insets?: boolean; lanes?: boolean; density?: 'normal' | 'dense'; keyboard?: boolean } = {}): Promise<{ srv: PhoneServer; today: string }> {
  const srv = await startPhoneServer()
  servers.push(srv)
  const now = opts.minute != null ? runDayAt(opts.minute) : Date.now()
  const { today } = seedDrive(srv.drive, FOLDER, opts.blocks ?? BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: opts.pcVersion ?? '1.48.0', state: opts.pcState }, now)
  if (opts.minute != null) await pinClock(page, now)
  if (opts.insets) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 47, bottom: 34, left: 0, right: 0 } } as never)
  }
  await page.addInitScript(
    (cfg) => {
      ;(window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg
    },
    { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: opts.phoneVersion ?? '1.48.0', clientId: CLIENT }
  )
  if (opts.lanes) await page.addInitScript(() => localStorage.setItem('rd.phone.prefs', JSON.stringify({ energyLanes: true })))
  if (opts.density) await page.addInitScript((v) => { if (!localStorage.getItem('rd.phone.density')) localStorage.setItem('rd.phone.density', v) }, opts.density)
  if (opts.keyboard) await page.addInitScript(() => {
    const vv = new EventTarget() as EventTarget & Record<string, unknown>
    let kb = 0
    Object.defineProperties(vv, {
      height: { get: () => window.innerHeight - kb },
      width: { get: () => window.innerWidth },
      offsetTop: { value: 0 }, offsetLeft: { value: 0 }, pageTop: { value: 0 }, pageLeft: { value: 0 }, scale: { value: 1 }
    })
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    ;(window as unknown as { __setKb: (px: number) => void }).__setKb = (px) => { kb = px; vv.dispatchEvent(new Event('resize')) }
  })
  page.on('pageerror', (e) => console.error('pageerror', e))
  return { srv, today }
}

export async function connect(page: Page, srv: PhoneServer): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await expect(page.getByTestId('phone-folder-0')).toContainText('Regulated Day')
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible({ timeout: 30_000 })
}

export async function shot(page: Page, name: string): Promise<string> {
  const p = `${SHOTS}/${name}.png`
  await page.screenshot({ path: p })
  return p
}

export async function foldMorning(page: Page): Promise<void> {
  const toggle = page.getByTestId('morning-toggle')
  if ((await toggle.count()) && (await toggle.getAttribute('aria-expanded')) === 'true') await toggle.click()
}

export const setKeyboard = (page: Page, px: number) => page.evaluate((h) => (window as unknown as { __setKb: (px: number) => void }).__setKb(h), px)

export async function box(page: Page, id: string): Promise<{ x: number; y: number; width: number; height: number }> {
  const b = await page.getByTestId(id).first().boundingBox()
  if (!b) throw new Error(`no box: ${id}`)
  return b
}

/** „Więcej → Telefon i synchronizacja”. */
export async function openPhoneSettings(page: Page): Promise<void> {
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await expect(page.getByTestId('phone-settings')).toBeVisible()
}

export async function textSize(page: Page, label: string): Promise<void> {
  await openPhoneSettings(page)
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: label }).click()
}

/** Horizontal overflow of the page and of every scroller in it (px beyond its client width). */
export async function sideOverflow(page: Page): Promise<Array<{ what: string; over: number }>> {
  return page.evaluate(() => {
    const out: Array<{ what: string; over: number }> = []
    const root = document.scrollingElement!
    if (root.scrollWidth > root.clientWidth + 1) out.push({ what: 'page', over: root.scrollWidth - root.clientWidth })
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
      const s = getComputedStyle(el)
      if (!/(auto|scroll)/.test(s.overflowX)) continue
      if (el.scrollWidth > el.clientWidth + 1) out.push({ what: (el.dataset.testid ?? el.tagName) + '.' + el.className.toString().slice(0, 40), over: el.scrollWidth - el.clientWidth })
    }
    return out
  })
}

/** Elements with a test id whose box leaves the layout viewport sideways. */
export async function outOfScreen(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const w = document.documentElement.clientWidth
    const out: string[] = []
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('button, [role="radio"], input, select'))) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      const st = getComputedStyle(el)
      if (st.visibility === 'hidden') continue
      // Inside a horizontal scroller on purpose (week columns, chips): skip.
      let p: HTMLElement | null = el.parentElement, scroller = false
      while (p) { if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) { scroller = true; break } p = p.parentElement }
      if (scroller) continue
      if (r.left < -1 || r.right > w + 1) out.push(`${el.dataset.testid ?? el.textContent?.slice(0, 20)} [${Math.round(r.left)}..${Math.round(r.right)} / ${w}]`)
    }
    return out
  })
}
