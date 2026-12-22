// RD-tel01 TEL-2.x: „Dziś” – axis, fold „Dzień”, timer in the bar, finger sizes, block sheet, quick entry „+”.
import { expect, test } from '@playwright/test'
import { prepare, connect, closeAll, shot, FOLDER, foldMorning } from './helpers'
import { touchHeight } from '../../../e2e-mobile/touch'
import { paths } from '../../../../src/shared/data/paths'

test.use({ deviceScaleFactor: 1 })
test.afterEach(closeAll)

test('TEL-2.1 oś, zwinięty „Dzień”, timer w pasku, cele dotyku, dolne menu nad paskiem gestów', async ({ page }) => {
  const { srv } = await prepare(page, { minute: 9 * 60 + 50, insets: true })
  await connect(page, srv)
  await foldMorning(page)
  await expect(page.getByTestId('block-pcblock')).toContainText('Raport z komputera')
  await page.getByTestId('block-pcblock').scrollIntoViewIfNeeded()
  await shot(page, 'TEL-2.1-os')
  // Tiles' text (hours / costs) as rendered.
  console.log('TILE1', await page.getByTestId('block-pcblock').innerText())
  console.log('TILE2', await page.getByTestId('block-pc2').innerText())
  // Menu: labels and finger sizes, above the home-indicator inset.
  await expect(page.getByTestId('phone-nav').getByRole('button')).toHaveText(['Dziś', 'Tydzień', 'Dodaj', 'Sprawy', 'Szukaj', 'Więcej'])
  const vh = page.viewportSize()!.height
  for (const id of ['phone-nav-today', 'phone-nav-week', 'phone-nav-quick', 'phone-nav-requests', 'phone-nav-search', 'phone-nav-more']) {
    const b = (await page.getByTestId(id).boundingBox())!
    expect(b.height, id).toBeGreaterThanOrEqual(44)
    expect(b.width, id).toBeGreaterThanOrEqual(44)
    expect(b.y + b.height, `${id} above the home indicator`).toBeLessThanOrEqual(vh - 34 + 1)
  }
  // D904 („Gęsta”): ‹ › ⋯ – area 44 wide, 39 high (the row's height).
  for (const id of ['day-prev', 'day-next', 'day-menu']) {
    const a = await page.getByTestId(id).evaluate((el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el, '::after'); const o = (v: string) => Math.max(0, -parseFloat(v) || 0); return { w: r.width + o(s.left) + o(s.right), h: r.height + o(s.top) + o(s.bottom) } })
    console.log('AREA', id, JSON.stringify(a))
    expect(a.w, id).toBeGreaterThanOrEqual(43.5)
    expect(a.h, id).toBeGreaterThanOrEqual(38.5)
  }
  for (const id of ['bar-phone-open', 'phone-sync']) console.log('AREA', id, await touchHeight(page.getByTestId(id)))
  // The header does not cover the axis: the day head's bottom is above the first visible tile.
  const head = (await page.getByTestId('day-head').boundingBox())!
  const tile = (await page.getByTestId('block-pcblock').boundingBox())!
  expect(tile.y).toBeGreaterThanOrEqual(head.y + head.height - 1)
  // Fold „Dzień”: closed by default with a summary.
  const fold = page.getByTestId('day-fold')
  await fold.scrollIntoViewIfNeeded()
  await expect(fold).toHaveAttribute('aria-expanded', 'false')
  console.log('FOLD', await page.getByTestId('day-fold-summary').innerText())
  await shot(page, 'TEL-2.1-dzien-zwiniety')
  await fold.click()
  await expect(page.getByTestId('day-fold-body')).toBeVisible()
  await shot(page, 'TEL-2.1-dzien-rozwiniety')
  await fold.click()
  // Start the block from its sheet: the timer in the bar across the width.
  await page.getByTestId('block-pcblock').scrollIntoViewIfNeeded()
  const tb = (await page.getByTestId('block-pcblock').boundingBox())!
  await page.getByTestId('block-pcblock').click({ position: { x: 10, y: Math.round(tb.height / 2) } })
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  await sheet.getByTestId('block-timer-start').click()
  await expect(sheet).toHaveCount(0, { timeout: 5000 }).catch(() => undefined)
  if (await sheet.count()) await page.getByTestId('phone-sheet-close').click()
  const line = page.getByTestId('bar-phone-line')
  await expect(line).toContainText('Raport z komputera')
  const t1 = await line.innerText()
  await page.waitForTimeout(2500)
  const lb = (await line.boundingBox())!
  const vw = page.viewportSize()!.width
  console.log('LINE', t1, '|', await line.innerText(), lb.width, vw)
  const header = (await page.getByTestId('phone-header').boundingBox())!
  expect(header.width).toBeGreaterThanOrEqual(vw - 1)
  await shot(page, 'TEL-2.1-timer')
  // Timer survives going to the background and back (visibility change).
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await page.waitForTimeout(1500)
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await expect(line).toContainText('Raport z komputera')
  // End the block.
  await page.getByTestId('bar-phone-main').click()
  await page.waitForTimeout(1000)
  await shot(page, 'TEL-2.1-po-zakonczeniu')
  const logs = () => srv.drive.files(FOLDER).filter((f) => f.startsWith('log/')).map((f) => srv.drive.read(`${FOLDER}/${f}`) ?? '').join('\n')
  await expect.poll(logs, { timeout: 40_000 }).toContain('block.start')
  console.log('LOGEV', [...new Set(logs().match(/"type":\s*"[a-z.]+"/g) ?? [])].join(','))
})

test('TEL-2.2 arkusz bloku: zmiana nazwy i notatki zapisuje się, „×”, uchwyt, tło zamykają; strona pod spodem stoi', async ({ page }) => {
  const { srv, today } = await prepare(page, { minute: 9 * 60 })
  await connect(page, srv)
  await foldMorning(page)
  const tile = page.getByTestId('block-pcblock')
  await tile.scrollIntoViewIfNeeded()
  const box = (await tile.boundingBox())!
  const open = async () => { await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } }); await expect(page.getByTestId('phone-block-sheet')).toBeVisible() }
  const scrollTop = () => page.getByTestId('day-scroll').evaluate((el) => el.scrollTop)
  const before = await scrollTop()
  await open()
  await page.waitForTimeout(400)
  expect(await scrollTop()).toBe(before)
  const name = page.getByTestId('phone-block-sheet').getByTestId('block-name')
  // 16 px font in the field: no zoom on focus in iOS.
  console.log('FONT', await name.evaluate((el) => getComputedStyle(el).fontSize))
  expect(parseFloat(await name.evaluate((el) => getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16)
  await name.fill('Raport z telefonu')
  await name.press('Tab')
  await shot(page, 'TEL-2.2-arkusz')
  await page.getByTestId('phone-sheet-close').click()
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
  await expect(tile).toContainText('Raport z telefonu')
  await expect.poll(() => srv.drive.read(`${FOLDER}/${paths.day(today)}`) ?? '', { timeout: 40_000 }).toContain('Raport z telefonu')
  // Backdrop and grip close.
  await open()
  await page.mouse.click(195, 20)
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
  await open()
  const grip = (await page.getByTestId('phone-sheet-grip').boundingBox())!
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
  await page.mouse.down()
  await page.mouse.move(grip.x + grip.width / 2, grip.y + 200, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
  // „+ Blok” draft: changed draft closed with „×” is kept (D845), untouched is discarded.
  await page.getByTestId('day-add').click()
  const s2 = page.getByTestId('phone-block-sheet')
  await expect(s2).toBeVisible()
  await shot(page, 'TEL-2.2-szkic')
  await s2.getByTestId('block-name').fill('Nowy z telefonu')
  await page.getByTestId('phone-sheet-close').click()
  await expect(s2).toHaveCount(0)
  await expect.poll(() => srv.drive.read(`${FOLDER}/${paths.day(today)}`) ?? '', { timeout: 40_000 }).toContain('Nowy z telefonu')
})

test('TEL-2.3 szybki wpis „+”: arkusz z dołu, zapis z terminem i bez, dymek, wpis w Sprawach, zamknięcie bez zapisu nic nie zostawia', async ({ page }) => {
  const { srv } = await prepare(page, { minute: 9 * 60 })
  await connect(page, srv)
  const titles = () => srv.drive.files(FOLDER).filter((f) => f.startsWith('requests/')).map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as { title?: string; dueDate?: string; list?: string })
  await page.getByTestId('phone-nav-quick').click()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toBeVisible()
  await page.waitForTimeout(300)
  const sb = (await sheet.locator('[data-phone-sheet]').or(sheet).first().boundingBox())!
  console.log('SHEET', JSON.stringify(sb), page.viewportSize())
  await page.getByTestId('quick-title').fill('Kupić baterie')
  await shot(page, 'TEL-2.3-arkusz')
  await page.getByTestId('quick-title').press('Enter')
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText('Dodano do Skrzynki: Kupić baterie')).toBeVisible()
  await shot(page, 'TEL-2.3-dymek')
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-title').fill('Opłacić rachunek !jutro')
  await page.getByTestId('quick-title').press('Enter')
  await expect(sheet).toHaveCount(0)
  // Closed without save – no entry.
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-title').fill('Nie zapisuj mnie')
  await page.getByTestId('phone-quick-close').click()
  await expect(sheet).toHaveCount(0)
  await expect.poll(() => titles().length, { timeout: 40_000 }).toBe(2)
  await page.waitForTimeout(3000)
  const t = titles()
  console.log('REQS', JSON.stringify(t.map((x) => [x.title, x.dueDate, x.list])))
  expect(t.map((x) => x.title).sort()).toEqual(['Kupić baterie', 'Opłacić rachunek'])
  expect(t.find((x) => x.title === 'Opłacić rachunek')!.dueDate).toBeTruthy()
  await page.getByTestId('phone-nav-requests').click()
  await expect.poll(() => page.getByTestId('requests').getByTestId('case-title-text').allTextContents()).toEqual(expect.arrayContaining(['Kupić baterie', 'Opłacić rachunek']))
  const all = await page.getByTestId('requests').getByTestId('case-title-text').allTextContents()
  expect(all.filter((x) => x === 'Kupić baterie').length).toBe(1)
  expect(all).not.toContain('Nie zapisuj mnie')
  await shot(page, 'TEL-2.3-sprawy')
})
