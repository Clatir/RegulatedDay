// Paczka E (D957, D958, D973, D977, D978): „Dziś” na telefonie – miejsce nad osią i kafelki osi. iPhone 13 (390×844, bezpieczne obszary 47/34, „Gęsta”),
// dane „rich” z `przegladPhone.ts` o 9:30, plan poranny zwinięty. Pomiar jak M4 w `przeglad-tel-makiety.spec.ts`.
// Grupy bloków równoległych (D1020, zastępują paski D977): kafelek `group-<z przodu>` z wierszami `block-<id>` (`data-group-row`), albo kafelek z przodu i pasek `group-strip-<z przodu>` → arkusz `parallel-sheet`.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { PRZEGLAD, shot } from '../e2e/przegladShot'
import { backgroundBlock, closePhones, foldMorning, openPhone, type OpenOpts } from './przegladPhone'

test.afterEach(closePhones)

const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

async function dzis(page: Page, opts: OpenOpts = {}): Promise<void> {
  await openPhone(page, { hour: 9.5, ...opts })
  await foldMorning(page)
  await page.evaluate(() => ((document.querySelector('[data-testid="day-scroll"]') as HTMLElement).scrollTop = 0))
  await settle(page)
}

type Box = { x: number; y: number; w: number; h: number }
const box = (page: Page, id: string): Promise<Box> =>
  page.evaluate((testId) => {
    const r = document.querySelector(`[data-testid="${testId}"]`)!.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  }, id)

/** Ile godzin osi widać nad dolnym menu, gdy „Dziś” jest przewinięte na początek (jak M4), i co stoi nad osią. */
const axisHours = (page: Page) =>
  page.evaluate(() => {
    const r = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect() ?? null
    const axis = r('timeline-axis')!
    const nav = r('phone-nav-panel')!
    const ppm = Number((document.querySelector('[data-testid="timeline-axis"]') as HTMLElement).dataset.ppm)
    const row = (id: string) => {
      const b = r(id)
      return b ? Math.round(b.height) : null
    }
    return { axisTop: Math.round(axis.top), hours: Math.round(((Math.min(axis.bottom, nav.top) - axis.top) / (ppm * 60)) * 100) / 100, summary: row('day-summary-row'), morning: row('morning-plan'), allday: row('allday-today') }
  })

/** Z widoczną górą (pasek „Teraz” i pasy B+ nad osią, D1031) – zmierzone przy D1036: 7,79 h (oś od 411 px; schowana – 11,98 h od 227 px); strażnik regresji: pomiar − 0,3 h. */
const HOURS_TOP_SHOWN = 7.79

test('„Dziś” ze schowaną górą pokazuje co najmniej 11 h osi (D958, D978, D1036; było 9,6 h: nad osią 332 px)', async ({ page }) => {
  await dzis(page)
  // D1036: the bands B+ stand in the top of the day – with it shown they take the axis' room (an information and a guard, not the 11 h).
  await expect(page.getByTestId('energy-bands')).toBeVisible()
  const shown = await axisHours(page)
  console.log('POMIAR dzis – góra widoczna', JSON.stringify(shown))
  expect(shown.hours).toBeGreaterThanOrEqual(HOURS_TOP_SHOWN - 0.3)
  await page.getByTestId('phone-top-hide').click()
  await expect(page.getByTestId('phone-top-show')).toBeVisible()
  await expect(page.getByTestId('energy-bands')).toHaveCount(0)
  await settle(page)
  const m = await axisHours(page)
  console.log('POMIAR dzis – góra schowana', JSON.stringify(m))
  expect(m.hours).toBeGreaterThanOrEqual(11)
  // Wiersz budżetu 30 px (dwie linie przy „Potwierdź (N)” – najwyżej 36), karta planu 36 px, bez pustego „całodn.”.
  expect(m.summary!).toBeLessThanOrEqual(36)
  expect(Math.abs(m.morning! - 36)).toBeLessThanOrEqual(2)
  expect(m.allday).toBeNull()
})

test('nazwa 30-minutowego bloku („Śniadanie”, „Spacer”) bez wielokropka, bez godziny i bez liczb kosztu na kafelku (D973, D957)', async ({ page }) => {
  await dzis(page)
  for (const id of ['r2', 'r8']) {
    const m = await page.evaluate((b) => {
      const tile = document.querySelector(`[data-testid="block-${b}"]`) as HTMLElement
      const name = tile.querySelector('[data-tile-name]') as HTMLElement
      return { fits: name.scrollWidth <= name.clientWidth, row: (tile.querySelector(`[data-testid="block-${b}-row"]`) as HTMLElement).innerText, cost: tile.querySelector(`[data-testid="block-${b}-cost"]`) != null, text: tile.innerText }
    }, id)
    expect(m.fits, `nazwa ${id} nie mieści się`).toBe(true)
    expect(m.row).not.toMatch(/\d\d:\d\d/)
    expect(m.cost, 'niski kafelek bez kosztu').toBe(false)
    expect(m.text).not.toMatch(/\d\d:\d\d/)
  }
})

test('kafelek 15 min ma najmniej 16 px; od 45 min nazwa w dwóch liniach i słupki kosztu; godziny dopiero od ok. 80 min (D973)', async ({ page }) => {
  await dzis(page)
  const r1 = await box(page, 'block-r1')
  expect(r1.h).toBeGreaterThanOrEqual(15.5)
  expect(r1.h).toBeLessThanOrEqual(17)
  // 45 min (Obiad): dwie linie nazwy mieszczą się, są słupki kosztu (cztery), nie ma godzin.
  const obiad = await page.evaluate(() => {
    const t = document.querySelector('[data-testid="block-r5"]') as HTMLElement
    return { h: t.getBoundingClientRect().height, bars: t.querySelectorAll('[data-testid="block-r5-cost"] [data-pool]').length, text: t.innerText }
  })
  expect(obiad.h).toBeGreaterThanOrEqual(31)
  expect(obiad.bars).toBe(4)
  expect(obiad.text).not.toMatch(/\d\d:\d\d/)
  // 120 min (Analiza): godziny w trzeciej linii, słupki zamiast liczb „9 · 3 · 3 · 0”.
  const analiza = await page.evaluate(() => {
    const t = document.querySelector('[data-testid="block-r3"]') as HTMLElement
    return { text: t.innerText, bars: [...t.querySelectorAll('[data-testid="block-r3-cost"] [data-pool]')].map((b) => ({ pool: b.getAttribute('data-pool'), h: b.getBoundingClientRect().height })) }
  })
  expect(analiza.text).toMatch(/09:15–11:15/)
  expect(analiza.text).not.toMatch(/9 · 3/)
  expect(analiza.bars.map((b) => b.pool)).toEqual(['head', 'emotions', 'senses', 'body'])
  expect(analiza.bars[0]!.h).toBeGreaterThan(analiza.bars[1]!.h)
  // Długa nazwa 60-minutowego bloku zawija się do dwóch linii (nie jednej z wielokropkiem).
  const dluga = await page.evaluate(() => {
    const n = document.querySelector('[data-testid="block-r4"] [data-tile-name]') as HTMLElement
    return n.getBoundingClientRect().height
  })
  expect(dluga).toBeGreaterThanOrEqual(26)
})

test('grupa, która się nie mieści („Gęsta”): kafelek bloku z przodu węższy o pasek 36 px z liczbą; pasek otwiera arkusz, jego wiersz – blok w tle (D1020, T5607)', async ({ page }) => {
  await dzis(page)
  const front = await box(page, 'block-r3')
  const alone = await box(page, 'block-r5')
  const strip = await box(page, 'group-strip-r3')
  expect(Math.abs(strip.w - 36), 'pasek 36 px').toBeLessThanOrEqual(1)
  expect(Math.abs(front.w + strip.w + 2 - alone.w), 'kafelek z przodu i pasek – cała szerokość osi').toBeLessThanOrEqual(2)
  expect(strip.x).toBeGreaterThanOrEqual(front.x + front.w)
  expect(Math.abs(strip.y - front.y)).toBeLessThanOrEqual(1)
  expect(strip.h).toBeGreaterThanOrEqual(front.h - 1)
  await expect(page.getByTestId('block-r11')).toHaveCount(0)
  await expect(page.getByTestId('group-strip-r3')).toHaveAttribute('aria-label', '1 blok w tle – pokaż')
  await page.getByTestId('group-strip-r3').tap()
  await expect(page.getByTestId('parallel-sheet').getByRole('dialog')).toHaveAttribute('aria-label', 'Równolegle z „Analiza raportu kwartalnego”')
  await expect(page.getByTestId('parallel-row-r3')).toContainText('z przodu')
  await expect(page.getByTestId('parallel-row-r11')).toContainText('09:15–09:45 · w tle')
  await page.getByTestId('parallel-row-r11').tap()
  await expect(page.getByTestId('parallel-sheet')).toHaveCount(0)
  await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
  await expect(page.getByTestId('phone-block-panel').getByTestId('block-name')).toHaveValue('Pranie w tle')
})

test('grupa, której wiersze się mieszczą („Zwykła”): kafelek „2 naraz · od–do” z wierszem na każdy blok (≥ 44 px), z przodu pierwszy; dotknięcie wiersza otwiera blok (D1020, D1022, D1023)', async ({ page }) => {
  await dzis(page, { density: 'normal' })
  await expect(page.getByTestId('group-r3-head')).toHaveText('2 naraz · 09:15–11:15')
  const group = await box(page, 'group-r3')
  const r3 = await box(page, 'block-r3')
  const r11 = await box(page, 'block-r11')
  expect(r3.h).toBeGreaterThanOrEqual(43.5)
  expect(r11.y, 'blok w tle pod blokiem z przodu').toBeGreaterThan(r3.y + r3.h - 1)
  expect(r11.y + r11.h).toBeLessThanOrEqual(group.y + group.h + 1)
  await expect(page.getByTestId('block-r3-state')).toHaveText('z przodu')
  await expect(page.getByTestId('block-r11-state')).toHaveText('w tle')
  // T5643: the whole name – wrapped, never cut.
  for (const id of ['block-r3-row', 'block-r11-row']) {
    const cut = await page.getByTestId(id).evaluate((el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)
    expect(cut, `${id}: nazwa bez ucięcia`).toBe(false)
  }
  await page.getByTestId('block-r11').tap()
  await expect(page.getByTestId('phone-block-panel').getByTestId('block-name')).toHaveValue('Pranie w tle')
})

test('dwa bloki w tle: pasek mówi „2 bloki w tle”, odcinki obu; arkusz – z przodu, potem po starcie (D1020, D1023)', async ({ page }) => {
  await dzis(page, { extraToday: [backgroundBlock('r12', 'Zmywarka', 9, 30, 30)] })
  await expect(page.getByTestId('group-strip-r3')).toHaveAttribute('aria-label', '2 bloki w tle – pokaż')
  await expect(page.getByTestId('group-strip-r3').locator('[data-segment-of]')).toHaveCount(2)
  await page.getByTestId('group-strip-r3').tap()
  const rows = page.getByTestId('parallel-sheet').locator('[data-parallel-row]')
  await expect(rows).toHaveCount(3)
  expect(await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-parallel-row')))).toEqual(['r3', 'r11', 'r12'])
  await page.getByTestId('parallel-row-r12').tap()
  await expect(page.getByTestId('phone-block-panel').getByTestId('block-name')).toHaveValue('Zmywarka')
})

test('bez pustego „całodn.”; „+ Wydarzenie całodniowe” z „⋯” dnia otwiera kartę, a po zamknięciu bez zapisu wiersz znika (D958)', async ({ page }) => {
  await dzis(page)
  await expect(page.getByTestId('allday-today')).toHaveCount(0)
  await page.getByTestId('day-menu').tap()
  await page.getByTestId('day-allday-add').tap()
  await expect(page.getByTestId('allday-card')).toBeVisible()
  await expect(page.getByTestId('allday-today')).toBeVisible()
  await page.getByTestId('allday-title').fill('Urlop')
  await page.getByRole('button', { name: 'Zapisz' }).tap()
  await expect(page.getByTestId('allday-card')).toHaveCount(0)
  // Dzień ma wydarzenie – wiersz wraca (z belką).
  await expect(page.getByTestId('allday-today')).toBeVisible()
  await expect(page.locator('[data-testid^="allday-bar-"]')).toHaveCount(1)
})

test('karta wydarzenia całodniowego zamknięta bez zapisu: wiersz znowu schowany (D958)', async ({ page }) => {
  await dzis(page)
  await page.getByTestId('day-menu').tap()
  await page.getByTestId('day-allday-add').tap()
  await expect(page.getByTestId('allday-card')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('allday-card')).toHaveCount(0)
  await expect(page.getByTestId('allday-today')).toHaveCount(0)
})

test('wiersz budżetu: krótkie słowa, pełne zdania po dotknięciu; „?” zastąpione literami G E B C, które otwierają legendę (D978)', async ({ page }) => {
  // D1032: the letters stand over the lanes beside the axis – on in the settings.
  await dzis(page, { lanes: true })
  const text = await page.getByTestId('day-summary').innerText()
  expect(text).toMatch(/^\d+(?: h(?: \d+)?)? z \d+ h(?: \d+)? · regen\. [\d h min]+ · proj\. [\d h min]+$/)
  expect((await box(page, 'day-summary')).h).toBeLessThanOrEqual(34)
  await expect(page.getByTestId('day-summary-full')).toHaveCount(0)
  await page.getByTestId('day-summary').tap()
  await expect(page.getByTestId('day-summary-full')).toContainText('Budżet pracy')
  await expect(page.getByTestId('day-summary-full')).toContainText('Minimum regeneracji')
  await page.getByTestId('day-summary').tap()
  await expect(page.getByTestId('day-summary-full')).toHaveCount(0)
  // Litery pasów pul są przyciskiem legendy; „?” nie ma.
  await expect(page.getByTestId('energy-legend-help')).toHaveCount(0)
  const letters = page.getByTestId('energy-legend-toggle')
  await expect(letters).toContainText('G')
  await expect(letters).toContainText('C')
  await expect(page.getByTestId('energy-legend')).toHaveCount(0)
  await letters.tap()
  await expect(page.getByTestId('energy-legend')).toBeVisible()
  await expect(letters).toHaveAttribute('aria-expanded', 'true')
  await letters.tap()
  await expect(page.getByTestId('energy-legend')).toHaveCount(0)
})

test('otwarta legenda znika razem z literami, gdy panel pul schowany (D978)', async ({ page }) => {
  await dzis(page, { lanes: true })
  await page.getByTestId('energy-legend-toggle').tap()
  await expect(page.getByTestId('energy-legend')).toBeVisible()
  await page.getByTestId('pools-hide').tap()
  await expect(page.getByTestId('pools-show')).toBeVisible()
  await expect(page.getByTestId('energy-legend-toggle')).toHaveCount(0)
  await expect(page.getByTestId('energy-legend')).toHaveCount(0)
  // Closed, not only unseen: with the lanes back the legend stays closed.
  await page.getByTestId('pools-show').tap()
  await expect(page.getByTestId('energy-legend-toggle')).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('energy-legend')).toHaveCount(0)
})

test('linia budżetu na 320 px: najwyżej dwie linie, nic nie ucięte, „Potwierdź (N)” schodzi niżej zamiast ją ściskać (D978)', async ({ page }) => {
  await dzis(page, { viewport: { width: 320, height: 640 } })
  const m = await page.evaluate(() => {
    const btn = document.querySelector('[data-testid="day-summary"]') as HTMLElement
    const text = btn.querySelector('span') as HTMLElement
    const row = document.querySelector('[data-testid="day-summary-row"]') as HTMLElement
    // The whole group of the button (it and its „▸”), the way it is placed.
    const confirm = document.querySelector('[data-testid="confirm-past-box"]')?.getBoundingClientRect() ?? null
    const b = btn.getBoundingClientRect()
    const line = parseFloat(getComputedStyle(text).lineHeight) || 16
    return { clipped: text.scrollHeight > text.clientHeight + 1, lines: Math.round(text.clientHeight / line), btnRight: b.right, rowRight: row.getBoundingClientRect().right, confirm: confirm && { y: confirm.y, x: confirm.x, right: confirm.right }, btnBottom: b.bottom, btnTop: b.top, btnW: b.width }
  })
  expect(m.clipped, 'tekst linii budżetu ucięty').toBe(false)
  expect(m.lines).toBeLessThanOrEqual(2)
  expect(m.btnRight).toBeLessThanOrEqual(m.rowRight + 1)
  // The data have blocks gone by to confirm, so the button is there: beside the line (the line keeps at least 12 rem – 192 px) or under it, at the right.
  expect(m.confirm, 'the button „Potwierdź (N)” is shown').not.toBeNull()
  const under = m.confirm!.y >= m.btnBottom - 1
  expect(under ? true : m.btnW >= 192).toBe(true)
  if (under) expect(m.confirm!.right, 'under the line the button stands at the right').toBeGreaterThanOrEqual(m.rowRight - 1)
  expect(m.confirm!.right).toBeLessThanOrEqual(m.rowRight + 1)
})

test('etykieta „teraz 09:30” stoi w kolumnie godzin, nie na kafelku (D978)', async ({ page }) => {
  await dzis(page)
  const label = await box(page, 'marker-now-label')
  const axis = await box(page, 'timeline-axis')
  expect(label.x + label.w, 'etykieta kończy się przy lewej krawędzi osi').toBeLessThanOrEqual(axis.x + 1)
  expect(label.x).toBeGreaterThanOrEqual(0)
  expect(await page.getByTestId('marker-now-label').innerText()).toBe('teraz\n09:30')
})

// Zrzuty do raportu (tylko z RD_PRZEGLAD): kafelek grupy z wierszami („Zwykła”) i kafelek z przodu z paskiem („Gęsta”) – D1020.
test('zrzut D1020: kafelek grupy z wierszami („Zwykła”)', async ({ page }) => {
  test.skip(!PRZEGLAD, 'zrzuty przeglądu – tylko z RD_PRZEGLAD')
  await dzis(page, { density: 'normal' })
  await shot(page, 'makiety', 'd1020-wiersze', '„Zwykła”: kafelek „2 naraz · 09:15–11:15” – wiersz „Analiza raportu kwartalnego” (z przodu) i „Pranie w tle” (w tle), każdy z paskiem mini-osi.', { front: await box(page, 'group-r3') })
})

test('zrzut D1020: kafelek z przodu i pasek z liczbą („Gęsta”)', async ({ page }) => {
  test.skip(!PRZEGLAD, 'zrzuty przeglądu – tylko z RD_PRZEGLAD')
  await dzis(page, { extraToday: [backgroundBlock('r12', 'Zmywarka', 9, 30, 30)] })
  await shot(page, 'makiety', 'd1020-pasek', '„Gęsta”: kafelek „Analiza raportu kwartalnego” i obok pasek 36 px „+2” z odcinkami „Pranie w tle” i „Zmywarka”.', { front: await box(page, 'block-r3') })
})
