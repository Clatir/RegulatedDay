// D1119: telefon – „Na stałe w szablonie” w arkuszu bloku i w jego menu („⋯”): godzina zmieniona na ten dzień jednym dotknięciem w szablonie od dziś, blok
// odwołany na stałe – z dnia i z szablonu, każde z „Cofnij”. Nazwa szablonu jest długa: na 390 i 320 px i z tekstem 130 % słowa zawijają się, nic nie jest
// ucięte, a pole dotyku ma ≥ 44 pt.
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { templateBlockId } from '../../src/shared/engine/createDay'
import { paths } from '../../src/shared/data/paths'
import { pinClock, runDayAt } from './clock'
import { go } from './przegladPhone'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'
import { press, touchHeight } from './touch'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = 'test-results/mobile-na-stale'
const NAME = 'Dzień zwykły z bardzo długą nazwą szablonu na próbę'
const H = 60
const TPL = `${FOLDER}/${paths.record('template', 'zwykly')}`

// The size of the context, not set after loading (T6343): WebKit takes a finger only within the size the page was loaded at – the sheets here stand lower.
test.use({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } })

let srv: PhoneServer
let today = ''
test.afterEach(async () => {
  await srv?.close()
})

type FileBlock = { id: string; startMin: number | null; placeFrom?: { steps: Array<{ until: string }> }; until?: string }
const blockOf = (id: string): FileBlock | undefined => {
  const t = JSON.parse(srv.drive.read(TPL)!) as { versions: Record<string, { blocks: FileBlock[] }> }
  return Object.values(t.versions)[0]!.blocks.find((b) => b.id === id)
}
const cancelled = () => Object.keys((JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(today)}`)!) as { cancelled?: object }).cancelled ?? {})

/** A day made by the ordinary template with „Spacer” at 18:00, the phone at 15:00. */
async function open(page: Page): Promise<Locator> {
  srv = await startPhoneServer()
  const at = runDayAt()
  await pinClock(page, at)
  today = seedDrive(srv.drive, FOLDER, { today: [] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' }, at).today
  const t = JSON.parse(srv.drive.read(TPL)!) as { name: string; versions: Record<string, { blocks: unknown[] }> }
  t.name = NAME
  Object.values(t.versions)[0]!.blocks.push({ id: 'spacer', name: 'Spacer', categoryId: 'inne', startMin: 18 * H, durationMin: 60, fixed: false, origin: 'template' })
  srv.drive.put(TPL, JSON.stringify(t, null, 2))
  await page.addInitScript((cfg) => void (window.__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  const tile = page.getByTestId(`block-${templateBlockId(today, 'zwykly', 'spacer')}`)
  await expect(tile).toBeVisible()
  return tile
}
async function openSheet(page: Page, tile: Locator): Promise<Locator> {
  await tile.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await press(tile, { position: { x: 10, y: 12 } })
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  return sheet
}
/** The words whole on the screen and a finger's room of 44 pt. */
async function whole(l: Locator): Promise<void> {
  await l.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  const m = await l.evaluate((e) => {
    const r = e.getBoundingClientRect()
    return { cut: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1, left: r.left, right: r.right, width: window.innerWidth }
  })
  expect(m.cut).toBe(false)
  expect(m.left).toBeGreaterThanOrEqual(0)
  expect(m.right).toBeLessThanOrEqual(m.width)
  expect(await touchHeight(l)).toBeGreaterThanOrEqual(43.5)
}
/** A picture once the sheets stand (their slide-in and the backdrop's fade over). */
async function shot(page: Page, name: string): Promise<void> {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
  await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const undo = (page: Page) => page.getByRole('status').getByRole('button', { name: 'Cofnij', exact: true }).first()

test('arkusz i menu bloku: godzina na stałe i odwołanie na stałe w szablonie, z „Cofnij” (D1119)', async ({ page }) => {
  const tile = await open(page)
  let sheet = await openSheet(page, tile)
  await expect(sheet.getByTestId('block-permanent-hour')).toHaveCount(0)
  await sheet.getByTestId('block-start').fill('19:15')
  await sheet.getByTestId('block-start').press('Enter')
  const hour = sheet.getByTestId('block-permanent-hour')
  await expect(hour).toHaveText(`Zapisz godzinę na stałe w szablonie „${NAME}” od dziś`)
  const cancel = sheet.getByTestId('block-permanent-cancel')
  await expect(cancel).toHaveText(`Odwołaj na stałe w szablonie „${NAME}” od dziś`)
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 693 })
    await whole(cancel)
    await shot(page, `arkusz-odwolaj-${width}`)
    await whole(hour)
    await shot(page, `arkusz-godzina-${width}`)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await press(hour)
  await expect.poll(() => blockOf('spacer'), { timeout: 30_000 }).toMatchObject({ startMin: 19 * H + 15, placeFrom: { steps: [{ until: today }] } })
  await expect(hour).toHaveCount(0)
  await shot(page, 'godzina-po')
  await press(undo(page))
  await expect.poll(() => blockOf('spacer')?.startMin, { timeout: 30_000 }).toBe(18 * H)
  await expect(hour).toBeVisible()

  // The menu of the sheet („⋯”), the text at 130 % and 320 px: the same entries.
  await press(page.getByTestId('phone-sheet-close'))
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: '130 %' }).click()
  await go(page, 'today')
  await page.setViewportSize({ width: 320, height: 693 })
  sheet = await openSheet(page, tile)
  await whole(sheet.getByTestId('block-permanent-hour'))
  await shot(page, 'arkusz-godzina-130')
  await press(page.getByTestId('phone-sheet-more'))
  const entry = page.getByTestId('block-menu-permanent-cancel')
  await expect(entry).toHaveText(`Odwołaj na stałe w szablonie „${NAME}” od dziś`)
  await whole(page.getByTestId('block-menu-permanent-hour'))
  await shot(page, 'menu-godzina-130')
  await whole(entry)
  await shot(page, 'menu-odwolaj-130')
  await page.setViewportSize({ width: 390, height: 844 })
  await press(entry)
  await expect.poll(() => blockOf('spacer')?.until, { timeout: 30_000 }).toBe(today)
  await expect.poll(cancelled, { timeout: 30_000 }).toEqual([templateBlockId(today, 'zwykly', 'spacer')])
  await expect(tile).toHaveCount(0)
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
  await shot(page, 'odwolany-po')
  await press(undo(page))
  await expect(tile).toBeVisible()
  await expect.poll(cancelled, { timeout: 30_000 }).toEqual([])
  expect(blockOf('spacer')).not.toHaveProperty('until')
})
