// Target: tests/e2e-mobile/ (e.g. as a test of tel4.spec.ts – the same prepare/connect).
// Run (after npm run build:mobile:e2e): npx playwright test -c playwright.mobile.config.ts tests/e2e-mobile/<file> (WebKit: RD_PHONE_BROWSER=webkit)
// On fa5417cc it fails: Expected substring: not "Esc" / Received string: "Zapisze się, gdy opuścisz panel · Esc – odrzuć"
// X-6: „+ Blok” in „Dziś” on the phone – the sheet's hint names Esc (no key of an iPhone; the note's hint lost it on the phone – T4266,
// the week's new block too – NewBlockPopover `compact`); „×” and the backdrop save the draft as it stands (D461) – the hint says so.
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
let srv: PhoneServer
let today = ''
const BLOCKS = {
  today: [
    { id: 'pcblock', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'shop', categoryId: 'inne', name: 'Zakupy', startMin: 20 * 60, durationMin: 45, fixed: false, origin: 'user' }
  ]
}

async function prepare(page: Page): Promise<void> {
  srv = await startPhoneServer()
  ;({ today } = seedDrive(srv.drive, FOLDER, BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' }))
  await page.addInitScript((cfg) => void (window.__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
}

test.afterEach(async () => {
  await srv?.close()
})

async function connect(page: Page): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  await expect(page.getByTestId('block-pcblock')).toBeVisible()
}

/** The ids of today's blocks as the fake OneDrive has them now. */
const blockIds = (): string[] => {
  const raw = srv.drive.read(`${FOLDER}/${paths.day(today)}`)
  return raw ? ((JSON.parse(raw) as { blocks?: Array<{ id: string }> }).blocks ?? []).map((b) => b.id) : []
}

test('X-6: „+ Blok” na telefonie – podpowiedź szkicu bez „Esc”; „×” zapisuje blok, „Cofnij” w dymku go wyjmuje', async ({ page }) => {
  await prepare(page)
  await connect(page)
  await page.getByTestId('day-add').click()
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  const hint = page.getByTestId('block-draft-hint')
  await expect(hint).toBeVisible()
  // No Esc on an iPhone: the hint says only what the phone can do (as the note's, T4266, and the week's new block).
  expect(await hint.textContent()).not.toContain('Esc')
  // D461 as it stands: „×” leaves the draft – saved; „Dodano blok · Cofnij” takes it out again.
  await page.getByTestId('phone-sheet-close').click()
  await expect(sheet).toHaveCount(0)
  await expect.poll(() => blockIds().length).toBe(3)
  await page.getByTestId('toast-action').click()
  await expect.poll(() => blockIds()).toEqual(['pcblock', 'shop'])
})
