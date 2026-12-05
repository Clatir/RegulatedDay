// Paczka C przeglądu intuicyjności na telefonie (D975, D976, D959): szybki wpis z arkusza „+” kończy się dymkiem „Dodano do Skrzynki: X · Cofnij”
// (klik cofa wpis – sprawa znika z folderu), nowy dymek „Cofnij” zastępuje stojący, przesunięcie dymka palcem w bok go zamyka, a odrzucona wartość pola
// stoi tylko pod polem – bez czerwonego dymka w rogu. Przeniesienie palcem – `tel6.spec.ts`.
import { expect, test, type Page } from '@playwright/test'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'

let srv: PhoneServer


async function prepare(page: Page): Promise<void> {
  srv = await startPhoneServer()
  seedDrive(srv.drive, FOLDER, { today: [{ id: 'pcblock', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' }] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  await page.addInitScript((cfg) => void (window.__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  page.on('pageerror', (e) => console.error('pageerror', e))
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

const titles = () =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith('requests/'))
    .map((f) => (JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as { title?: string }).title)

async function quick(page: Page, text: string): Promise<void> {
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-title').fill(text)
  await page.getByTestId('quick-title').press('Enter')
  await expect(page.getByTestId('phone-quick-sheet')).toHaveCount(0)
}

const standing = (page: Page) => page.locator('[data-toast] [role="status"]').filter({ has: page.getByTestId('toast-action') })

test('szybki wpis (D975): „Dodano do Skrzynki: X · Cofnij”, klik cofa wpis; drugi wpis zastępuje pierwszy dymek – jeden „Cofnij” naraz (D976)', async ({ page }) => {
  await prepare(page)
  await connect(page)
  await quick(page, 'Kupić baterie')
  await expect(standing(page)).toHaveCount(1)
  await expect(standing(page)).toContainText('Dodano do Skrzynki: Kupić baterie')
  await expect.poll(titles, { timeout: 30_000 }).toContain('Kupić baterie')
  await quick(page, 'Zadzwonić do banku')
  await expect(standing(page)).toHaveCount(1)
  await expect(standing(page)).toContainText('Dodano do Skrzynki: Zadzwonić do banku')
  await expect.poll(titles, { timeout: 30_000 }).toEqual(expect.arrayContaining(['Kupić baterie', 'Zadzwonić do banku']))
  // „Cofnij” takes the second entry away; the first stays on the stack (Ctrl+Z / „⋯ → Cofnij ostatnią zmianę”).
  await standing(page).getByTestId('toast-action').click()
  await expect.poll(titles, { timeout: 30_000 }).not.toContain('Zadzwonić do banku')
  expect(titles()).toContain('Kupić baterie')
})

test('przesunięcie dymka palcem w bok zamyka go, zmiana zostaje (D976)', async ({ page }) => {
  await prepare(page)
  await connect(page)
  await quick(page, 'Kupić baterie')
  const toast = standing(page)
  await expect(toast).toHaveCount(1)
  const box = (await toast.boundingBox())!
  const y = box.y + box.height / 2
  await page.evaluate(
    ([x, y]) => {
      const el = document.querySelector('[data-toast] [role="status"]')!
      const fire = (type: string, cx: number) => el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: cx, clientY: y!, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }))
      fire('pointerdown', x!)
      fire('pointermove', x! - 20)
      fire('pointermove', x! - 70)
      fire('pointerup', x! - 70)
    },
    [box.x + box.width / 2, y]
  )
  await expect(toast).toHaveCount(0)
  // The change stays: the sprawa is in the folder.
  await expect.poll(titles, { timeout: 30_000 }).toContain('Kupić baterie')
})

test('odrzucona wartość pola (D959): komunikat tylko pod polem, bez czerwonego dymka w rogu', async ({ page }) => {
  await prepare(page)
  await connect(page)
  const tile = page.getByTestId('block-pcblock')
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  const start = sheet.getByTestId('block-start')
  await start.fill('27:99')
  await start.press('Enter')
  await expect(sheet.getByTestId('block-start-error')).toBeVisible()
  // A short wait: the old corner's message stood 6 s, so a long one would see it go.
  await expect(page.locator('[data-toast] > *')).toHaveCount(0, { timeout: 1000 })
  // The message does not lie over the label under the field (it is in the flow, the next label stands below it).
  const err = (await sheet.getByTestId('block-start-error').boundingBox())!
  const next = (await sheet.getByTestId('block-end').boundingBox())!
  expect(err.y + err.height).toBeLessThanOrEqual(next.y)
})
