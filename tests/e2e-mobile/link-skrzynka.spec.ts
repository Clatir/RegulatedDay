// D1128 on the phone: the app's link `regulatedday://dodaj?tekst=…` – one that started the app (before the sign-in) is saved once the folder
// is there and says „Dodano do Skrzynki: … · Cofnij”; the same delivered twice is one; the settings have the steps of the iPhone's shortcut
// with „Skopiuj link”. Run after `npm run build:mobile:e2e`. `RD_SHOTS=<folder>` saves the states.
import type { Page } from '@playwright/test'
import { QUICK_LINK } from '../../src/shared/quickLink'
import { runDayAt, TEST_MINUTE } from '../helpers/testClock'
import { pinClock } from './clock'
import { expect, test } from './page-errors'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = process.env.RD_SHOTS

let srv: PhoneServer

const link = (text: string) => `${QUICK_LINK}${encodeURIComponent(text)}`

async function open(page: Page, launchUrl?: string): Promise<void> {
  // The clipboard of the test: what „Skopiuj link” writes.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void ((window as unknown as { __copied: string }).__copied = t) } })
  })
  srv = await startPhoneServer()
  const now = runDayAt(TEST_MINUTE)
  seedDrive(srv.drive, FOLDER, { today: [] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.71.0' }, now)
  await pinClock(page, now)
  await page.addInitScript((cfg) => void ((window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.71.0', clientId: CLIENT, ...(launchUrl ? { launchUrl } : {}) })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
}

test.afterEach(async () => {
  await srv?.close()
})

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${SHOTS}/link-${name}.png` })
}

const iosOpens = (page: Page, url: string) => page.evaluate((u) => void window.dispatchEvent(new CustomEvent('rd:open-url', { detail: u })), url)
const said = (page: Page, text: string) => page.locator('[data-toast] [role="status"]').filter({ hasText: text })
const listed = (page: Page, title: string) => page.getByText(title, { exact: true })

test('link, który uruchomił aplikację, jest zapisany po zalogowaniu i wyborze folderu; „Cofnij” zdejmuje; dwa razy ten sam – raz', async ({ page }) => {
  await open(page, link('Kupić baterie do pilota'))
  const toast = said(page, 'Dodano do Skrzynki: Kupić baterie do pilota')
  await expect(toast).toBeVisible()
  await shot(page, 'dymek')
  await page.getByTestId('phone-nav-requests').click()
  await expect(listed(page, 'Kupić baterie do pilota')).toHaveCount(1)
  await toast.getByTestId('toast-action').click()
  await expect(listed(page, 'Kupić baterie do pilota')).toHaveCount(0)

  await iosOpens(page, link('Podlać kwiaty'))
  await iosOpens(page, link('Podlać kwiaty'))
  await iosOpens(page, link('Zadzwonić do Łucji'))
  await expect(said(page, 'Dodano do Skrzynki: Zadzwonić do Łucji')).toBeVisible()
  await expect(listed(page, 'Zadzwonić do Łucji')).toHaveCount(1)
  await expect(listed(page, 'Podlać kwiaty')).toHaveCount(1)
})

/** The settings' section: nothing wider than the screen, the button and the steps' line at least 44 to a finger. */
async function fits(page: Page): Promise<void> {
  const found = await page.getByTestId('phone-shortcut').evaluate((s) => {
    const width = window.innerWidth
    const wide = [...s.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > width + 0.5).map((e) => e.textContent)
    return { wide, scroll: document.documentElement.scrollWidth - width }
  })
  expect(found).toEqual({ wide: [], scroll: 0 })
  // „Gęsta” draws a button smaller and reaches it out (D898): what a finger hits counts, 44 high.
  for (const id of ['phone-shortcut-copy', 'phone-shortcut-how-toggle']) {
    const reach = await page.getByTestId(id).evaluate((e) => {
      e.scrollIntoView({ block: 'center' })
      const r = e.getBoundingClientRect()
      return [-21, 0, 21].map((dy) => e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2 + dy)))
    })
    expect(reach, id).toEqual([true, true, true])
  }
}

const toSettings = async (page: Page) => {
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
}

test('Więcej → Telefon: skrót „Do Skrzynki” – „Skopiuj link” i kroki; 390 i 320 px, tekst 130 %', async ({ page }) => {
  await open(page)
  await toSettings(page)
  const section = page.getByTestId('phone-shortcut')
  await section.scrollIntoViewIfNeeded()
  await page.getByTestId('phone-shortcut-copy').click()
  await expect(page.getByTestId('phone-shortcut-copied')).toHaveText('Skopiowano link.')
  expect(await page.evaluate(() => (window as unknown as { __copied: string }).__copied)).toBe('regulatedday://dodaj?tekst=')
  await fits(page)
  await shot(page, 'ustawienia')
  await page.getByTestId('phone-shortcut-how-toggle').click()
  await expect(page.getByTestId('phone-shortcut-steps')).toContainText('Dyktuj tekst')
  await expect(page.getByTestId('phone-shortcut-how')).toContainText('Dodaj do ekranu początkowego')
  await fits(page)
  await section.evaluate((e) => e.scrollIntoView())
  await shot(page, 'kroki')
  await page.setViewportSize({ width: 320, height: 568 })
  await section.evaluate((e) => e.scrollIntoView())
  await fits(page)
  await shot(page, 'kroki-320')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: '130 %' }).click()
  await section.evaluate((e) => e.scrollIntoView())
  await fits(page)
  await shot(page, 'kroki-130')
})
