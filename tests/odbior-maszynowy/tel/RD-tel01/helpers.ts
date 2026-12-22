// Machine acceptance RD-tel01: shared helpers (phone app on the fake OneDrive).
import { expect, type Page } from '@playwright/test'
import { startPhoneServer, seedDrive, type PhoneServer } from '../../../e2e-mobile/server'
import { pinClock, runDayAt } from '../../../e2e-mobile/clock'
export { runDayAt }

export const FOLDER = 'Dokumenty/Regulated Day'
export const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
export const SHOTS = 'test-results/odbior-maszynowy/RD-tel01'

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

export async function prepare(page: Page, opts: { blocks?: typeof BLOCKS; pcVersion?: string; pcState?: string; phoneVersion?: string; minute?: number; insets?: boolean } = {}): Promise<{ srv: PhoneServer; today: string }> {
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
