// RD-tel02 TEL-11.1–11.3: density on Tydzień, Kalendarz, Sprawy, „Więcej” and the other screens (D901, D906; later D956, D979).
import { expect, test, type Page } from '@playwright/test'
import { prepare, connect, closeAll, shot, box, openPhoneSettings, sideOverflow, FOLDER } from './helpers'
import { paths } from '../../../../src/shared/data/paths'
import { newRequest, newTask } from '../../../../src/shared/model/requests'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../e2e-mobile/clock'

test.use({ deviceScaleFactor: 1 })
test.afterEach(closeAll)

const BLOCKS = {
  today: [
    { id: 'b1', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'b2', categoryId: 'sesja', name: 'Sesja nauki', startMin: 27 * 60, durationMin: 90, fixed: true, origin: 'user' },
    { id: 'b4', categoryId: 'inne', name: 'Obiad', startMin: 12 * 60, durationMin: 60, fixed: true, origin: 'user' }
  ],
  tomorrow: [{ id: 'b3', categoryId: 'inne', name: 'Analiza', startMin: 13 * 60, durationMin: 60, fixed: false, origin: 'user' }]
}

async function open(page: Page) {
  const minute = 15 * 60
  const r = await prepare(page, { minute, blocks: BLOCKS })
  const now = runDayAt(minute)
  const put = (id: string, rec: Record<string, unknown> | null) => r.srv.drive.put(`${FOLDER}/${paths.record('request', id)}`, JSON.stringify(rec))
  put('t1', newTask('t1', now, r.today, { title: 'Wymienić filtr w kuchni', list: 'today', estimateMin: 30, dueDate: addDays(r.today, 3), priority: 'p1' }))
  put('t2', newTask('t2', now + 1, r.today, { title: 'Zadzwonić do banku w sprawie karty kredytowej i limitu na wyjazd za granicę', list: 'inbox', estimateMin: 15, priority: 'p3' }))
  put('t3', newTask('t3', now + 2, r.today, { title: 'Odebrać paczkę', list: 'inbox', estimateMin: 10, dueDate: addDays(r.today, 1) }))
  put('r1', newRequest('r1', now + 3, { person: null, estimateMin: 20, note: 'Pomoc z komputerem' }))
  await page.setViewportSize({ width: 390, height: 844 })
  await connect(page, r.srv)
  return r
}

async function goWeek(page: Page, mode: 'week' | '3days' | 'agenda') {
  await page.getByTestId('phone-nav-week').click()
  await expect(page.getByTestId('week')).toBeVisible()
  await page.getByTestId(`week-mode-${mode}`).click()
  await expect(page.getByTestId('week')).toHaveAttribute('data-mode', mode)
}

test('TEL-11.1 Tydzień (3 widoki, legenda „?”), Kalendarz (blok przez północ), „3 dni” po zmianie gęstości', async ({ page }) => {
  const { today } = await open(page)
  for (const mode of ['week', '3days', 'agenda'] as const) {
    await goWeek(page, mode)
    await page.waitForTimeout(400)
    await shot(page, `TEL-11.1-tydzien-${mode}`)
  }
  await goWeek(page, 'week')
  const toggle = page.getByTestId('week-energy-legend-toggle')
  await expect(toggle).toBeVisible()
  const row = await box(page, 'week-hint-row')
  const t0 = await box(page, 'week-energy-legend-toggle')
  expect(t0.y + t0.height, '„?” in the hint row').toBeLessThanOrEqual(row.y + row.height + 0.5)
  await toggle.click()
  const legend = await box(page, 'week-energy-legend')
  const t1 = await box(page, 'week-energy-legend-toggle')
  expect(Math.abs(t1.y - t0.y)).toBeLessThanOrEqual(0.5)
  expect(legend.y).toBeGreaterThanOrEqual(row.y + row.height - 0.5)
  expect(legend.y).toBeLessThanOrEqual(row.y + row.height + 12)
  await shot(page, 'TEL-11.1-legenda')
  await toggle.click()
  // „3 dni”: 48 px an hour.
  await goWeek(page, '3days')
  const ppm3 = Number(await page.locator('[data-testid="week"] [data-ppm]').first().getAttribute('data-ppm').catch(() => 'NaN'))
  console.log('3DAYS PPM', ppm3)
  // Kalendarz – the day with the block across midnight.
  await page.keyboard.press('Control+2')
  await expect(page.getByTestId('calendar')).toBeVisible()
  await page.getByTestId(`day-${today}`).click()
  await expect(page.getByTestId('day-peek')).toBeVisible()
  const over = page.getByTestId('day-peek-row').filter({ hasText: '+1' }).first()
  await expect(over).toBeVisible()
  const names = await page.getByTestId('day-peek-row').evaluateAll((rows) => rows.map((r) => { const kids = Array.from(r.children) as HTMLElement[]; return { text: (r as HTMLElement).innerText.replace(/\n/g, ' | '), nameX: kids[1]?.getBoundingClientRect().left ?? -1, h: r.getBoundingClientRect().height } }))
  console.log('PEEK ROWS', JSON.stringify(names))
  const xs = new Set(names.map((n) => Math.round(n.nameX)))
  expect(xs.size, 'names in one column').toBe(1)
  const openB = await box(page, 'day-peek-open')
  const close = await box(page, 'day-peek-close')
  expect(Math.abs(openB.y + openB.height / 2 - (close.y + close.height / 2))).toBeLessThanOrEqual(4)
  await shot(page, 'TEL-11.1-kalendarz-dzien')
  await page.getByTestId('day-peek-close').click()
  // „Zwykła”, back to „3 dni”: the axis at the current hour (15:00).
  await openPhoneSettings(page)
  await page.getByTestId('phone-density-pick').getByRole('radio', { name: 'Zwykła' }).click()
  // Back to „3 dni” by the menu (the view stays „3 dni”; a tap of the active „3 dni” itself puts the axis at its top – see notes).
  await page.getByTestId('phone-nav-week').click()
  await expect(page.getByTestId('week')).toHaveAttribute('data-mode', '3days')
  await page.waitForTimeout(1200)
  const marks = await page.getByTestId('week').evaluate((w) => {
    const vh = window.innerHeight
    const out: string[] = []
    for (const el of Array.from(w.querySelectorAll<HTMLElement>('[data-testid*="now"], [data-now]'))) { const r = el.getBoundingClientRect(); out.push(`${el.dataset.testid ?? 'data-now'} y=${Math.round(r.y)} h=${Math.round(r.height)} vis=${r.y >= 0 && r.y <= vh}`) }
    const hours = Array.from(w.querySelectorAll<HTMLElement>('*')).filter((e) => e.children.length === 0 && /^1[45]:00$/.test(e.textContent ?? '')).map((e) => `${e.textContent}@${Math.round(e.getBoundingClientRect().y)}`)
    return { out, hours, vh }
  })
  console.log('3DAYS ZWYKLA MARKS', JSON.stringify(marks))
  const h15 = marks.hours.find((h) => h.startsWith('15:00'))
  expect(h15, 'the 15:00 hour shown').toBeTruthy()
  const y15 = Number(h15!.split('@')[1])
  expect(y15, '15:00 in view after the density change').toBeGreaterThan(0)
  expect(y15).toBeLessThan(marks.vh)
  await shot(page, 'TEL-11.1-3dni-zwykla')
})

test('TEL-11.2 Sprawy: wiersz w dwóch liniach, rozwinięcie, „zrobione”', async ({ page }) => {
  const { srv } = await open(page)
  await page.getByTestId('phone-nav-requests').click()
  await expect(page.getByTestId('case-row').first()).toBeVisible()
  const rows = page.getByTestId('case-row')
  const info = await rows.evaluateAll((els) => els.map((r) => ({ id: (r as HTMLElement).dataset.case, text: (r as HTMLElement).innerText.replace(/\n/g, ' | '), h: Math.round(r.getBoundingClientRect().height) })))
  console.log('ROWS', JSON.stringify(info, null, 1))
  // The long title: ended with „…” (or wrapped in two lines), never cut mid-glyph without it.
  const long = page.locator('[data-testid="case-row"][data-case="t2"] [data-testid="case-title-text"]')
  if (await long.count()) {
    const st = await long.evaluate((el) => { const s = getComputedStyle(el); return { clamp: s.webkitLineClamp, ov: s.textOverflow, sh: el.scrollHeight, ch: el.clientHeight } })
    console.log('LONG TITLE', JSON.stringify(st))
  }
  // „Listy · Macierz” in the row of „+ Zadanie / + Prośba”.
  for (const id of ['cases-view-lists', 'cases-view-matrix', 'case-add-task', 'case-add-request']) if (await page.getByTestId(id).count()) console.log('BTN', id, JSON.stringify(await box(page, id)))
  await shot(page, 'TEL-11.2-sprawy')
  // Expand one (tap on the title).
  await page.locator('[data-testid="case-row"][data-case="t1"] [data-testid="case-title-text"]').click()
  await page.waitForTimeout(400)
  await shot(page, 'TEL-11.2-rozwinieta')
  const expanded = await page.locator('[data-testid="case-row"][data-case="t1"]').innerText()
  console.log('EXPANDED', expanded.replace(/\n/g, ' | '))
  const hint = page.locator('[data-testid="case-row"][data-case="t1"] [data-testid*="hint"]')
  console.log('HINTS', await hint.count(), (await hint.allInnerTexts()).join(' / '))
  // Tick „zrobione” on t3 – it does not open the row.
  const t3 = page.locator('[data-testid="case-row"][data-case="t3"]')
  const before = (await t3.boundingBox())!.height
  const check = t3.getByTestId('case-done-check')
  const cb = (await check.boundingBox())!
  console.log('DONE CHECK', JSON.stringify(cb))
  await check.click()
  await page.waitForTimeout(600)
  const file = () => JSON.parse(srv.drive.read(`${FOLDER}/${paths.record('request', 't3')}`) ?? '{}') as { state?: string; list?: string }
  await expect.poll(() => file().state, { timeout: 30_000 }).toBe('done')
  const after = await t3.boundingBox().catch(() => null)
  console.log('T3 after', before, after?.height)
  await shot(page, 'TEL-11.2-zrobione')
})

test('TEL-11.3 „Więcej”, ustawienia telefonu, Statystyki, Szablony, Rutyny, Pokój, Historia, Ustawienia, arkusz – Gęsta i Zwykła', async ({ page }) => {
  await open(page)
  for (const density of ['Gęsta', 'Zwykła']) {
    const tag = density === 'Gęsta' ? 'gesta' : 'zwykla'
    await openPhoneSettings(page)
    await page.getByTestId('phone-density-pick').getByRole('radio', { name: density }).click()
    const notify = page.getByTestId('phone-notify')
    const nb = await notify.boundingBox()
    console.log(density, 'NOTIFY', JSON.stringify(nb))
    await shot(page, `TEL-11.3-telefon-${tag}`)
    await page.getByTestId('phone-nav-more').click()
    await shot(page, `TEL-11.3-wiecej-${tag}`)
    const items = await page.locator('[data-testid^="phone-more-"]').evaluateAll((els) => els.map((e) => `${(e as HTMLElement).dataset.testid}:${Math.round(e.getBoundingClientRect().height)}`))
    console.log(density, 'MORE', items.join(' '))
    for (const name of ['Statystyki', 'Szablony', 'Rutyny', 'Pokój', 'Historia', 'Ustawienia']) {
      await page.getByTestId('phone-nav-more').click()
      const item = page.locator('[data-testid^="phone-more-"]').filter({ hasText: name }).first()
      await item.click()
      await page.waitForTimeout(500)
      const ov = await sideOverflow(page)
      if (ov.length) console.log(density, name, 'SIDEWAYS', JSON.stringify(ov))
      expect.soft(ov, `${density} ${name}: sideways`).toEqual([])
      await shot(page, `TEL-11.3-${name.toLowerCase().replace('ó', 'o')}-${tag}`)
    }
    // A sheet: the block's panel.
    await page.getByTestId('phone-nav-today').click()
    const tile = page.getByTestId('block-b4')
    await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const tb = (await tile.boundingBox())!
    await tile.click({ position: { x: 10, y: Math.round(tb.height / 2) } })
    await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
    await page.waitForTimeout(400)
    const close = page.getByTestId('phone-sheet-close')
    const hit = await close.evaluate((el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el, '::after'); const o = (v: string) => Math.max(0, -parseFloat(v) || 0); return { w: r.width + o(s.left) + o(s.right), h: r.height + o(s.top) + o(s.bottom), vw: r.width, vh: r.height } })
    console.log(density, 'SHEET CLOSE', JSON.stringify(hit))
    await shot(page, `TEL-11.3-arkusz-${tag}`)
    await close.click()
  }
})
