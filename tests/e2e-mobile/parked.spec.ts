// „Zaparkuj” jak parking on the phone (D1040, D1042): a block begun from its sheet is parked from the same sheet; the folded „Dzień” says „zaparkowane: 1”, its
// list has the block with what waits of it and „Zacznij” – the same block goes on (`block.restart` in the day's log, no second `block.start`), the list is gone.
// Run after `npm run build:mobile:e2e`; WebKit: RD_PHONE_BROWSER=webkit.
import { expect, test, type Page } from '@playwright/test'
import { touchHeight } from './touch'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'

let srv: PhoneServer

const BLOCKS = { today: [{ id: 'pcblock', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' }] }

test.afterEach(async () => {
  await srv?.close()
})

const logs = () =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith('log/'))
    .map((f) => srv.drive.read(`${FOLDER}/${f}`) ?? '')
    .join('\n')
const count = (word: string) => logs().split(word).length - 1

async function open(page: Page): Promise<void> {
  srv = await startPhoneServer()
  seedDrive(srv.drive, FOLDER, BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  await page.addInitScript((cfg) => void (window.__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  page.on('pageerror', (e) => console.error('pageerror', e))
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('block-pcblock')).toBeVisible()
}

test('zaparkuj rozpoczęty blok z arkusza → „zaparkowane: 1” w „Dzień” → „Zacznij” – ten sam blok biegnie dalej', async ({ page }) => {
  await open(page)
  const tile = page.getByTestId('block-pcblock')
  const tap = async () => tile.click({ position: { x: 10, y: Math.round((await tile.boundingBox())!.height / 2) } })
  const sheet = page.getByTestId('phone-block-sheet')
  await tap()
  await sheet.getByTestId('block-timer-start').click()
  await expect.poll(() => count('block.start'), { timeout: 30_000 }).toBe(1)
  if (!(await sheet.isVisible())) await tap()
  // „Zaparkuj” of the running block – the same word and action as on the bar of the computer.
  const park = sheet.getByTestId('block-park')
  expect(await touchHeight(park)).toBeGreaterThanOrEqual(44)
  await park.click()
  await expect.poll(() => count('"rule":"park"'), { timeout: 30_000 }).toBeGreaterThan(0)
  if (await sheet.isVisible()) await page.getByTestId('phone-sheet-close').click()
  await expect(page.getByTestId('day-fold-summary')).toContainText('zaparkowane: 1')
  await page.getByTestId('day-fold').click()
  await expect(page.getByTestId('parked-list')).toBeVisible()
  await expect(page.getByTestId('parked-name-pcblock')).toHaveText('Raport z komputera')
  await expect(page.getByTestId('parked-detail-pcblock')).toContainText('reszta')
  for (const id of ['parked-start-pcblock', 'parked-move-pcblock', 'parked-cancel-pcblock']) expect(await touchHeight(page.getByTestId(id))).toBeGreaterThanOrEqual(44)
  await page.getByTestId('parked-start-pcblock').click()
  await expect.poll(() => count('block.restart'), { timeout: 30_000 }).toBe(1)
  // The same block: no second start; the list is gone.
  expect(count('block.start')).toBe(1)
  await expect(page.getByTestId('parked-list')).toHaveCount(0)
})
