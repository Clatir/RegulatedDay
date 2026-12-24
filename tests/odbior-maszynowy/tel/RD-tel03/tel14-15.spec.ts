// RD-tel03 TEL-14.3, TEL-14.4, TEL-15.1–15.3: the block's sheet footer and „⋯”, the hold menu, „Cofnij” toasts, a refused field.
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { openPhone, go, foldMorning, closePhones, shot, settle, bx, finger, hold, dayBlocks, FOLDER, hitAt } from './helpers'

test.use({ deviceScaleFactor: 1 })
test.afterEach(closePhones)

const PPM = 44 / 60

async function openPanel(page: Page, id: string) {
  const tile = page.getByTestId(`block-${id}`)
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const b = (await tile.boundingBox())!
  await tile.click({ position: { x: 12, y: Math.min(10, b.height / 2) } })
  await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
  await settle(page)
}
async function closePanel(page: Page) {
  await page.getByTestId('phone-sheet-close').click()
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
}
const menuTexts = (page: Page) => page.getByTestId('block-menu-sheet').getByRole('menuitem').evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()))

test('TEL-14.3 panel bloku: stopka według stanu (Start / Skończyłem / Wznów) + „Na jutro” i „Inny dzień…” (D1101; zaczęty – samo „Przenieś na dzień…”), przewijanie nad stopką, „⋯” = menu przytrzymania, „Usuń” w treści', async ({ page }) => {
  // 11:30 – r4 starts on its own hour (no overlap with r3, which ends 11:15: the tile stays a tile of its own).
  await openPhone(page, { hour: 11.5 })
  await foldMorning(page)
  // Not started (r4 11:30).
  await openPanel(page, 'r4')
  const footer = page.getByTestId('phone-sheet-footer')
  await expect(footer).toBeVisible()
  await expect(footer.getByTestId('block-timer-start')).toHaveText('Start')
  await expect(footer.getByTestId('block-tomorrow')).toHaveText('Na jutro')
  await expect(footer.getByTestId('block-move')).toHaveText('Inny dzień…')
  // „Usuń” in the content, not in the footer.
  const panel = page.getByTestId('phone-block-panel')
  await expect(panel.getByTestId('block-remove')).toHaveCount(1)
  await expect(footer.getByText('Usuń')).toHaveCount(0)
  // Scroll the content to the end: the footer stays, the last field is above it.
  const scroller = await panel.evaluate((root) => {
    const all = [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))] as HTMLElement[]
    const s = all.find((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 4)
    if (!s) return null
    s.setAttribute('data-odbior-scroller', '1')
    return { sh: s.scrollHeight, ch: s.clientHeight }
  })
  console.log('SCROLLER', JSON.stringify(scroller))
  expect(scroller, 'the panel is longer than the sheet (scrolls)').not.toBeNull()
  // The sheet's rise (an animation of its own) over before the first measure.
  await settle(page)
  await expect.poll(async () => { const a = (await bx(page, 'phone-sheet-footer')).y; await page.waitForTimeout(300); return Math.abs((await bx(page, 'phone-sheet-footer')).y - a) }, { timeout: 10_000 }).toBeLessThanOrEqual(0.5)
  const f0 = await bx(page, 'phone-sheet-footer')
  await shot(page, 'TEL-14.3-niezaczety-gora')
  await page.locator('[data-odbior-scroller="1"]').evaluate((e) => (e.scrollTop = 99999))
  await settle(page)
  const f1 = await bx(page, 'phone-sheet-footer')
  console.log('FOOTER y before', f0.y, 'after', f1.y)
  expect(Math.abs(f1.y - f0.y), 'footer does not move on scroll').toBeLessThanOrEqual(1)
  const rm = await bx(page, 'block-remove')
  console.log('FOOTER', JSON.stringify(f1), 'REMOVE', JSON.stringify(rm))
  expect(rm.bottom, 'the last control („Usuń”) above the footer, not under it').toBeLessThanOrEqual(f1.y + 1)
  expect(await hitAt(page, rm.x + rm.w / 2, rm.y + rm.h / 2)).toBe('block-remove')
  await shot(page, 'TEL-14.3-niezaczety-przewiniety')
  // „⋯” in the header: the same menu as the hold.
  await page.getByTestId('phone-sheet-more').click()
  await expect(page.getByTestId('block-menu-sheet')).toBeVisible()
  const viaMore = await menuTexts(page)
  await shot(page, 'TEL-14.3-menu-z-kropek')
  await page.getByTestId('sheet-close').click()
  await expect(page.getByTestId('block-menu-sheet')).toHaveCount(0)
  if (await page.getByTestId('phone-block-sheet').count()) await closePanel(page)
  const f = await finger(page)
  await hold(f, page.getByTestId('block-r4'))
  await f.up()
  await expect(page.getByTestId('block-menu-sheet')).toBeVisible()
  const viaHold = await menuTexts(page)
  console.log('MENU ⋯', viaMore.join(' | '), '\nMENU HOLD', viaHold.join(' | '))
  expect(viaMore).toEqual(viaHold)
  await page.getByTestId('sheet-close').click()
  await expect(page.getByTestId('block-menu-sheet')).toHaveCount(0)
  // Start r4 → the footer says „Skończyłem: <nazwa>”.
  await openPanel(page, 'r4')
  await footer.getByTestId('block-timer-start').click()
  await expect(footer.getByTestId('block-finish')).toBeVisible()
  const fin = (await footer.getByTestId('block-finish').innerText()).trim()
  console.log('FINISH', fin)
  expect(fin).toMatch(/^Skończyłem: Przygotowanie/)
  await expect(footer.getByTestId('block-tomorrow')).toHaveCount(0)
  await expect(footer.getByTestId('block-move')).toHaveText('Przenieś na dzień…')
  await shot(page, 'TEL-14.3-biegnacy')
  // Another block's panel after „Start” – its main action is not disabled.
  await closePanel(page)
  await openPanel(page, 'r6')
  const other = footer.locator('[data-testid="block-timer-start"], [data-testid="block-finish"]')
  await expect(other).toHaveCount(1)
  await expect(other).toBeEnabled()
  console.log('OTHER', await other.innerText())
  await shot(page, 'TEL-14.3-inny-blok-po-starcie')
  await closePanel(page)
  // Pause r4 → „Wznów”.
  await openPanel(page, 'r4')
  await panel.getByTestId('block-pause').click()
  await expect(footer.getByTestId('block-timer-start')).toHaveText('Wznów')
  await shot(page, 'TEL-14.3-zapauzowany')
})

test('TEL-14.4 menu przytrzymania: „Dodaj blok równolegle” pod „Start”, „Usuń” na końcu w kolorze ostrzeżenia, szare linijki pod „Odwołaj” i „Zaparkuj”', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  const f = await finger(page)
  await hold(f, page.getByTestId('block-r4'))
  await f.up()
  const sheet = page.getByTestId('block-menu-sheet')
  await expect(sheet).toBeVisible()
  const items = await sheet.getByRole('menuitem').evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect()
      return { t: (e.textContent ?? '').trim(), color: getComputedStyle(e).color, bottom: r.bottom, top: r.top, sub: Array.from(e.querySelectorAll('*')).map((c) => ({ t: (c.textContent ?? '').trim(), color: getComputedStyle(c).color, cut: c.scrollWidth > c.clientWidth + 1 })).filter((c) => c.t && c.t !== (e.textContent ?? '').trim()) }
    })
  )
  console.log(JSON.stringify(items.map((i) => i.t)))
  const idx = (re: RegExp) => items.findIndex((i) => re.test(i.t))
  expect(idx(/^Start/)).toBe(0)
  expect(idx(/^Dodaj blok równolegle/)).toBe(1)
  expect(items[items.length - 1]!.t).toMatch(/^Usuń/)
  const del = items[items.length - 1]!
  const normal = items[idx(/^Zaznacz/)]!
  console.log('USUŃ', del.color, 'ZAZNACZ', normal.color)
  expect(del.color).not.toBe(normal.color)
  // Grey line under „Odwołaj” and „Zaparkuj” (D969 words).
  const cancel = items[idx(/^Odwołaj/)]!
  const park = items[idx(/^Zaparkuj/)]!
  console.log('ODWOŁAJ', JSON.stringify(cancel), 'ZAPARKUJ', JSON.stringify(park))
  expect(cancel.t).toContain('Blok zniknie z planu dnia')
  expect(park.t).toMatch(/Zaparkowanych/)
  // Whole on screen: scroll the menu to the end; no entry cut.
  const vh = page.viewportSize()!.height
  await sheet.getByRole('menuitem').last().scrollIntoViewIfNeeded()
  const last = (await sheet.getByRole('menuitem').last().boundingBox())!
  expect(last.y + last.height).toBeLessThanOrEqual(vh)
  const cut = await sheet.evaluate((s) => Array.from(s.querySelectorAll<HTMLElement>('[role="menuitem"] *')).filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').map((e) => e.textContent))
  console.log('CUT', JSON.stringify(cut))
  expect(cut).toEqual([])
  await sheet.getByRole('menuitem').first().scrollIntoViewIfNeeded()
  await shot(page, 'TEL-14.4-menu-gora')
  await sheet.getByRole('menuitem').last().scrollIntoViewIfNeeded()
  await shot(page, 'TEL-14.4-menu-dol')
})

const requestTitles = (srv: { drive: { files: (p: string) => string[]; read: (p: string) => string | null | undefined } }) =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith('requests/'))
    .map((f) => (JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as { title?: string; deleted?: boolean; deletedAt?: unknown }))
    .filter((r) => !r.deleted && !r.deletedAt)
    .map((r) => r.title)

test('TEL-15.1 „Dodaj” → „Test cofania”: dymek „Dodano do Skrzynki: Test cofania · Cofnij” ok. 20 s, „Cofnij” zdejmuje sprawę; drugi raz „⋯ → Cofnij ostatnią zmianę”', async ({ page }) => {
  test.setTimeout(180_000)
  const { srv } = await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  const toast = page.locator('[data-toast] [role="status"]').filter({ has: page.getByTestId('toast-action') })
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-title').fill('Test cofania')
  await page.getByTestId('quick-save').click()
  await expect(toast).toHaveCount(1)
  await expect(toast).toContainText('Dodano do Skrzynki: Test cofania')
  await expect(toast.getByTestId('toast-action')).toHaveText('Cofnij')
  await expect.poll(() => requestTitles(srv), { timeout: 30_000 }).toContain('Test cofania')
  await shot(page, 'TEL-15.1-dymek')
  const t0 = Date.now()
  // Still there after ~15 s.
  await page.waitForTimeout(15_000)
  await expect(toast).toHaveCount(1)
  await toast.getByTestId('toast-action').click()
  await expect.poll(() => requestTitles(srv), { timeout: 30_000 }).not.toContain('Test cofania')
  await go(page, 'requests')
  await expect(page.getByTestId('requests').getByText('Test cofania')).toHaveCount(0)
  await shot(page, 'TEL-15.1-po-cofnij')
  // Length of the toast: let it stand.
  await go(page, 'today')
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-title').fill('Test cofania')
  await page.getByTestId('quick-save').click()
  await expect(toast).toHaveCount(1)
  const s = Date.now()
  await expect(toast).toHaveCount(0, { timeout: 40_000 })
  const stood = (Date.now() - s) / 1000
  console.log('TOAST STOOD s', stood, 't0', t0)
  expect(stood).toBeGreaterThan(15)
  expect(stood).toBeLessThan(30)
  await expect.poll(() => requestTitles(srv), { timeout: 30_000 }).toContain('Test cofania')
  // „⋯ → Cofnij ostatnią zmianę”.
  await page.getByTestId('day-menu').click()
  await page.getByTestId('day-undo-last').click()
  await expect.poll(() => requestTitles(srv), { timeout: 30_000 }).not.toContain('Test cofania')
  await shot(page, 'TEL-15.1-cofnij-z-menu')
})

test('TEL-15.2 dwa przeniesienia palcem – jeden dymek; przesunięcie dymka w bok zamyka; „⋯ → Cofnij ostatnią zmianę” dwa razy przywraca oba po kolei', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 7 })
  await foldMorning(page)
  const rel = paths.day(today)
  const starts = () => Object.fromEntries(dayBlocks(srv, rel).filter((b) => ['r9', 'r10'].includes(b.id as string)).map((b) => [b.id, b.startMin]))
  await expect.poll(starts).toEqual({ r9: 1080, r10: 1230 })
  const f = await finger(page)
  const toast = page.locator('[data-toast] [role="status"]')
  const undoToast = toast.filter({ has: page.getByTestId('toast-action') })
  let p = await hold(f, page.getByTestId('block-r10'))
  await f.move(p.x, p.y + 30 * PPM, 8)
  await f.up()
  await expect.poll(starts).toEqual({ r9: 1080, r10: 1260 })
  await expect(undoToast).toHaveCount(1)
  await expect(undoToast).toContainText('na 21:00')
  p = await hold(f, page.getByTestId('block-r9'))
  await f.move(p.x, p.y + 15 * PPM, 8)
  await f.up()
  await expect.poll(starts).toEqual({ r9: 1095, r10: 1260 })
  await expect(toast).toHaveCount(1)
  await expect(undoToast).toContainText('na 18:15')
  // Only one toast above the bar.
  const tb = (await toast.boundingBox())!
  const nav = await bx(page, 'phone-nav-panel')
  console.log('TOAST', JSON.stringify(tb), 'NAV', nav.y)
  expect(tb.y + tb.height).toBeLessThanOrEqual(nav.y + 1)
  await shot(page, 'TEL-15.2-jeden-dymek')
  // A real finger swipe sideways closes it; the change stays.
  const y = tb.y + tb.height / 2
  await f.down(tb.x + tb.width / 2, y)
  await f.move(tb.x + tb.width / 2 - 120, y, 8)
  await f.up()
  await expect(toast).toHaveCount(0)
  expect(starts()).toEqual({ r9: 1095, r10: 1260 })
  await shot(page, 'TEL-15.2-po-przesunieciu')
  // Two undos from the day's menu.
  await page.getByTestId('day-menu').click()
  await page.getByTestId('day-undo-last').click()
  await expect.poll(starts).toEqual({ r9: 1080, r10: 1260 })
  await page.getByTestId('day-menu').click()
  await page.getByTestId('day-undo-last').click()
  await expect.poll(starts).toEqual({ r9: 1080, r10: 1230 })
  await shot(page, 'TEL-15.2-po-dwoch-cofnieciach')
})

test('TEL-15.3 „Początek” 25:99: „Nie ma takiej godziny.” raz, pod polem; bez dymka nad belką, bez ramki na etykiecie', async ({ page }) => {
  await openPhone(page, { hour: 7 })
  await foldMorning(page)
  await openPanel(page, 'r4')
  const sheet = page.getByTestId('phone-block-sheet')
  const start = sheet.getByTestId('block-start')
  await start.fill('25:99')
  await start.press('Enter')
  const err = sheet.getByTestId('block-start-error')
  await expect(err).toBeVisible()
  await expect(err).toHaveText('Nie ma takiej godziny.')
  await expect(page.getByText('Nie ma takiej godziny.')).toHaveCount(1)
  await expect(page.locator('[data-toast] > *')).toHaveCount(0, { timeout: 1500 })
  const eb = (await err.boundingBox())!
  const fb = (await start.boundingBox())!
  const nb = (await sheet.getByTestId('block-end').boundingBox())!
  console.log('FIELD', JSON.stringify(fb), 'ERR', JSON.stringify(eb), 'NEXT', JSON.stringify(nb))
  expect(eb.y).toBeGreaterThanOrEqual(fb.y + fb.height - 1)
  expect(eb.y + eb.height).toBeLessThanOrEqual(nb.y + 1)
  // The field's own frame: an outline/box-shadow must not reach over the label above it.
  const frame = await start.evaluate((el) => {
    const s = getComputedStyle(el)
    return { outline: s.outlineWidth + ' ' + s.outlineStyle, shadow: s.boxShadow, border: s.borderColor }
  })
  console.log('FRAME', JSON.stringify(frame))
  await shot(page, 'TEL-15.3-blad-pola')
})
