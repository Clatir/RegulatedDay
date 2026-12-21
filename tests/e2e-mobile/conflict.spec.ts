// P-6 (review X-1, D836, T4480–T4484): the phone's question of its own conflict copy. The phone changed a task without network,
// the computer changed the same field on OneDrive meanwhile – OneDrive keeps the computer's version, the phone's goes beside it
// as `-IPHONE-`. On the phone the copy is „mine”: its value stands by „ten telefon”, the computer's by its name, and „Zostaw:
// ten telefon” (the buttons named by the sides too, T4654) leaves the phone's change on OneDrive (before: „tutaj” showed the
// computer's and „Zostaw moje” kept it).
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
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

test('konflikt na telefonie: „ten telefon” = wersja telefonu, komputer po nazwie; „Zostaw: ten telefon” zostawia zmianę telefonu', async ({ page }) => {
  test.setTimeout(240_000)
  await prepare(page)
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
  // A task of the phone's own through „+” (the quick entry sheet), sent to OneDrive.
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-title').fill('Wymienić filtr')
  await page.getByTestId('quick-title').press('Enter')
  await expect(page.getByTestId('phone-quick-sheet')).toHaveCount(0)
  await expect.poll(() => reqFiles().map(titleOf), { timeout: 30_000 }).toContain('Wymienić filtr')
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 30_000 })
  const rel = reqFiles().find((f) => titleOf(f) === 'Wymienić filtr')!
  // Offline: the phone changes the title.
  srv.drive.offline = true
  await page.getByTestId('phone-nav-requests').click()
  // The phone (D877, T4607): the words open the sprawa – its title is a field only there.
  await page.getByTestId('case-title-text').first().tap()
  const field = page.getByTestId('case-title').first()
  await expect(field).toHaveValue('Wymienić filtr')
  await field.fill('Wymienić filtr w kuchni')
  await field.press('Enter')
  await expect.poll(async () => Number(await page.getByTestId('phone-sync').getAttribute('data-pending')), { timeout: 15_000 }).toBeGreaterThan(0)
  // Meanwhile the computer changes it on OneDrive (its save names it – `updatedBy`).
  const v = JSON.parse(srv.drive.read(`${FOLDER}/${rel}`)!) as Record<string, unknown>
  srv.drive.put(`${FOLDER}/${rel}`, JSON.stringify({ ...v, title: 'Wymienić filtr wody', updatedAt: Date.now(), updatedBy: 'pc-dom' }, null, 2))
  srv.drive.offline = false
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect.poll(() => reqFiles().filter((f) => f.includes('-IPHONE-')).length, { timeout: 30_000 }).toBe(1)
  const copy = reqFiles().find((f) => f.includes('-IPHONE-'))!
  expect({ copy: titleOf(copy), file: titleOf(rel) }).toEqual({ copy: 'Wymienić filtr w kuchni', file: 'Wymienić filtr wody' })
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('banner-questions')).toBeVisible({ timeout: 120_000 })
  await page.getByTestId('questions-open').click()
  const dlg = page.getByTestId('questions')
  const text = (await dlg.innerText()).replace(/\s+/g, ' ')
  expect(text).toContain('ten telefon: Wymienić filtr w kuchni')
  expect(text).toContain('PC-DOM: Wymienić filtr wody')
  expect(text).not.toContain('tutaj:')
  expect(text).not.toContain('innego komputera')
  await expect(dlg.getByRole('button', { name: 'Przyjmij: PC-DOM' })).toBeVisible()
  await dlg.getByRole('button', { name: 'Zostaw: ten telefon' }).click()
  await expect.poll(() => (srv.drive.files(FOLDER).includes(copy) ? 'copy-left' : titleOf(rel)), { timeout: 30_000 }).toBe('Wymienić filtr w kuchni')
})
