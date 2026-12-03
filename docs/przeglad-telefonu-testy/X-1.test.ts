// Docelowy katalog: tests/e2e-mobile/ (np. tests/e2e-mobile/conflict.spec.ts – Playwright, nie vitest).
// Uruchomienie (po npm run build:mobile:e2e): npx playwright test -c playwright.mobile.config.ts tests/e2e-mobile/conflict.spec.ts
// Na fa5417cc (Chromium) pada:
//   Error: expect(received).toEqual(expected) // deep equality
//   -   "kept": "Wymienić filtr w kuchni",
//   -   "tutaj": "Wymienić filtr w kuchni",
//   +   "kept": "Wymienić filtr wody",
//   +   "tutaj": "Wymienić filtr wody",
// (kopia requests/<id>-IPHONE-<czas>.json ma tytuł z telefonu, plik – z komputera; na telefonie „tutaj” pokazuje wersję
// komputera, a „Zostaw moje” zostawia na OneDrive wersję komputera i usuwa kopię z wersją telefonu.)
import { expect, test, type Page } from '@playwright/test'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
let srv: PhoneServer

async function prepare(page: Page): Promise<void> {
  srv = await startPhoneServer()
  seedDrive(srv.drive, FOLDER, { today: [] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  await page.addInitScript((cfg) => {
    window.__RD_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
}

test.afterEach(async () => {
  await srv?.close()
})

const reqFiles = () => srv.drive.files(FOLDER).filter((f) => f.startsWith('requests/'))
const titleOf = (rel: string) => (JSON.parse(srv.drive.read(`${FOLDER}/${rel}`)!) as { title?: string }).title

test('konflikt na telefonie: „tutaj” = wersja telefonu, „Zostaw moje” zostawia zmianę telefonu', async ({ page }) => {
  test.setTimeout(240_000)
  await prepare(page)
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
  await page.getByTestId('bar-quick').click()
  await page.getByTestId('bar-quick-title').fill('Wymienić filtr')
  await page.getByTestId('bar-quick-title').press('Enter')
  await expect.poll(() => reqFiles().map(titleOf), { timeout: 30_000 }).toContain('Wymienić filtr')
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 30_000 })
  const rel = reqFiles().find((f) => titleOf(f) === 'Wymienić filtr')!
  // Offline: the phone changes the title.
  srv.drive.offline = true
  await page.getByTestId('phone-nav-requests').click()
  const field = page.getByTestId('case-title').first()
  await expect(field).toHaveValue('Wymienić filtr')
  await field.fill('Wymienić filtr w kuchni')
  await field.press('Enter')
  await expect.poll(async () => Number(await page.getByTestId('phone-sync').getAttribute('data-pending')), { timeout: 15_000 }).toBeGreaterThan(0)
  // Meanwhile the computer changes it on OneDrive.
  const v = JSON.parse(srv.drive.read(`${FOLDER}/${rel}`)!) as Record<string, unknown>
  srv.drive.put(`${FOLDER}/${rel}`, JSON.stringify({ ...v, title: 'Wymienić filtr wody', updatedAt: Date.now() }, null, 2))
  srv.drive.offline = false
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect.poll(() => reqFiles().filter((f) => f.includes('-IPHONE-')).length, { timeout: 30_000 }).toBe(1)
  const copy = reqFiles().find((f) => f.includes('-IPHONE-'))!
  console.log('copy', copy, 'copy title', titleOf(copy), 'file title', titleOf(rel))
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('banner-questions')).toBeVisible({ timeout: 120_000 })
  await page.getByTestId('questions-open').click()
  const dlg = page.getByTestId('questions')
  const text = (await dlg.innerText()).replace(/\s+/g, ' ')
  console.log('dialog:', text)
  // On the phone „tutaj” should be what was typed here.
  const tutaj = /tutaj: (.*?) tam:/.exec(text)?.[1] ?? ''
  const answer = dlg.getByRole('button', { name: 'Zostaw moje' })
  await answer.click()
  await expect.poll(() => (srv.drive.files(FOLDER).includes(copy) ? 'copy-left' : titleOf(rel)), { timeout: 30_000 }).not.toBe('copy-left')
  const kept = titleOf(rel)
  console.log('tutaj=', tutaj, 'kept after Zostaw moje=', kept)
  expect({ tutaj, kept }).toEqual({ tutaj: 'Wymienić filtr w kuchni', kept: 'Wymienić filtr w kuchni' })
})
