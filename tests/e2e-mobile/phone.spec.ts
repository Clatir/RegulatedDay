// adapted from FI tests/e2e-mobile/phone.spec.ts @ adfd8dd
// The phone in a browser the size of an iPhone (TEL3): signing in (the app's own Azure registration, D807), the data folder
// found on OneDrive with its computers and confirmed (D811), its first copy, „Dziś” with the day a computer wrote, a change
// made on the phone going to OneDrive, the phone's presence there (`device: 'phone'`), the banner of versions (D815) and the
// notices planned for iOS (D806).
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'

let srv: PhoneServer
let today = ''

/** The computer's days: today a block of its own, tomorrow a fixed session waiting for „Zacznij” (its notice is ahead at any hour). */
const BLOCKS = {
  today: [{ id: 'pcblock', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' }],
  tomorrow: [{ id: 'tsess', categoryId: 'sesja', name: 'Sesja testowa', startMin: 15 * 60, durationMin: 30, fixed: true, origin: 'user' }]
}

async function prepare(page: Page, opts: { clientId?: string | null; pcVersion?: string; pcState?: string } = {}): Promise<void> {
  srv = await startPhoneServer()
  ;({ today } = seedDrive(srv.drive, FOLDER, BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: opts.pcVersion ?? '1.48.0', state: opts.pcState }))
  await page.addInitScript(
    (cfg) => {
      window.__RD_PHONE_TEST__ = cfg
    },
    { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', ...(opts.clientId === null ? {} : { clientId: opts.clientId ?? CLIENT }) }
  )
  page.on('pageerror', (e) => console.error('pageerror', e))
}

test.afterEach(async () => {
  await srv?.close()
})

async function connect(page: Page, pcVersion = '1.48.0'): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  // D811: the folder found by its rd.json, with the computer of its presence – confirmed by the user.
  await expect(page.getByTestId('phone-folder-0')).toContainText('Regulated Day')
  await expect(page.getByTestId('phone-folder-0')).toContainText('Dokumenty/Regulated Day')
  await expect(page.getByTestId('phone-folder-0-devices')).toContainText(`PC-DOM (${pcVersion})`)
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  await expect(page.getByTestId('page-today')).toBeVisible()
}

/** The requests (sprawy) on the fake OneDrive – the computer's view of the folder. */
const driveRequests = () =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith('requests/'))
    .map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)

test('logowanie, wybór folderu, „Dziś” z dniem zapisanym przez komputer, zmiana z telefonu na OneDrive', async ({ page }) => {
  await prepare(page)
  const errors: string[] = []
  // With the resource's address (WebKit of Playwright ≥ 1.66 asks for /favicon.ico and its text names no address, T6313).
  page.on('console', (m) => m.type() === 'error' && errors.push(`${m.text()} ${m.location().url}`))
  await connect(page)
  // The computer's block on the phone's axis; the window in one column – no side menu (TEL3).
  await expect(page.getByTestId('block-pcblock')).toContainText('Raport z komputera')
  await expect(page.getByTestId('main-window')).toHaveAttribute('data-compact', 'true')
  await expect(page.getByTestId('nav-today')).toHaveCount(0)
  // A tap on the block: its panel over the whole axis (no room beside it on a phone); Esc closes it.
  const tile = page.getByTestId('block-pcblock')
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  await expect(page.getByTestId('phone-block-panel').getByTestId('block-name')).toHaveValue('Raport z komputera')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('phone-block-panel')).toHaveCount(0)
  // The phone's own change through the bar's quick capture goes to OneDrive (the bar folded to one line – D827: unfolded first).
  await page.getByTestId('bar-phone-open').click()
  await page.getByTestId('bar-quick').click()
  await page.getByTestId('bar-quick-title').fill('Kupić baterie')
  await page.getByTestId('bar-quick-title').press('Enter')
  await expect.poll(() => driveRequests().map((r) => r.title), { timeout: 30_000 }).toContain('Kupić baterie')
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 30_000 })
  // The computers see the phone: its presence on OneDrive with `device: 'phone'` (T4001, T4010).
  await expect
    .poll(() => {
      const f = srv.drive.files(FOLDER).find((x) => /^\.presence\/iphone-[0-9a-f]{6}\.json$/.test(x))
      return f ? (JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as { device?: string; name?: string }) : null
    }, { timeout: 30_000 })
    .toMatchObject({ device: 'phone', name: 'iPhone' })
  // The next week's notices given to iOS: „za 5 min” before tomorrow's fixed session (D806).
  await expect.poll(() => page.evaluate(() => window.__RD_NOTICES__?.planned.map((n) => n.title) ?? []), { timeout: 15_000 }).toContain('Sesja testowa o 15:00')
  // The phone's settings: the switch of notifications and the line for what only a computer sets (D812).
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await expect(page.getByTestId('phone-settings-folder')).toContainText('Regulated Day')
  await expect(page.getByTestId('phone-pc-only')).toBeVisible()
  await page.getByTestId('phone-notify').click()
  await expect.poll(() => page.evaluate(() => window.__RD_NOTICES__?.planned.length ?? -1)).toBe(0)
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('block-pcblock')).toBeVisible()
  expect(errors.filter((e) => !/favicon/.test(e))).toEqual([])
})

test('start z kopii na telefonie: bez ponownego logowania, „Dziś” od razu', async ({ page }) => {
  await prepare(page)
  await connect(page)
  await page.reload()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  await expect(page.getByTestId('block-pcblock')).toContainText('Raport z komputera')
  expect(srv.drive.read(`${FOLDER}/${paths.day(today)}`)).toContain('pcblock')
})

test('start z zapisanym kontem i folderem bez kopii: ekran od razu (start, pierwsza kopia), zanim OneDrive odpowie (przegląd TEL3)', async ({ page }) => {
  await prepare(page)
  const folder = { id: srv.drive.find(FOLDER)!.id, name: 'Regulated Day', path: FOLDER }
  await page.addInitScript(
    (v) => {
      localStorage.setItem('rd.phone.auth', JSON.stringify({ clientId: v.client, refreshToken: 'refresh-1', account: 'konto@example.com', accountId: 'user-1' }))
      localStorage.setItem('rd.phone.folder', JSON.stringify(v.folder))
    },
    { client: CLIENT, folder }
  )
  const logs: string[] = []
  page.on('console', (m) => logs.push(m.text()))
  const release = srv.hold()
  await page.goto(`${srv.url}/index.html`)
  // The first copy's screen while OneDrive has not answered yet – never an empty page; the start's line for CI with it.
  await expect(page.getByTestId('phone-first-sync')).toBeVisible()
  await expect.poll(() => logs).toContain('RD_PHONE_BOOT_OK')
  release()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  await expect(page.getByTestId('block-pcblock')).toContainText('Raport z komputera')
})

test('obecny komputer sprzed obsługi telefonu – baner, zapis działa dalej (D815)', async ({ page }) => {
  await prepare(page, { pcVersion: '1.47.0', pcState: 'used' })
  // Its presence fresh: the computer is present now.
  const at = Date.now()
  srv.drive.put(`${FOLDER}/${paths.presence('pc-dom')}`, JSON.stringify({ format: 1, computer: 'pc-dom', name: 'PC-DOM', appVersion: '1.47.0', rulesVersion: 1, lastPresence: at, state: 'used', seenLeader: 'pc-dom', settled: true, lastEvents: {}, writtenAt: at }))
  await connect(page, '1.47.0')
  await expect(page.getByTestId('phone-version-banner')).toHaveAttribute('data-kind', 'old')
  await expect(page.getByTestId('phone-version-banner')).toContainText('PC-DOM')
})

test('bez rejestracji Azure w buildzie: tekst zamiast logowania (D807)', async ({ page }) => {
  await prepare(page, { clientId: null })
  await page.goto(`${srv.url}/index.html`)
  await expect(page.getByTestId('phone-no-client')).toContainText('rejestracji w Azure')
  await expect(page.getByTestId('phone-signin')).toHaveCount(0)
})
