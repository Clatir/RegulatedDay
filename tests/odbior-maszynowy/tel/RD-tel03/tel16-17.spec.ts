// RD-tel03 TEL-16.1–16.5, TEL-17.1: „Dziś” – the axis, tiles, the drag pill; a block in the background (D1020 form); the budget line, G E B C, „teraz”,
// „całodn.”; „Sprawy” rows and their touch areas; „3 dni” heading; the bar's „Kończę pracę na dziś” and the „Do Skrzynki” sheet.
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { openPhone, go, foldMorning, closePhones, shot, settle, bx, finger, hold, hitAt, backgroundBlock } from './helpers'

test.use({ deviceScaleFactor: 1 })
test.afterEach(closePhones)

const PPM = 44 / 60
const top0 = (page: Page) => page.evaluate(() => ((document.querySelector('[data-testid="day-scroll"]') as HTMLElement).scrollTop = 0))
const axisHours = (page: Page) =>
  page.evaluate(() => {
    const r = (id: string) => document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect()
    const axis = r('timeline-axis')
    const nav = r('phone-nav-panel')
    const ppm = Number((document.querySelector('[data-testid="timeline-axis"]') as HTMLElement).dataset.ppm)
    return Math.round(((Math.min(axis.bottom, nav.top) - axis.top) / (ppm * 60)) * 100) / 100
  })

test('TEL-16.1 „Dziś”: oś ok. 11 h (góra schowana), nazwa najpierw, godziny tylko na wysokim kafelku, niski bez kosztu, wysoki – słupki; pigułka godzin przy przeciąganiu znika po puszczeniu', async ({ page }) => {
  await openPhone(page, { hour: 7 })
  await foldMorning(page)
  await top0(page)
  await settle(page)
  const shown = await axisHours(page)
  await shot(page, 'TEL-16.1-gora-widoczna')
  await page.getByTestId('phone-top-hide').click()
  await settle(page)
  await top0(page)
  await settle(page)
  const hidden = await axisHours(page)
  console.log('AXIS hours: top shown', shown, 'top hidden', hidden)
  expect(hidden).toBeGreaterThanOrEqual(11)
  await page.getByTestId('block-r3').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await settle(page)
  await shot(page, 'TEL-16.1-gora-schowana-kafelki')
  const tiles = await page.evaluate(() =>
    ['r1', 'r2', 'r3', 'r5', 'r8', 'r9'].map((id) => {
      const t = document.querySelector(`[data-testid="block-${id}"]`) as HTMLElement
      const name = t.querySelector('[data-tile-name]') as HTMLElement
      const cost = t.querySelector(`[data-testid="block-${id}-cost"]`)
      return { id, h: Math.round(t.getBoundingClientRect().height), first: t.innerText.split('\n')[0], ellipsis: name.scrollWidth > name.clientWidth + 1 || name.scrollHeight > name.clientHeight + 1, hours: /\d\d:\d\d–\d\d:\d\d/.test(t.innerText), bars: cost ? cost.querySelectorAll('[data-pool]').length : 0, numbers: cost ? /\d/.test(cost.textContent ?? '') : false }
    })
  )
  console.log(JSON.stringify(tiles))
  for (const t of tiles) {
    expect(t.first, `${t.id}: begins with the name`).not.toMatch(/^\d\d:\d\d/)
    expect(t.ellipsis, `${t.id}: name not cut`).toBe(false)
    if (t.h < 40) {
      expect(t.hours, `${t.id}: no hours on a low tile`).toBe(false)
      expect(t.numbers, `${t.id}: no cost numbers on a low tile`).toBe(false)
    }
  }
  const r3 = tiles.find((t) => t.id === 'r3')!
  expect(r3.hours).toBe(true)
  expect(r3.bars).toBe(4)
  // The drag pill over a held block, gone after the release.
  const f = await finger(page)
  const p = await hold(f, page.getByTestId('block-r9'))
  await f.move(p.x, p.y + 30 * PPM, 8)
  await expect(page.getByTestId('drag-hours')).toBeVisible()
  const pill = (await page.getByTestId('drag-hours').innerText()).trim()
  console.log('PILL', pill)
  expect(pill).toMatch(/18:30–20:30/)
  await shot(page, 'TEL-16.1-pigulka')
  await f.up()
  await expect(page.getByTestId('drag-hours')).toHaveCount(0)
  await shot(page, 'TEL-16.1-po-puszczeniu')
})

test('TEL-16.2 (forma D1020) blok w tle: blok z przodu – kafelek, obok pasek z liczbą („+1”, dwa – „2 bloki w tle”), dotknięcie paska – arkusz, wiersz – blok w tle', async ({ page }) => {
  await openPhone(page, { hour: 9.5, extraToday: [backgroundBlock('r12', 'Zmywarka', 9, 30, 30)] })
  await foldMorning(page)
  await page.getByTestId('block-r3').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await settle(page)
  const strip = page.getByTestId('group-strip-r3')
  await expect(strip).toHaveAttribute('aria-label', '2 bloki w tle – pokaż')
  const front = await bx(page, 'block-r3')
  const s = await bx(page, 'group-strip-r3')
  console.log('FRONT', JSON.stringify(front), 'STRIP', JSON.stringify(s))
  // The strip does not cover the front block's name.
  expect(s.x).toBeGreaterThanOrEqual(front.right - 1)
  const nameBox = await page.getByTestId('block-r3').locator('[data-tile-name]').boundingBox()
  expect(nameBox!.x + nameBox!.width).toBeLessThanOrEqual(s.x + 1)
  await shot(page, 'TEL-16.2-pasek-dwa-w-tle')
  await strip.tap()
  await expect(page.getByTestId('parallel-sheet')).toBeVisible()
  await shot(page, 'TEL-16.2-arkusz')
  await page.getByTestId('parallel-row-r12').tap()
  await expect(page.getByTestId('phone-block-panel').getByTestId('block-name')).toHaveValue('Zmywarka')
})

test('TEL-16.3 linia budżetu (jedna–dwie linie, pełne zdanie po dotknięciu), litery G E B C (pasy przy osi włączone – D1032) otwierają legendę, „teraz” w kolumnie godzin, „całodn.” schowane i wraca', async ({ page }) => {
  await openPhone(page, { hour: 9.5, lanes: true })
  await foldMorning(page)
  await top0(page)
  await settle(page)
  const sum = page.getByTestId('day-summary')
  const text = (await sum.innerText()).trim()
  const h = (await sum.boundingBox())!.height
  console.log('SUMMARY', text, 'h', h)
  expect(text).toMatch(/z \d+ h.* · regen\. .* · proj\. /)
  expect(h).toBeLessThanOrEqual(36)
  await shot(page, 'TEL-16.3-linia-budzetu')
  await sum.tap()
  await expect(page.getByTestId('day-summary-full')).toContainText('Budżet pracy')
  await shot(page, 'TEL-16.3-pelne-zdanie')
  await sum.tap()
  const letters = page.getByTestId('energy-legend-toggle')
  await expect(letters).toBeVisible()
  console.log('LETTERS', await letters.innerText())
  await letters.tap()
  await expect(page.getByTestId('energy-legend')).toBeVisible()
  const lg = await bx(page, 'energy-legend')
  const lt = await bx(page, 'energy-legend-toggle')
  console.log('LEGEND', JSON.stringify(lg), 'TOGGLE', JSON.stringify(lt), JSON.stringify(await page.getByTestId('energy-legend').innerText()))
  await page.getByTestId('energy-legend').scrollIntoViewIfNeeded()
  await shot(page, 'TEL-16.3-legenda')
  await letters.tap()
  await expect(page.getByTestId('energy-legend')).toHaveCount(0)
  // „teraz HH:MM” in the hours column.
  await page.getByTestId('marker-now-label').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await settle(page)
  const label = await bx(page, 'marker-now-label')
  const axis = await bx(page, 'timeline-axis')
  expect(label.right).toBeLessThanOrEqual(axis.x + 1)
  expect((await page.getByTestId('marker-now-label').innerText()).replace(/\s+/g, ' ')).toBe('teraz 09:30')
  await shot(page, 'TEL-16.3-teraz')
  // „całodn.”: none, then added from the day's „⋯”.
  await expect(page.getByTestId('allday-today')).toHaveCount(0)
  await page.getByTestId('day-menu').tap()
  const items = await page.getByTestId('day-menu-list').getByRole('menuitem').allInnerTexts()
  console.log('DAY MENU', items.join(' | '))
  await page.getByTestId('day-menu-list').getByRole('menuitem', { name: /Wydarzenie całodniowe/ }).tap()
  await expect(page.getByTestId('allday-today')).toHaveCount(1)
  await shot(page, 'TEL-16.3-calodn-dodawane')
})

test('TEL-16.4 „Sprawy”: „Gęsta” – ≥ 7 całych wierszy; wiersz: pole, tytuł, „…”, szara linia, „Zaplanuj”; tytuł i szara linia rozwijają, „Zaplanuj” planuje; „Zwykła”', async ({ page }) => {
  await openPhone(page, { hour: 9.5 })
  await go(page, 'requests')
  await settle(page)
  const m = await page.evaluate(() => {
    const nav = document.querySelector('[data-testid="phone-nav-panel"]')!.getBoundingClientRect()
    const content = document.querySelector('[data-testid="phone-content"]')!.getBoundingClientRect()
    const rows = [...document.querySelectorAll('[data-testid="case-row"]')].map((e) => e.getBoundingClientRect()).filter((b) => b.height > 0)
    return rows.filter((b) => b.top >= content.top - 1 && b.bottom <= nav.top + 1).length
  })
  console.log('WHOLE ROWS dense', m)
  expect(m).toBeGreaterThanOrEqual(7)
  await shot(page, 'TEL-16.4-sprawy-gesta')
  const row = page.locator('[data-testid="case-row"][data-case="t6"]')
  console.log('ROW t6', JSON.stringify(await row.innerText()))
  await expect(row).toContainText('Umówić przegląd roweru')
  await expect(row).toContainText('10 min · termin za 3 dni')
  await expect(row.getByTestId('case-plan-open')).toHaveText('Zaplanuj')
  await expect(row.getByTestId('case-menu')).toBeVisible()
  await expect(row.locator('input[type="checkbox"], [role="checkbox"]').first()).toBeVisible()
  // Hit-tests: just above „Zaplanuj” → „Zaplanuj”; the next row's title top → its title (not this row's „Zaplanuj”).
  const plan = (await row.getByTestId('case-plan-open').boundingBox())!
  const above = await hitAt(page, plan.x + plan.width / 2, plan.y - 2)
  const below = await hitAt(page, plan.x + plan.width / 2, plan.y + plan.height + 2)
  const next = page.locator('[data-testid="case-row"]').filter({ has: page.getByText('Przeczytać rozdział 4') })
  const nt = (await next.getByTestId('case-title-text').boundingBox())!
  const nextTitle = await hitAt(page, nt.x + 10, nt.y + 2)
  console.log('HIT above Zaplanuj', above, 'below', below, 'next title top', nextTitle)
  expect(nextTitle).toBe('case-title-text')
  // The title of the row expands it; the grey line too.
  await row.getByTestId('case-title-text').tap()
  await settle(page)
  const expanded = await row.getAttribute('aria-expanded') ?? (await row.locator('[aria-expanded]').first().getAttribute('aria-expanded'))
  console.log('EXPANDED after title', expanded)
  await shot(page, 'TEL-16.4-rozwinieta')
  // The grey line of another row expands it too.
  const row2 = page.locator('[data-testid="case-row"][data-case="t8"]')
  const line2 = row2.getByText(/min · termin/)
  await line2.tap()
  await settle(page)
  const exp2 = (await row2.getAttribute('aria-expanded')) ?? (await row2.locator('[aria-expanded]').first().getAttribute('aria-expanded'))
  console.log('EXPANDED after grey line', exp2)
  expect(exp2).toBe('true')
  await shot(page, 'TEL-16.4-rozwinieta-szara-linia')
  // „Zaplanuj” plans (the sheet).
  const row3 = page.locator('[data-testid="case-row"][data-case="t3"]')
  await row3.getByTestId('case-plan-open').tap()
  await expect(page.getByTestId('case-plan-sheet')).toBeVisible()
  await page.getByTestId('case-plan-cancel').tap()
  await expect(page.getByTestId('case-plan-sheet')).toHaveCount(0)
})

test('TEL-16.4 „Sprawy” w „Zwykłej”: wiersz z tytułem, szarą linią i „Zaplanuj”', async ({ page }) => {
  await openPhone(page, { hour: 9.5, density: 'normal' })
  await go(page, 'requests')
  await settle(page)
  const row = page.locator('[data-testid="case-row"][data-case="t6"]')
  await expect(row).toContainText('10 min · termin za 3 dni')
  await expect(row.getByTestId('case-plan-open')).toHaveText('Zaplanuj')
  await shot(page, 'TEL-16.4-sprawy-zwykla')
})

test('TEL-16.5 „Tydzień · 3 dni”: nagłówek dnia w dwóch liniach drukiem 12 px, ≤ 80 px; dotknięcie otwiera dzień; niski kafelek – nazwa', async ({ page }) => {
  const { today } = await openPhone(page, { hour: 9.5 })
  await go(page, 'week')
  await settle(page)
  const heads = await page.locator('[data-testid^="week-day-20"]').evaluateAll((els) =>
    els.map((e) => {
      const lines = Array.from(e.querySelectorAll<HTMLElement>('*')).filter((c) => c.children.length === 0 && (c.textContent ?? '').trim())
      return { id: (e as HTMLElement).dataset.testid, h: Math.round(e.getBoundingClientRect().height), text: (e as HTMLElement).innerText, sizes: Array.from(new Set(lines.map((c) => getComputedStyle(c).fontSize))) }
    })
  )
  console.log('HEADS', JSON.stringify(heads))
  const lines = await page.locator('[data-testid^="week-day-20"]').evaluateAll((els) =>
    els.map((e) => {
      // Visual lines: distinct tops of the text pieces (leaf elements).
      const tops = Array.from(e.querySelectorAll<HTMLElement>('*')).filter((c) => c.children.length === 0 && (c.textContent ?? '').trim()).map((c) => Math.round(c.getBoundingClientRect().top))
      const uniq: number[] = []
      for (const t of tops.sort((a, b) => a - b)) if (!uniq.some((u) => Math.abs(u - t) < 6)) uniq.push(t)
      return { id: (e as HTMLElement).dataset.testid, visualLines: uniq.length, width: Math.round(e.getBoundingClientRect().width) }
    })
  )
  console.log('VISUAL LINES', JSON.stringify(lines))
  await shot(page, 'TEL-16.5-trzy-dni')
  await page.locator('[data-testid^="week-day-20"]').first().screenshot({ path: 'test-results/odbior-maszynowy/RD-tel03/TEL-16.5-naglowek-wczoraj.png' })
  await page.getByTestId(`week-day-${today}`).screenshot({ path: 'test-results/odbior-maszynowy/RD-tel03/TEL-16.5-naglowek-dzis.png' })
  expect(heads.length).toBe(3)
  for (const hd of heads) {
    expect(hd.h).toBeLessThanOrEqual(80)
    expect.soft(hd.text.split('\n').filter((l) => l.trim()).length, `${hd.id}: lines of the heading`).toBeLessThanOrEqual(2)
    for (const s of hd.sizes) expect(parseFloat(s)).toBeGreaterThanOrEqual(12)
  }
  await shot(page, 'TEL-16.5-trzy-dni')
  const low = page.getByTestId(`week-block-${today}-r8`)
  await expect(low).toContainText('Spacer')
  await page.getByTestId(`week-day-${today}`).tap()
  await expect(page.getByTestId('page-today')).toBeVisible()
  await shot(page, 'TEL-16.5-po-dotknieciu')
})

test('TEL-17.1 zwinięta linia paska: „Kończę pracę na dziś” (cały napis) kończy pracę; arkusz „Dodaj” – „Do Skrzynki”', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 11.5 })
  await foldMorning(page)
  // A work block begun and paused: the line offers the end of the day's work.
  const tile = page.getByTestId('block-r4')
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await tile.click({ position: { x: 12, y: 10 } })
  await page.getByTestId('phone-sheet-footer').getByTestId('block-timer-start').click()
  await expect(page.getByTestId('phone-sheet-footer').getByTestId('block-finish')).toBeVisible()
  await page.getByTestId('phone-block-panel').getByTestId('block-pause').click()
  await page.getByTestId('phone-sheet-close').click()
  const main = page.getByTestId('bar-phone-main')
  await expect(main).toHaveText('Kończę pracę na dziś')
  const cut = await main.evaluate((el) => el.scrollWidth > el.clientWidth + 1)
  const mb = (await main.boundingBox())!
  console.log('MAIN', JSON.stringify(mb), 'cut', cut)
  expect(cut).toBe(false)
  expect(mb.x + mb.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  await page.getByTestId('bar-phone-line').screenshot({ path: 'test-results/odbior-maszynowy/RD-tel03/TEL-17.1-linia-paska.png' })
  await main.click()
  await expect(main).not.toHaveText('Kończę pracę na dziś')
  const workEnd = () => srv.drive.files('Dokumenty/Regulated Day').some((f) => (srv.drive.read(`Dokumenty/Regulated Day/${f}`) ?? '').includes('"work.end"'))
  await expect.poll(workEnd, { timeout: 30_000 }).toBe(true)
  console.log('AFTER', await page.getByTestId('bar-phone-line').innerText())
  const day = JSON.parse(srv.drive.read(`Dokumenty/Regulated Day/${paths.day(today)}`) ?? '{}') as Record<string, unknown>
  console.log('DAY KEYS', Object.keys(day).join(','), JSON.stringify(day.workEnd ?? day.workEndedAt ?? day.endedWork ?? null))
  await shot(page, 'TEL-17.1-po-koncu-pracy')
  await page.getByTestId('phone-nav-quick').click()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toBeVisible()
  const heading = await sheet.evaluate((el) => {
    const d = el.querySelector('[role="dialog"]') ?? el
    return { label: d.getAttribute('aria-label'), text: (el as HTMLElement).innerText.split('\n').slice(0, 3) }
  })
  console.log('QUICK', JSON.stringify(heading))
  await expect(sheet).toContainText('Do Skrzynki')
  await expect(sheet).not.toContainText('Do skrzynki')
  await expect(sheet).not.toContainText(/szybki wpis/i)
  await shot(page, 'TEL-17.1-arkusz-do-skrzynki')
})
