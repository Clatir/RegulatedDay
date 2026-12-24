// D1122 on the phone: „Imię: treść” in „Do Skrzynki” of the menu makes a request with „Cofnij” in the message; „+ Prośba do kolejki” of the bar
// „Teraz” opens the bar's own field with the people's buttons – every button at least 44 to a finger, nothing wider than the screen at 390 and
// 320 px and at the text size 130 %. Run after `npm run build:mobile:e2e`. `RD_SHOTS=<folder>` saves the states.
import type { Locator, Page } from '@playwright/test'
import { runDayAt, TEST_MINUTE } from '../helpers/testClock'
import { pinClock } from './clock'
import { expect, test } from './page-errors'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = process.env.RD_SHOTS

let srv: PhoneServer

async function open(page: Page): Promise<void> {
  srv = await startPhoneServer()
  const now = runDayAt(TEST_MINUTE)
  seedDrive(srv.drive, FOLDER, { today: [] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.71.0' }, now)
  const rd = JSON.parse(srv.drive.read(`${FOLDER}/rd.json`)!) as Record<string, unknown>
  srv.drive.put(`${FOLDER}/rd.json`, JSON.stringify({ ...rd, people: [{ id: 'ola', name: 'Ola', archived: false }, { id: 'marek', name: 'Marek', archived: false }, { id: 'ania', name: 'Ciocia Ania', archived: false }] }))
  await pinClock(page, now)
  await page.addInitScript((cfg) => void ((window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.71.0', clientId: CLIENT })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  await expect(page.getByTestId('day-add')).toBeVisible()
}

test.afterEach(async () => {
  await srv?.close()
})

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${SHOTS}/prosba-tel-${name}.png` })
}

/** Every one takes a finger 44 high (in „Gęsta” it looks 30 and reaches out, D898), lies within the screen's width and cuts no word. */
async function fits(page: Page, all: Locator): Promise<void> {
  const width = await page.evaluate(() => window.innerWidth)
  for (const el of await all.all()) {
    await el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    const box = (await el.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5)
    const found = await el.evaluate((e) => {
      const r = e.getBoundingClientRect()
      const x = r.left + r.width / 2
      const mid = r.top + r.height / 2
      return { reach: [-21, 0, 21].map((dy) => e.contains(document.elementFromPoint(x, mid + dy))), cut: [e, ...e.querySelectorAll('*')].some((c) => getComputedStyle(c).overflow !== 'visible' && c.scrollWidth > c.clientWidth + 1) }
    })
    expect(found).toEqual({ reach: [true, true, true], cut: false })
  }
}

const sprawy = () => srv.drive.files(`${FOLDER}/requests`).map((name) => JSON.parse(srv.drive.read(`${FOLDER}/requests/${name}`)!) as { kind?: string; person?: string; note?: string })
const requests = () => sprawy().map((r) => [r.kind, r.person, r.note])

/** „Do Skrzynki” of the menu: the line, the buttons, the save and „Cofnij” of its message. */
async function sheet(page: Page, size: string): Promise<void> {
  await page.getByTestId('phone-nav-quick').click()
  const quick = page.getByTestId('phone-quick-sheet')
  await quick.getByTestId('quick-title').fill('Ola: sprawdzić umowę 10m @jutro')
  await expect(quick.getByTestId('quick-preview')).toHaveText('Prośba: Ola · Wykonać: jutro · 10 min')
  await expect(quick.getByTestId('quick-people').locator('button')).toHaveText(['Ola', 'Marek', 'Ciocia Ania', 'bez osoby'])
  await fits(page, quick.getByTestId('quick-people').locator('button'))
  await shot(page, `skrzynka-${size}`)
  // „bez osoby” stays with the text when the sheet closes.
  await quick.getByTestId('quick-person-none').click()
  await quick.getByTestId('phone-quick-close').click()
  await expect(quick).toHaveCount(0)
  await page.getByTestId('phone-nav-quick').click()
  await expect(quick.getByTestId('quick-preview')).toHaveText('Prośba: bez osoby · Wykonać: jutro · 10 min')
  await quick.getByTestId('quick-person-marek').click()
  await expect(quick.getByTestId('quick-title')).toHaveValue('Marek: sprawdzić umowę 10m @jutro')
  await quick.getByTestId('quick-save').click()
  await expect(quick).toHaveCount(0)
  await expect.poll(requests, { timeout: 30_000 }).toEqual([['request', 'marek', 'sprawdzić umowę']])
  const said = page.locator('[data-toast]').filter({ hasText: 'Dodano prośbę: Marek – sprawdzić umowę' })
  await expect(said).toBeVisible()
  await shot(page, `skrzynka-po-${size}`)
  await said.getByRole('button', { name: 'Cofnij' }).click()
  await expect.poll(requests, { timeout: 30_000 }).toEqual([])
}

/** „+ Prośba do kolejki” of the bar „Teraz” unfolded: the bar's field with the buttons, the bar's line with „Cofnij”. */
async function bar(page: Page, size: string): Promise<void> {
  await page.getByTestId('bar-phone-open').click()
  await page.getByTestId('bar-group-more').click()
  await page.getByTestId('bar-group-request').click()
  await page.getByTestId('bar-request-queue').click()
  const field = page.getByTestId('bar-quick-title')
  await expect(field).toBeVisible()
  await expect(page.getByTestId('bar-quick-preview')).toHaveText('Prośba: bez osoby')
  await field.fill('klucze')
  await fits(page, page.getByTestId('quick-people').locator('button'))
  await page.getByTestId('quick-person-ola').click()
  await expect(field).toHaveValue('Ola: klucze')
  await expect(page.getByTestId('bar-quick-preview')).toHaveText('Prośba: Ola')
  await shot(page, `pasek-${size}`)
  await field.press('Enter')
  await expect.poll(requests, { timeout: 30_000 }).toEqual([['request', 'ola', 'klucze']])
  const line = page.getByText('Dodano prośbę: Ola – klucze')
  await expect(line.first()).toBeVisible()
  await shot(page, `pasek-po-${size}`)
  // Folded: the row under the line has it too, with its „Cofnij” (10 s).
  await page.getByTestId('bar-phone-close').click()
  const row = page.getByTestId('bar-phone-row')
  await expect(row).toContainText('Dodano prośbę: Ola – klucze')
  await fits(page, row.getByRole('button', { name: 'Cofnij' }))
  await shot(page, `wiersz-${size}`)
}

test('telefon 390 px: „Imię: treść” w „Do Skrzynki” z „Cofnij”; „+ Prośba do kolejki” – pole paska z przyciskami osób', async ({ page }) => {
  await open(page)
  await sheet(page, '390')
  await bar(page, '390')
})

test('telefon 320 px i tekst 130 %: przyciski osób w całości, pola dotyku po 44', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await open(page)
  await sheet(page, '320')
  await bar(page, '320')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: '130 %' }).click()
  await page.getByTestId('phone-nav-today').click()
  await page.getByTestId('phone-nav-quick').click()
  const quick = page.getByTestId('phone-quick-sheet')
  await quick.getByTestId('quick-title').fill('Kasia: oddać książkę !jutro')
  await expect(quick.getByTestId('quick-preview')).toHaveText('Zadanie · „Kasia” nie ma na liście osób · Termin: jutro')
  await shot(page, 'nieznane-130')
  await quick.getByTestId('quick-title').fill('Ciocia Ania: sprawdzić umowę 10m @jutro')
  await fits(page, quick.getByTestId('quick-people').locator('button'))
  await shot(page, 'skrzynka-130')
})
