// D865 (P-32, FX-16, T4603): a step's row on the phone – the name has the whole width (≥ 200 px at 375 px; was 77–85), the time, the arrows and „×”
// stand only on the step touched last. Run after `npm run build:mobile:e2e`; WebKit: RD_PHONE_BROWSER=webkit.
import { expect, test } from './page-errors'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'
import { pinClock, runDayAt } from './clock'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
let srv: PhoneServer
const BLOCKS = {
  today: [{ id: 'b1', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' }]
}

test.afterEach(async () => {
  await srv?.close?.()
})

test('FX-16: szerokość pola nazwy kroku na 375 px', async ({ page }) => {
  srv = await startPhoneServer()
  // The block stands at 2:00: run after 3:00 it would be over (its time gone).
  await pinClock(page, runDayAt(12 * 60))
  seedDrive(srv.drive, FOLDER, BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  await page.addInitScript((cfg) => {
    ;(window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
  await page.setViewportSize({ width: 375, height: 667 })
  const tile = page.getByTestId('block-b1')
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  const panel = page.getByTestId('phone-block-panel')
  await panel.getByTestId('step-add').scrollIntoViewIfNeeded()
  await panel.getByPlaceholder(/krok/i).first().fill('Kupić mleko i chleb')
  await panel.getByPlaceholder(/krok/i).first().press('Enter')
  await expect(panel.getByTestId('step')).toHaveCount(1)
  const w = async (id: string) => (await panel.getByTestId(id).first().boundingBox())!.width
  expect(await w('step-title')).toBeGreaterThanOrEqual(200)
  // Untouched: no tools in the row (the focus is in the field that added the step, not in a step).
  await expect(panel.getByTestId('step-tools')).toHaveCount(0)
  await expect(panel.getByTestId('step-up')).toHaveCount(0)
  // Touched: the tools stand under the name, the name keeps its width.
  await panel.getByTestId('step-title').first().click()
  await expect(panel.getByTestId('step-tools')).toHaveCount(1)
  await expect(panel.getByTestId('step-up')).toBeVisible()
  await expect(panel.getByTestId('step-min')).toBeVisible()
  await expect(panel.getByTestId('step-remove')).toBeVisible()
  expect(await w('step-title')).toBeGreaterThanOrEqual(200)
  const tools = (await panel.getByTestId('step-tools').boundingBox())!
  const title = (await panel.getByTestId('step-title').first().boundingBox())!
  expect(tools.y).toBeGreaterThanOrEqual(title.y + title.height - 1)
  // D887: untouched, a step with a time shows it small under the name; the touched one has the field.
  await panel.getByTestId('step-min').fill('90')
  await panel.getByTestId('step-min').press('Enter')
  await panel.getByPlaceholder(/krok/i).first().fill('Drugi krok')
  await panel.getByPlaceholder(/krok/i).first().press('Enter')
  await expect(panel.getByTestId('step')).toHaveCount(2)
  await panel.getByTestId('step-title').nth(1).click()
  await expect(panel.getByTestId('step').first().getByTestId('step-time-hint')).toHaveText('1 h 30 min')
  await expect(panel.getByTestId('step').nth(1).getByTestId('step-time-hint')).toHaveCount(0)
  await panel.getByTestId('step').nth(1).getByTestId('step-min').fill('45')
  await expect(panel.getByTestId('step-min-reads')).toHaveText('= 45 min')
  await panel.getByTestId('step').nth(1).getByTestId('step-min').press('Enter')
  // Another step touched: the tools move to it.
  await panel.getByTestId('step-title').nth(1).click()
  await expect(panel.getByTestId('step-tools')).toHaveCount(1)
  await expect(panel.getByTestId('step').nth(1).getByTestId('step-tools')).toHaveCount(1)
  // The arrows still order the steps.
  await panel.getByTestId('step-up').click()
  await expect(panel.getByTestId('step-title').first()).toHaveValue('Drugi krok')
})
