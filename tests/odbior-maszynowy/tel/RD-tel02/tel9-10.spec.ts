// RD-tel02 TEL-9.2, TEL-9.3, TEL-10.1, TEL-10.2, TEL-10.3, TEL-10.4: „Dziś” on the phone – putting the panels away (now D898: the icon in the day's
// row, the round button of the menu), the budget's line, focus mode, density.
import { expect, test, type Page } from '@playwright/test'
import { prepare, connect, closeAll, shot, box, textSize, openPhoneSettings, sideOverflow } from './helpers'

test.use({ deviceScaleFactor: 1 })
test.afterEach(closeAll)

async function finger(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Array<{ x: number; y: number; id: number }>) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  return {
    swipe: async (x: number, y: number, dx: number, dy: number, steps = 10) => {
      await send('touchStart', [{ x, y, id: 0 }])
      for (let k = 1; k <= steps; k++) {
        await send('touchMove', [{ x: x + (dx * k) / steps, y: y + (dy * k) / steps, id: 0 }])
        await page.waitForTimeout(16)
      }
      await send('touchEnd', [])
    },
    tap: async (x: number, y: number) => {
      await send('touchStart', [{ x, y, id: 0 }])
      await send('touchEnd', [])
    }
  }
}

const BLOCKS = {
  today: [
    { id: 'pcblock', categoryId: 'inne', name: 'Raport z komputera', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'short', categoryId: 'analiza', name: 'Krótka analiza', startMin: 12 * 60, durationMin: 45, fixed: false, origin: 'user' },
    { id: 'past', categoryId: 'inne', name: 'Poranna sprawa', startMin: 7 * 60, durationMin: 60, fixed: false, origin: 'user' }
  ]
}

test('TEL-9.2 TEL-10.1 chowanie góry, pul i menu na telefonie; przewinięta góra – jedno dotknięcie ⌄; stan synchronizacji; kropka bez sieci', async ({ page, context }) => {
  const { srv } = await prepare(page, { minute: 9 * 60 + 50, insets: true, lanes: true, blocks: BLOCKS })
  await connect(page, srv)
  const f = await finger(page)
  const vh = page.viewportSize()!.height
  await shot(page, 'TEL-10.1-widoczne')
  // No separate rows with a handle alone: the top's toggle is the icon in the day's row (beside „⋯”).
  const icon = await box(page, 'phone-top-hide')
  const menu = await box(page, 'day-menu')
  const title = await box(page, 'day-title')
  expect(Math.abs(icon.y + icon.height / 2 - (menu.y + menu.height / 2)), 'icon in the date row').toBeLessThanOrEqual(2)
  expect(icon.x + icon.width).toBeLessThanOrEqual(menu.x + 1)
  console.log('ICON', JSON.stringify(icon), 'MENU', JSON.stringify(menu), 'TITLE', JSON.stringify(title))
  // The sync's short state in the bar's row, a tap opens „Telefon i synchronizacja”.
  const sync = page.getByTestId('phone-sync')
  await expect(sync).toHaveText(/^✓ \d{1,2}:\d{2}$/, { timeout: 30_000 })
  const header = await box(page, 'phone-header')
  const sb = await box(page, 'phone-sync')
  expect(sb.y + sb.height).toBeLessThanOrEqual(header.y + header.height + 0.5)
  expect(await sideOverflow(page)).toEqual([])
  // (a) ⌃ hides the top, ⌄ shows it – one tap each.
  await page.getByTestId('phone-top-hide').click()
  await expect(page.getByTestId('phone-header')).toBeHidden()
  await expect(page.getByTestId('day-title')).toBeVisible()
  // The card asking (morning plan) stays.
  await expect(page.getByTestId('morning-plan')).toBeVisible()
  await shot(page, 'TEL-10.1-gora-schowana')
  await page.getByTestId('phone-top-show').click()
  await expect(page.getByTestId('phone-header')).toBeVisible()
  // (b) Scroll the day down until the top goes (D830), then ⌄ once.
  const view = await box(page, 'day-scroll')
  const away = page.getByTestId('phone-header-away')
  for (let k = 0; k < 4 && (await away.getAttribute('data-away')) !== 'on'; k++) await f.swipe(view.x + view.width * 0.7, view.y + view.height * 0.8, 0, -250)
  await page.waitForTimeout(600)
  const hidByScroll = (await away.getAttribute('data-away')) === 'on'
  console.log('TOP HIDDEN BY SCROLL', hidByScroll)
  expect(hidByScroll, 'the top scrolled away').toBe(true)
  await shot(page, 'TEL-10.1-gora-przewinieta')
  await expect(page.getByTestId('phone-top-show')).toBeVisible()
  await page.getByTestId('phone-top-show').click()
  await expect(away).toHaveAttribute('data-away', 'off')
  await expect(page.getByTestId('phone-top-hide')).toBeVisible()
  await shot(page, 'TEL-10.1-po-jednym-dotknieciu')
  // (d) The menu: a swipe down hides it, the round button bottom right brings it back (above the home indicator: insets 34).
  const nav = await box(page, 'phone-nav')
  await f.swipe(nav.x + nav.width / 2, nav.y + 6, 0, 60, 6)
  await expect(page.getByTestId('phone-nav')).toHaveCount(0)
  const round = await box(page, 'phone-nav-show')
  console.log('ROUND', JSON.stringify(round), 'vh', vh)
  expect(round.y + round.height, 'round button above the home indicator').toBeLessThanOrEqual(vh - 34 + 0.5)
  expect(round.x + round.width).toBeGreaterThan(page.viewportSize()!.width - 30)
  await shot(page, 'TEL-10.1-menu-schowane')
  await page.getByTestId('phone-nav-show').click()
  await expect(page.getByTestId('phone-nav')).toBeVisible()
  // (c) TEL-9.2: the pools' strip – a swipe right hides it, the tab with four dots by the axis brings it back.
  await page.getByTestId('energy-track').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  const track = await box(page, 'energy-track')
  await f.swipe(track.x + 10, Math.max(track.y, view.y) + 80, 60, 0, 6)
  await expect(page.getByTestId('energy-track')).toHaveCount(0)
  await expect(page.getByTestId('pools-show').locator('[data-testid^="pools-dot-"]')).toHaveCount(4)
  await shot(page, 'TEL-9.2-pule-schowane')
  // (d) the axis still scrolls under a finger and the swipe on it hides nothing.
  const before = await page.getByTestId('day-scroll').evaluate((el) => el.scrollTop)
  await f.swipe(view.x + view.width * 0.5, view.y + view.height * 0.6, 0, -150)
  await page.waitForTimeout(400)
  const after = await page.getByTestId('day-scroll').evaluate((el) => el.scrollTop)
  console.log('AXIS SCROLL', before, after)
  expect(after).not.toBe(before)
  // (e) kept across a start.
  await page.getByTestId('phone-top-show').or(page.getByTestId('phone-top-hide')).first().click()
  if (await page.getByTestId('phone-top-hide').count()) await page.getByTestId('phone-top-hide').click()
  await expect(page.getByTestId('phone-top-show')).toBeVisible()
  const kept = await page.evaluate(() => localStorage.getItem('rd.dayPanels'))
  console.log('KEPT', kept)
  await page.reload()
  await expect(page.getByTestId('block-pcblock')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('phone-top-show')).toBeVisible()
  await expect(page.getByTestId('pools-show')).toBeVisible()
  await shot(page, 'TEL-9.2-po-restarcie')
  // (f) „Sprawy” shows everything: the bar „Teraz” and the menu.
  await page.getByTestId('phone-nav-requests').click()
  await expect(page.getByTestId('phone-header')).toBeVisible()
  await expect(page.getByTestId('phone-nav')).toBeVisible()
  await expect(page.locator('[data-panel-handle]')).toHaveCount(0)
  await shot(page, 'TEL-9.2-sprawy')
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('phone-top-show')).toBeVisible()
  // (e of TEL-10.1) Offline with a change waiting: the hidden top's icon has the amber dot.
  await context.setOffline(true)
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('phone-quick-sheet').locator('input, textarea').first().fill('Sprawa bez sieci')
  await page.getByTestId('phone-quick-sheet').getByRole('button', { name: 'Dodaj' }).click()
  await page.waitForTimeout(500)
  if (await page.getByTestId('phone-quick-sheet').count()) await page.getByTestId('phone-quick-close').click()
  await expect(page.getByTestId('phone-top-dot')).toHaveAttribute('data-dot', 'waiting', { timeout: 30_000 })
  console.log('DOT LABEL', await page.getByTestId('phone-top-show').getAttribute('aria-label'))
  await page.getByTestId('phone-top-show').screenshot({ path: 'test-results/odbior-maszynowy/RD-tel02/TEL-10.1-kropka-ikona.png' })
  await shot(page, 'TEL-10.1-kropka-bez-sieci')
  await page.getByTestId('phone-top-show').click()
  await expect(page.getByTestId('phone-sync')).toBeVisible()
  console.log('SYNC OFFLINE', await page.getByTestId('phone-sync').innerText())
  await shot(page, 'TEL-10.1-stan-bez-sieci')
  // (c) the sync state's tap opens „Telefon i synchronizacja”.
  await page.getByTestId('phone-sync').click()
  await expect(page.getByTestId('phone-sync-text')).toBeVisible()
  await shot(page, 'TEL-10.1-ustawienia-z-synchronizacji')
  await context.setOffline(false)
})

test('TEL-10.2 tryb skupienia: dwukrotne dotknięcie pustej części wiersza daty chowa górę i menu, ponowne pokazuje; bez powiększenia; data – powrót do dziś', async ({ page }) => {
  const { srv } = await prepare(page, { minute: 9 * 60 + 50, blocks: BLOCKS })
  await connect(page, srv)
  const f = await finger(page)
  const icon = await box(page, 'phone-top-hide')
  const next = await box(page, 'day-next')
  // The empty part between „›” and the icon.
  const x = (next.x + next.width + icon.x) / 2
  const y = icon.y + icon.height / 2
  console.log('EMPTY', x, y, 'between', next.x + next.width, icon.x)
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('button')?.getAttribute('data-testid') ?? 'none', [x, y])
  console.log('HIT', hit)
  const zoom = () => page.evaluate(() => window.visualViewport?.scale ?? 1)
  await f.tap(x, y)
  await page.waitForTimeout(80)
  await f.tap(x, y)
  await expect(page.getByTestId('phone-header')).toBeHidden()
  await expect(page.getByTestId('phone-nav')).toHaveCount(0)
  expect(await zoom()).toBe(1)
  await shot(page, 'TEL-10.2-skupienie')
  await page.waitForTimeout(600)
  // The row moved up with the top away: the empty part again.
  const icon2 = await box(page, 'phone-top-show')
  const next2 = await box(page, 'day-next')
  const x2 = (next2.x + next2.width + icon2.x) / 2
  const y2 = icon2.y + icon2.height / 2
  await f.tap(x2, y2)
  await page.waitForTimeout(80)
  await f.tap(x2, y2)
  await expect(page.getByTestId('phone-header')).toBeVisible()
  await expect(page.getByTestId('phone-nav')).toBeVisible()
  expect(await zoom()).toBe(1)
  // Another day, then one tap of the date – back to today.
  await page.getByTestId('day-next').click()
  const other = await page.getByTestId('day-title').innerText()
  await page.getByTestId('day-title').click()
  await page.waitForTimeout(500)
  const back = await page.getByTestId('day-title').innerText()
  console.log('DATES', other, '->', back)
  expect(back).toMatch(/Dziś/)
  // Double tap on the date: one jump only (today stays today).
  await page.getByTestId('day-next').click()
  const t = await box(page, 'day-title')
  await f.tap(t.x + t.width / 2, t.y + t.height / 2)
  await page.waitForTimeout(80)
  await f.tap(t.x + t.width / 2, t.y + t.height / 2)
  await page.waitForTimeout(600)
  const dbl = await page.getByTestId('day-title').innerText()
  console.log('DOUBLE ON DATE', dbl)
  expect(dbl).toMatch(/Dziś/)
  await expect(page.getByTestId('phone-header')).toBeVisible()
  await shot(page, 'TEL-10.2-po-dacie')
})

test('TEL-9.3 TEL-10.3 linia budżetu (Zwykła: własny wiersz; Gęsta: wiersz z przyciskami, D898) przy 100 i 130 %; krótki kafelek; pole pobudki', async ({ page }) => {
  const { srv } = await prepare(page, { minute: 9 * 60 + 50, blocks: BLOCKS })
  await connect(page, srv)
  for (const density of ['Zwykła', 'Gęsta']) {
    await openPhoneSettings(page)
    await page.getByTestId('phone-density-pick').getByRole('radio', { name: density }).click()
    for (const label of ['100 %', '130 %']) {
      await textSize(page, label)
      await page.getByTestId('phone-nav-today').click()
      await page.getByTestId('day-summary').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const sum = await box(page, 'day-summary')
      const row = await page.getByTestId('day-summary').evaluate((el) => el.parentElement!.getBoundingClientRect().toJSON() as { x: number; width: number })
      const scr = await page.evaluate(() => document.documentElement.clientWidth)
      const lines = await page.getByTestId('day-summary').evaluate((el) => { const lh = parseFloat(getComputedStyle(el).lineHeight) || 16; return Math.round(el.getBoundingClientRect().height / lh) })
      const at = `${density} ${label}`
      console.log(at, 'SUMMARY', JSON.stringify(sum), 'ROW', JSON.stringify(row), 'screen', scr, 'lines', lines, 'text', await page.getByTestId('day-summary').innerText())
      if (density === 'Zwykła') expect(sum.width, `${at}: the line's own row`).toBeGreaterThanOrEqual(row.width - 1)
      // Never a narrow column broken over several rows.
      expect(sum.width, `${at}: not a narrow column`).toBeGreaterThan(scr * 0.5)
      for (const id of ['confirm-past', 'energy-legend-toggle', 'day-summary-more']) {
        if (!(await page.getByTestId(id).count())) continue
        const b = await box(page, id)
        console.log(at, id, JSON.stringify(b))
        expect(b.x + b.width, `${at}: ${id} inside the screen`).toBeLessThanOrEqual(scr + 0.5)
      }
      expect(await sideOverflow(page)).toEqual([])
      await shot(page, `TEL-9.3-budzet-${density === 'Gęsta' ? 'gesta' : 'zwykla'}-${label.replace(' %', '')}`)
    }
  }
  await textSize(page, '100 %')
  await page.getByTestId('phone-nav-today').click()
  // TEL-10.3: 44 px an hour; a short tile (45 min) – name and hour on one line, nothing cut.
  const ppm = Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
  console.log('PPM', ppm)
  expect(ppm).toBeCloseTo(44 / 60, 3)
  const tile = page.getByTestId('block-short')
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const cut = await tile.evaluate((el) => Array.from(el.querySelectorAll<HTMLElement>('*')).filter((c) => c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).textOverflow !== 'ellipsis' && c.children.length === 0).map((c) => c.textContent))
  console.log('SHORT TILE', JSON.stringify(await tile.innerText()), 'cut', JSON.stringify(cut))
  await shot(page, 'TEL-10.3-krotki-kafelek')
  // The wake field 34 px.
  const wake = await box(page, 'day-wake')
  console.log('WAKE', JSON.stringify(wake))
  expect(wake.height).toBeCloseTo(34, 0)
  await page.getByTestId('day-scroll').evaluate((el) => el.scrollTo(0, 0))
  await shot(page, 'TEL-10.3-wiersze-nad-osia')
})

test('TEL-10.4 Gęstość: Zwykła (oś 66 px/h) pamiętana po starcie, domyślnie Gęsta, ikona w wierszu daty', async ({ page }) => {
  const { srv } = await prepare(page, { minute: 9 * 60 + 50, blocks: BLOCKS })
  await connect(page, srv)
  const ppm = async () => Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-density'))).toBe('dense')
  expect(await ppm()).toBeCloseTo(44 / 60, 3)
  await openPhoneSettings(page)
  const pick = page.getByTestId('phone-density-pick')
  await expect(pick.getByRole('radio', { name: 'Gęsta' })).toBeChecked()
  for (const r of await pick.getByRole('radio').all()) {
    const hit = await r.evaluate((el) => { const b = el.getBoundingClientRect(); const s = getComputedStyle(el, '::after'); const o = (v: string) => Math.max(0, -parseFloat(v) || 0); return { w: b.width, h: b.height + o(s.top) + o(s.bottom) } })
    console.log('DENSITY RADIO', await r.innerText(), JSON.stringify(hit))
  }
  await shot(page, 'TEL-10.4-ustawienie')
  await pick.getByRole('radio', { name: 'Zwykła' }).click()
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('block-pcblock')).toBeVisible()
  expect(await ppm()).toBeCloseTo(1.1, 3)
  await expect(page.getByTestId('phone-top-hide')).toBeVisible()
  await shot(page, 'TEL-10.4-zwykla')
  await page.reload()
  await expect(page.getByTestId('block-pcblock')).toBeVisible({ timeout: 60_000 })
  expect(await ppm()).toBeCloseTo(1.1, 3)
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-density'))).toBe('normal')
  await openPhoneSettings(page)
  await page.getByTestId('phone-density-pick').getByRole('radio', { name: 'Gęsta' }).click()
  await page.getByTestId('phone-nav-today').click()
  expect(await ppm()).toBeCloseTo(44 / 60, 3)
  await shot(page, 'TEL-10.4-gesta')
})

test('TEL-10.3 brzeg bloku 45 min daje się rozciągnąć palcem (Gęsta)', async ({ page }) => {
  const { srv, today } = await prepare(page, { minute: 9 * 60 + 50, blocks: BLOCKS })
  await connect(page, srv)
  const tile = page.getByTestId('block-short')
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const b = (await tile.boundingBox())!
  console.log('TILE 45', JSON.stringify(b))
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Array<{ x: number; y: number; id: number }>) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const x = b.x + b.width * 0.4
  const y = b.y + b.height - 6
  await send('touchStart', [{ x, y, id: 0 }])
  await expect(tile).toHaveAttribute('data-held', 'true')
  for (let k = 1; k <= 6; k++) await send('touchMove', [{ x, y: y + (30 * (44 / 60) * k) / 6, id: 0 }])
  const hint = await page.getByTestId('edge-hint').innerText().catch(() => '(brak)')
  console.log('HINT', hint)
  await page.screenshot({ path: 'test-results/odbior-maszynowy/RD-tel02/TEL-10.3-rozciaganie-45.png' })
  await send('touchEnd', [])
  const { paths } = await import('../../../../src/shared/data/paths')
  await expect
    .poll(() => {
      const raw = srv.drive.read(`Dokumenty/Regulated Day/${paths.day(today)}`) ?? '{}'
      const blk = (JSON.parse(raw) as { blocks?: Array<{ id: string; startMin: number; durationMin: number }> }).blocks?.find((x) => x.id === 'short')
      return blk ? [blk.startMin, blk.durationMin] : null
    }, { timeout: 30_000 })
    .toEqual([12 * 60, 75])
})
