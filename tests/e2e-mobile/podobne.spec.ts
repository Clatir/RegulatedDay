// D1120, D1121 on the phone: the suggestions of a new block in the sheet of „+ Blok” and of a new task in „Do Skrzynki” and „Sprawy” – taken with
// a tap, every place to tap at least 44 high, nothing wider than the screen at 390 and 320 px and at the text size 130 %.
// Run after `npm run build:mobile:e2e`. `RD_SHOTS=<folder>` saves the states.
import type { Locator, Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { dayFileFrom } from '../../src/shared/model/plan'
import { addDays } from '../../src/shared/time/zone'
import { runDayAt, TEST_MINUTE } from '../helpers/testClock'
import { pinClock } from './clock'
import { expect, test } from './page-errors'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = process.env.RD_SHOTS

let srv: PhoneServer
let today = ''

async function open(page: Page): Promise<void> {
  srv = await startPhoneServer()
  const now = runDayAt(TEST_MINUTE)
  ;({ today } = seedDrive(srv.drive, FOLDER, { today: [] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.71.0' }, now))
  const past: Array<[string, string, number, number]> = [
    ['Spacer', 'regeneracja', 20, 6],
    ['Śniadanie', 'posilek', 30, 5],
    ['Analiza rynku', 'analiza', 45, 4],
    ['Nauka słówek', 'nauka', 25, 3],
    ['Zakupy', 'sprawy', 40, 2],
    ['Spacer z psem i długie karmienie kotów na podwórku', 'rutyny', 30, 2]
  ]
  for (let day = 1; day <= 6; day++) {
    const date = addDays(today, -day)
    const blocks = past.filter((p) => p[3] >= day).map(([name, categoryId, durationMin], i) => ({ id: `p${day}-${i}`, name, categoryId, startMin: 600 + i * 60, durationMin, origin: 'user' }))
    srv.drive.put(`${FOLDER}/${paths.day(date)}`, JSON.stringify({ schema: 1, date, blocks }))
  }
  srv.drive.put(`${FOLDER}/${paths.record('request', 'old')}`, JSON.stringify({ schema: 1, id: 'old', kind: 'task', title: 'Analiza wykresów', categoryId: 'analiza', estimateMin: 15, createdAt: 1, list: 'done', state: 'done' }))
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
  await page.screenshot({ path: `${SHOTS}/podobne-tel-${name}.png` })
}

/**
 * Every one takes a finger 44 high – in „Gęsta” (D898, the default) it looks 30 and reaches out – lies within the screen's width, and cuts no word.
 * `tapped` false – only said, nothing to tap (what was taken).
 */
async function fits(page: Page, all: Locator, tapped = true): Promise<void> {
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
    expect(found.cut).toBe(false)
    if (tapped) expect(found.reach).toEqual([true, true, true])
  }
}

/** „Do Skrzynki”: what the words of the title set stands whole beside the offer – before it is taken and after. */
async function wordsWhole(page: Page, size: string): Promise<void> {
  const quick = page.getByTestId('phone-quick-sheet')
  await quick.getByTestId('quick-title').fill('Analiza wykresów !jutro @jutro 14:30')
  const preview = quick.getByTestId('quick-preview')
  const whole = async () => {
    await expect(preview).toHaveText('Termin: jutro · Wykonać: jutro 14:30')
    expect(await preview.evaluate((e) => [e.scrollWidth <= e.clientWidth || getComputedStyle(e).overflowX === 'visible', getComputedStyle(e).textOverflow])).toEqual([true, 'clip'])
    // In full inside the sheet and the screen (its text's own box, however many lines).
    const box = await preview.evaluate((e) => {
      const range = document.createRange()
      range.selectNodeContents(e)
      const r = range.getBoundingClientRect()
      const sheet = e.closest('[role="dialog"]')!.getBoundingClientRect()
      return { left: r.left, right: r.right, bottom: r.bottom, sheetRight: sheet.right, sheetBottom: sheet.bottom }
    })
    expect(box.left).toBeGreaterThanOrEqual(0)
    expect(box.right).toBeLessThanOrEqual(box.sheetRight)
    expect(box.bottom).toBeLessThanOrEqual(box.sheetBottom)
  }
  await expect(quick.getByTestId('task-like-offer')).toContainText('Analiza · 15 min')
  await whole()
  await fits(page, quick.getByTestId('task-like-offer'))
  await shot(page, `skrzynka-slowa-${size}`)
  const height = async (id: string) => Math.round((await quick.getByTestId(id).boundingBox())!.height)
  const before = await height('task-like')
  await quick.getByTestId('task-like-offer').click()
  await whole()
  await fits(page, quick.getByTestId('task-like-taken'), false)
  // Taken, it stands in the same row: the sheet does not jump.
  expect(await height('task-like')).toBe(before)
  await fits(page, quick.getByTestId('task-like-drop'))
  await shot(page, `skrzynka-slowa-przyjeta-${size}`)
  await quick.getByTestId('quick-title').fill('')
}

/** The titles' subcategory and estimate as OneDrive has them. */
const task = (title: string) =>
  srv.drive
    .files(`${FOLDER}/requests`)
    .map((name) => JSON.parse(srv.drive.read(`${FOLDER}/requests/${name}`)!) as { title?: string; categoryId?: string; estimateMin?: number })
    .filter((r) => r.title === title)
    .map((r) => [r.categoryId, r.estimateMin])
const blocksOn = (date: string) => dayFileFrom(JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(date)}`)!), date).blocks

async function newBlock(page: Page, size: string): Promise<void> {
  await page.getByTestId('day-add').click()
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet.getByTestId('block-suggestion')).toHaveCount(6)
  await fits(page, sheet.getByTestId('block-suggestion'))
  await shot(page, `blok-przed-${size}`)
  const name = sheet.getByTestId('block-name')
  await name.click()
  await name.pressSequentially('sp')
  await expect(sheet.getByTestId('block-suggestions')).toHaveAttribute('data-mode', 'list')
  await expect(sheet.getByTestId('block-suggestion')).toHaveCount(2)
  await fits(page, sheet.getByTestId('block-suggestion'))
  await shot(page, `blok-lista-${size}`)
}

test('telefon 390 px: „Do Skrzynki” i „Sprawy” – podpowiedź przyjęta dotknięciem; „+ Blok” – chipy, lista i wybór dotknięciem', async ({ page }) => {
  await open(page)

  // „Do Skrzynki”.
  await page.getByTestId('phone-nav-quick').click()
  const quick = page.getByTestId('phone-quick-sheet')
  await wordsWhole(page, '390')
  await quick.getByTestId('quick-title').fill('Analiza wykresów złota')
  await expect(quick.getByTestId('task-like-offer')).toContainText('Analiza · 15 min')
  await fits(page, quick.getByTestId('task-like-offer'))
  await shot(page, 'skrzynka-oferta-390')
  await quick.getByTestId('task-like-offer').click()
  await expect(quick.getByTestId('task-like-taken')).toContainText('Analiza · 15 min')
  await fits(page, quick.getByTestId('task-like-drop'))
  await shot(page, 'skrzynka-przyjeta-390')
  await quick.getByTestId('quick-title').press('Enter')
  await expect.poll(() => task('Analiza wykresów złota'), { timeout: 30_000 }).toEqual([['analiza', 15]])
  await expect(quick).toHaveCount(0)

  // „Sprawy” → „+ Zadanie”.
  await page.getByTestId('phone-nav-requests').click()
  await page.getByTestId('case-new').click()
  await page.getByTestId('case-add-title').fill('Analiza wykresów ropy')
  await expect(page.getByTestId('task-like-offer')).toContainText('Analiza · 15 min')
  await fits(page, page.getByTestId('task-like-offer'))
  await shot(page, 'sprawy-oferta-390')
  await page.getByTestId('task-like-offer').click()
  await page.getByTestId('case-add-save').click()
  await expect.poll(() => task('Analiza wykresów ropy'), { timeout: 30_000 }).toEqual([['analiza', 15]])

  // The sheet „Teraz” (D1127): the bar's own field.
  await page.getByTestId('bar-phone-open').click()
  await page.getByTestId('bar-quick').click()
  await page.getByTestId('bar-quick-title').fill('Analiza wykresów gazu')
  await expect(page.getByTestId('task-like-offer')).toContainText('Analiza · 15 min')
  // The sheet's buttons take no tap for a moment after they changed.
  await expect(page.getByTestId('phone-now-body')).not.toHaveAttribute('data-held', 'on')
  await fits(page, page.getByTestId('task-like-offer'))
  await shot(page, 'pasek-oferta-390')
  await page.getByTestId('task-like-offer').click()
  await page.getByTestId('bar-quick-title').press('Enter')
  await expect.poll(() => task('Analiza wykresów gazu'), { timeout: 30_000 }).toEqual([['analiza', 15]])

  // „+ Blok” last: its „Dodano blok · Cofnij” stays over the place of the quick entry.
  await page.getByTestId('phone-nav-today').click()
  await newBlock(page, '390')
  const sheet = page.getByTestId('phone-block-sheet')
  // The wrong one first („Spacer z psem…”, 30 min): the name cleared and typed again offers the rest, and the second one brings its own length.
  await sheet.getByTestId('block-suggestion').nth(1).click()
  await expect(sheet.getByTestId('block-name')).toHaveValue(/^Spacer z psem/)
  await expect(sheet.getByTestId('block-suggestions')).toHaveCount(0)
  await sheet.getByTestId('block-name').fill('')
  await expect(sheet.getByTestId('block-suggestion')).toHaveCount(6)
  await sheet.getByTestId('block-name').pressSequentially('sp')
  await expect(sheet.getByTestId('block-suggestion').first()).toContainText('20 min')
  await sheet.getByTestId('block-suggestion').first().click()
  await expect(sheet.getByTestId('block-name')).toHaveValue('Spacer')
  await expect(sheet.getByTestId('block-suggestions')).toHaveCount(0)
  await shot(page, 'blok-wziety-390')
  await sheet.getByTestId('block-draft-add').click()
  await expect(sheet).toHaveCount(0)
  await expect.poll(() => blocksOn(today).map((b) => [b.name, b.categoryId, b.durationMin]), { timeout: 30_000 }).toEqual([['Spacer', 'regeneracja', 20]])
})

test('telefon 320 px i tekst 130 %: podpowiedzi w całości, pola dotyku po 44', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await open(page)
  await newBlock(page, '320')
  await page.getByTestId('block-draft-discard').click()
  await page.getByTestId('phone-nav-quick').click()
  await wordsWhole(page, '320')
  await page.getByTestId('phone-quick-close').click()

  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: '130 %' }).click()
  await page.getByTestId('phone-nav-today').click()
  await newBlock(page, '130')
  await page.getByTestId('block-draft-discard').click()
  await page.getByTestId('phone-nav-quick').click()
  await wordsWhole(page, '130')
  await page.getByTestId('quick-title').fill('Analiza wykresów złota')
  await page.getByTestId('task-like-offer').click()
  await fits(page, page.getByTestId('task-like-taken'), false)
  await shot(page, 'skrzynka-przyjeta-130')
})
