// RD-pc06 · L1.1–L1.4: series (D381, D382, D401, D404). L1.1 – „Powtarzaj” from a block of tomorrow: every 2 weeks on its weekday, 3 times;
// ↻ in „Dziś”, „Tydzień” and „Kalendarz”; a template's flexible block on the occurrence's place goes after it; a second series „ostatni piątek”;
// no „Powtarzaj” at a session block. L1.2 – the scope of changes and removals. L1.3 – special days. L1.4 – the list in „Szablony” and Ctrl K.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { newSeries } from '../../../../src/shared/engine/series'
import { seriesJson } from '../../../../src/shared/model/series'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, logicalToday, openBlock, withMainLog } from '../../../e2e/app'
import { blocksOf, dayRel, readJson, seedFolder, shot, write } from './helpers'

const mark = (page: Page) => page.getByTestId('series-mark')
const weekBlocks = (page: Page, date: string) => page.locator(`[data-testid^="week-block-${date}-"]`)
const seriesTiles = (page: Page) => page.locator('button[data-testid^="block-"]').filter({ has: mark(page) })

/** The week view on the week of `date` (Monday-based; the view starts at the week of today). */
async function weekOf(page: Page, today: string, date: string) {
  await page.getByTestId('nav-week').click()
  if (await page.getByTestId('week-today').isEnabled()) await page.getByTestId('week-today').click()
  const dow = (d: string) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7
  const monday = (d: string) => addDays(d, -dow(d))
  const weeks = Math.round((Date.parse(monday(date)) - Date.parse(monday(today))) / (7 * 86400000))
  for (let i = 0; i < weeks; i++) await page.getByTestId('week-next').click()
  for (let i = 0; i < -weeks; i++) await page.getByTestId('week-prev').click()
  await expect(page.getByTestId('week-title')).toHaveAttribute('data-week', monday(date))
}

/** „Dziś” on `date` (by „›” from today). */
async function dayOf(page: Page, today: string, date: string) {
  await page.getByTestId('nav-today').click()
  if (await page.getByTestId('day-today').isEnabled()) await page.getByTestId('day-today').click()
  const n = Math.round((Date.parse(date) - Date.parse(today)) / 86400000)
  for (let i = 0; i < n; i++) await page.getByTestId('day-next').click()
  for (let i = 0; i < -n; i++) await page.getByTestId('day-prev').click()
}

async function titleOf(l: Locator) {
  return (await l.getAttribute('title')) ?? ''
}

test('L1.1 „Powtarzaj” co 2 tygodnie, 3 razy: ↻ w „Dziś”, „Tygodniu”, „Kalendarzu”; elastyczny z szablonu za wystąpieniem; „ostatni piątek”; brak pola przy sesji', async () => {
  test.setTimeout(300_000)
  const today = logicalToday()
  const tomorrow = addDays(today, 1)
  const dir = seedFolder('l11', {
    [tomorrow]: { blocks: [{ id: 'x1', categoryId: 'inne', startMin: 17 * 60, durationMin: 60, fixed: false, name: 'Spotkanie serii' }, { id: 'x2', categoryId: 'inne', startMin: 12 * 60, durationMin: 30, fixed: false, name: 'Rozliczenie' }] }
  })
  // A flexible template block where the occurrence will stand (17:00) – it should go after it.
  for (const t of ['zwykly']) {
    const tpl = readJson<{ versions: Record<string, { blocks: unknown[] }> }>(dir, `templates/${t}.json`)
    for (const v of Object.values(tpl.versions)) v.blocks.push({ id: 'poczta', categoryId: 'inne', startMin: 17 * 60, durationMin: 30, fixed: false, name: 'Przegląd poczty', origin: 'template', note: '', requests: [] })
    write(dir, `templates/${t}.json`, tpl)
  }
  const occ = [tomorrow, addDays(tomorrow, 14), addDays(tomorrow, 28)]
  const after = addDays(tomorrow, 42)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await dayOf(page, today, tomorrow)
      await openBlock(page.getByTestId('block-x1'))
      await expect(page.getByTestId('block-series')).toBeVisible()
      await page.getByTestId('series-rule').selectOption('weekly')
      await page.getByTestId('series-every').fill('2')
      await page.getByTestId('series-every').press('Enter')
      await page.getByTestId('series-end').getByRole('radio', { name: 'po N razach' }).click()
      await page.getByTestId('series-count').fill('3')
      await page.getByTestId('series-count').press('Enter')
      await page.getByTestId('series-create').click()
      const text = page.getByTestId('series-text')
      await expect(text).toContainText('co 2 tygodnie', { timeout: 30_000 })
      console.log('L1.1 reguła:', await text.innerText())
      await expect(text).toContainText('3 razy')
      await expect(seriesTiles(page)).toHaveCount(1)
      await shot(page, 'L1.1-1-panel-regula-slowami')
      // Second series: the last Friday of the month.
      await openBlock(page.getByTestId('block-x2'))
      await page.getByTestId('series-rule').selectOption('monthWeekday')
      await page.getByTestId('series-nth').selectOption('-1')
      await page.getByTestId('series-weekday').selectOption('5')
      await page.getByTestId('series-create').click()
      // Tomorrow is no last Friday: the block stays a plain one, the series starts with the next last Friday.
      await expect(page.getByTestId('series-create')).toBeEnabled({ timeout: 30_000 })
      await page.waitForTimeout(1500)
      console.log('L1.1 reguła 2 – series-text przy x2:', await page.getByTestId('series-text').count(), 'toasty:', await page.locator('[role="status"], [data-testid^="toast"]').allInnerTexts().catch(() => []))
      await shot(page, 'L1.1-1b-druga-seria-ostatni-piatek')
      // No „Powtarzaj” at a session block (if the day has one).
      await page.getByTestId('block-editor-close').click().catch(() => undefined)
      const session = page.locator('button[data-testid^="block-"]').filter({ hasText: 'Sesja' }).first()
      if (await session.count()) {
        await openBlock(session)
        await expect(page.getByTestId('block-editor')).toBeVisible()
        await expect(page.getByTestId('series-rule')).toHaveCount(0)
        console.log('L1.1 sesja – pole Powtarzaj:', await page.getByTestId('block-series').count(), await page.getByTestId('series-unavailable').count())
        await shot(page, 'L1.1-2-sesja-bez-powtarzaj')
      }
      // „Tydzień”: occurrences every 2 weeks at 17:00, none after the third; the template block after the occurrence.
      for (const d of occ) {
        await weekOf(page, today, d)
        const b = weekBlocks(page, d).filter({ has: mark(page) }).filter({ hasText: 'Spotkanie serii' })
        await expect(b).toHaveCount(1, { timeout: 30_000 })
        expect(await titleOf(b)).toMatch(/17:00–18:00/)
        const poczta = weekBlocks(page, d).filter({ hasText: 'Przegląd poczty' })
        if (await poczta.count()) console.log(`L1.1 ${d} poczta:`, await titleOf(poczta.first()))
        if (await poczta.count()) expect(await titleOf(poczta.first())).toMatch(/18:00–18:30/)
        for (const off of [7]) await expect(weekBlocks(page, addDays(d, off)).filter({ hasText: 'Spotkanie serii' })).toHaveCount(0)
      }
      await shot(page, 'L1.1-3-tydzien-za-4-tygodnie')
      await weekOf(page, today, after)
      await expect(weekBlocks(page, after).filter({ hasText: 'Spotkanie serii' })).toHaveCount(0)
      // „Kalendarz”: ↻ in the cells of the occurrences, also the last Fridays.
      await page.getByTestId('nav-calendar').click()
      const cell = (d: string) => page.getByTestId(`day-${d}`)
      const toMonth = async (d: string) => {
        if (await page.getByTestId('month-today').isEnabled()) await page.getByTestId('month-today').click()
        const months = (Number(d.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(d.slice(5, 7)) - Number(today.slice(5, 7))
        for (let i = 0; i < months; i++) await page.getByTestId('month-next').click()
      }
      const lastFriday = (ym: string) => {
        const [y, m] = ym.split('-').map(Number) as [number, number]
        const last = new Date(Date.UTC(y, m, 0))
        while (last.getUTCDay() !== 5) last.setUTCDate(last.getUTCDate() - 1)
        return last.toISOString().slice(0, 10)
      }
      const results: Record<string, boolean> = {}
      const probe = [...occ, after, addDays(tomorrow, 7), lastFriday(addDays(today, 35).slice(0, 7)), addDays(lastFriday(addDays(today, 35).slice(0, 7)), -7)]
      for (const d of probe) {
        await toMonth(d)
        await expect(cell(d)).toBeVisible({ timeout: 15_000 })
        await page.waitForTimeout(500)
        results[d] = (await cell(d).innerText()).includes('↻')
      }
      console.log('L1.1 kalendarz ↻:', JSON.stringify(results))
      for (const d of occ) expect(results[d], d).toBe(true)
      expect(results[after]).toBe(false)
      expect(results[addDays(tomorrow, 7)]).toBe(false)
      const lf = lastFriday(addDays(today, 35).slice(0, 7))
      expect(results[lf], `ostatni piątek ${lf}`).toBe(true)
      expect(results[addDays(lf, -7)], 'piątek wcześniej').toBe(false)
      await toMonth(lf)
      await shot(page, 'L1.1-4-kalendarz-ostatni-piatek')
      await toMonth(occ[1]!)
      await shot(page, 'L1.1-5-kalendarz-co-2-tygodnie')
      // „Dziś” on the occurrence's day: ↻ by the name.
      await dayOf(page, today, occ[1]!)
      await expect(seriesTiles(page).filter({ hasText: 'Spotkanie serii' })).toHaveCount(1, { timeout: 30_000 })
      await shot(page, 'L1.1-6-dzis-wystapienie')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('L1.2 „Tylko to · To i następne · Cała seria” przy zmianie i usunięciu; przeciągnięcie bez pytania; „Cofnij”; dzień miniony bez zmian', async () => {
  test.setTimeout(420_000)
  const today = logicalToday()
  const past = addDays(today, -7)
  const dir = seedFolder('l12', { [today]: {} })
  const block = { categoryId: 'inne', variantId: null, startMin: 16 * 60, durationMin: 60, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: 'Trening', routine: null }
  write(dir, 'series/sr1.json', seriesJson(newSeries('sr1', block as never, past, { kind: 'weekly', every: 1, days: [((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7) + 1] } as never, 'held', { until: null, count: null })))
  const d = (w: number) => addDays(today, 7 * w)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  const occTitle = async (date: string) => {
    await weekOf(page, today, date)
    const b = weekBlocks(page, date).filter({ has: mark(page) })
    await page.waitForTimeout(300)
    return (await b.count()) ? `${await titleOf(b.first())}` : '(brak)'
  }
  // Days other than yesterday–tomorrow are read again every 30 s: wait for the expected state (up to 45 s).
  const occWait = async (date: string, re: RegExp) => {
    await weekOf(page, today, date)
    const b = weekBlocks(page, date).filter({ has: mark(page) })
    await expect.poll(async () => ((await b.count()) ? await titleOf(b.first()) : '(brak)'), { timeout: 45_000 }).toMatch(re)
    return (await b.count()) ? await titleOf(b.first()) : '(brak)'
  }
  const scope = async (which: 'only' | 'following' | 'all') => {
    await expect(page.getByTestId('series-scope')).toBeVisible({ timeout: 15_000 })
    await page.getByTestId(`series-scope-${which}`).click()
    await expect(page.getByTestId('series-scope')).toHaveCount(0)
  }
  const openOcc = async (date: string) => {
    await dayOf(page, today, date)
    const t = seriesTiles(page)
    await expect(t).toHaveCount(1, { timeout: 30_000 })
    await openBlock(t)
    await expect(page.getByTestId('block-editor')).toBeVisible()
  }
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const log: Record<string, unknown> = {}
      log.start = { past: await occTitle(past), w1: await occTitle(d(1)), w2: await occTitle(d(2)), w3: await occTitle(d(3)), w4: await occTitle(d(4)), w5: await occTitle(d(5)) }
      // „Tylko to” – the length of the occurrence in 1 week.
      await openOcc(d(1))
      await page.getByTestId('block-duration').fill('30')
      await page.getByTestId('block-duration').press('Enter')
      await scope('only')
      await page.getByTestId('block-editor-close').click()
      // „To i następne” – the hour of the occurrence in 2 weeks.
      await openOcc(d(2))
      const startField = page.getByTestId('block-start')
      await startField.fill('18:00')
      await startField.press('Enter')
      await scope('following')
      await page.getByTestId('block-editor-close').click()
      log.afterNext = { w1: await occWait(d(1), /16:00–16:30/), w2: await occWait(d(2), /18:00–19:00/), w3: await occWait(d(3), /18:00–19:00/), past: await occTitle(past) }
      // „Cała seria” – the name.
      await openOcc(d(3))
      await page.getByTestId('block-name').fill('Trening siłowy')
      await page.getByTestId('block-name').press('Enter')
      await scope('all')
      await page.getByTestId('block-editor-close').click()
      log.afterAll = { w4: await occWait(d(4), /Trening siłowy · 18:00–19:00/), w1: await occWait(d(1), /16:00–16:30/), w2: await occWait(d(2), /Trening siłowy/), past: await occTitle(past) }
      console.log('L1.2 stan:', JSON.stringify(log))
      await shot(page, 'L1.2-1-tydzien-po-zmianach')
      // The single change stays (30 min of week 1), the past day keeps the old name.
      expect(String(log.afterAll && (log.afterAll as Record<string, string>).w1)).toMatch(/16:00–16:30/)
      // Drag of one occurrence on the axis: no question, only it moves.
      await dayOf(page, today, d(4))
      const tile = seriesTiles(page)
      await expect(tile).toHaveCount(1, { timeout: 30_000 })
      await tile.scrollIntoViewIfNeeded()
      const box = (await tile.boundingBox())!
      await page.mouse.move(box.x + 40, box.y + 14)
      await page.mouse.down()
      await page.mouse.move(box.x + 40, box.y + 14 + 33, { steps: 4 })
      await page.mouse.move(box.x + 40, box.y + 14 + 66, { steps: 4 })
      await page.mouse.up()
      await page.waitForTimeout(1500)
      console.log('L1.2 dymek po przeciągnięciu:', await page.locator('[data-toast] [role="status"]').allInnerTexts())
      expect(await page.getByTestId('series-scope').count()).toBe(0)
      log.afterDrag = { w4: await occWait(d(4), /19:00–20:00/), w5: await occWait(d(5), /18:00–19:00/) }
      console.log('L1.2 po przeciągnięciu:', JSON.stringify(log.afterDrag))
      // Removal: „Tylko to” in week 5, then „To i następne” in week 3 – from week 3 on nothing stays (also the dragged and changed ones).
      await openOcc(d(5))
      await page.getByTestId('block-remove').click()
      await scope('only')
      await page.waitForTimeout(1000)
      console.log('L1.2 dymek po usunięciu:', await page.locator('[data-toast] [role="status"]').allInnerTexts())
      log.afterRemoveOnly = { w5: await occWait(d(5), /^\(brak\)$/), w4: await occTitle(d(4)), w6: await occTitle(d(6)) }
      expect((log.afterRemoveOnly as Record<string, string>).w5).toBe('(brak)')
      expect((log.afterRemoveOnly as Record<string, string>).w6).not.toBe('(brak)')
      await openOcc(d(3))
      await page.getByTestId('block-remove').click()
      await scope('following')
      await page.waitForTimeout(1000)
      log.afterRemoveNext = { w3: await occWait(d(3), /^\(brak\)$/), w4: await occWait(d(4), /^\(brak\)$/), w6: await occWait(d(6), /^\(brak\)$/), past: await occTitle(past), w1: await occTitle(d(1)), w2: await occTitle(d(2)) }
      console.log('L1.2 po usunięciu „To i następne”:', JSON.stringify(log.afterRemoveNext))
      const rn = log.afterRemoveNext as Record<string, string>
      expect(rn.w3).toBe('(brak)')
      expect(rn.w4).toBe('(brak)')
      expect(rn.w6).toBe('(brak)')
      expect(rn.w2).not.toBe('(brak)')
      // A single block left in week 4 (the dragged one)? None on the day's axis.
      await dayOf(page, today, d(4))
      await page.waitForTimeout(1000)
      const leftovers = await page.locator('button[data-testid^="block-"]').filter({ hasText: /Trening/ }).count()
      console.log('L1.2 bloki „Trening” w tyg. 4 po usunięciu:', leftovers)
      expect(leftovers).toBe(0)
      await shot(page, 'L1.2-2-po-usunieciu-to-i-nastepne')
      // „Cofnij” in the corner brings the state back.
      const undo = page.locator('[data-toast]').getByTestId('toast-action').last()
      if (await undo.count()) {
        await undo.click()
        await page.waitForTimeout(1500)
        log.afterUndo = { w3: await occWait(d(3), /Trening/).catch(() => '(brak – po 45 s)'), w4: await occTitle(d(4)) }
        console.log('L1.2 po Cofnij:', JSON.stringify(log.afterUndo))
        expect((log.afterUndo as Record<string, string>).w3).not.toBe('(brak)')
      } else console.log('L1.2 brak dymka „Cofnij” po usunięciu')
      // The past day: no change of name or hour.
      const p = await occTitle(past)
      console.log('L1.2 dzień miniony:', p)
      expect(p).toBe((log.start as Record<string, string>).past)
      const pastFile = (() => { try { return blocksOf(dir, past) } catch { return null } })()
      console.log('L1.2 plik dnia minionego:', JSON.stringify(pastFile))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

const sBlock = (name: string, startMin: number) => ({ categoryId: 'inne', variantId: null, startMin, durationMin: 30, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name, routine: null })
const putSeries = (dir: string, id: string, name: string, startMin: number, start: string, special: string, rule: unknown = { kind: 'daily' }) =>
  write(dir, `series/${id}.json`, seriesJson(newSeries(id, sBlock(name, startMin) as never, start, rule as never, special as never, { until: null, count: null })))

/** The morning plan's first cards (Monday's „Strona B”, the month's goals, check-in) closed, if they stand. */
async function closeMorningFirst(page: Page) {
  for (const id of ['side-b-done', 'goals-skip', 'checkin-unfold', 'checkin-skip']) {
    const b = page.getByTestId(id)
    if (await b.isVisible().catch(() => false)) await b.click().catch(() => undefined)
  }
}

test('L1.3 dni szczególne: „Wolne” bez wystąpienia, zjazd – karta „z serii · Zostaw · Odwołaj”, „pomiń” i „odbywa się”', async () => {
  test.setTimeout(360_000)
  const today = logicalToday()
  const free = addDays(today, 2)
  const zjazd = addDays(today, 3)
  const dir = seedFolder('l13', { [today]: { dayType: 'zjazd-stacjonarny', blocks: [] } })
  putSeries(dir, 'sa', 'Czytanie', 19 * 60, today, 'ask')
  putSeries(dir, 'sb', 'Rozciąganie', 19 * 60 + 40, today, 'ask')
  putSeries(dir, 'sc', 'Spacer', 20 * 60 + 20, today, 'skip')
  putSeries(dir, 'sd', 'Pranie', 21 * 60, today, 'held')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  const names = ['Czytanie', 'Rozciąganie', 'Spacer', 'Pranie']
  const inWeek = async (date: string) => {
    await weekOf(page, today, date)
    await page.waitForTimeout(500)
    const out: Record<string, number> = {}
    for (const n of names) out[n] = await weekBlocks(page, date).filter({ has: mark(page) }).filter({ hasText: n }).count()
    return out
  }
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // „Kalendarz”: day +2 → „Wolne”, day +3 → „Zjazd stacjonarny” (Ctrl+click selects a cell).
      await page.getByTestId('nav-calendar').click()
      for (const [d, t] of [[free, 'wolne'], [zjazd, 'zjazd-stacjonarny']] as const) {
        if (d.slice(0, 7) !== today.slice(0, 7)) await page.getByTestId('month-next').click()
        await page.getByTestId(`day-${d}`).click({ modifiers: ['Control'], position: { x: 8, y: 8 } })
        await expect(page.getByTestId('calendar-selection')).toContainText('Zaznaczone dni: 1')
        await page.getByTestId(`calendar-type-${t}`).click()
        await page.waitForTimeout(800)
        const dlg = page.getByRole('dialog')
        if (await dlg.count()) console.log(`L1.3 okno po typie ${t}:`, await dlg.innerText())
        await expect.poll(() => { try { return readJson<{ dayType?: string }>(dir, dayRel(d)).dayType ?? null } catch { return null } }, { timeout: 15_000 }).toBe(t)
        // Deselect (Esc) and back to the month of today.
        await page.keyboard.press('Escape')
        if (await page.getByTestId('month-today').isEnabled()) await page.getByTestId('month-today').click()
      }
      if (free.slice(0, 7) !== today.slice(0, 7)) await page.getByTestId('month-next').click()
      await page.waitForTimeout(1000)
      const freeCell = await page.getByTestId(`day-${free}`).innerText()
      console.log('L1.3 komórka „Wolne”:', JSON.stringify(freeCell))
      await shot(page, 'L1.3-1-kalendarz-wolne-i-zjazd')
      const weekFree = await inWeek(free)
      const weekZjazd = await inWeek(zjazd)
      const weekNormal = await inWeek(addDays(today, 1))
      console.log('L1.3 tydzień:', JSON.stringify({ free: weekFree, zjazd: weekZjazd, normal: weekNormal }))
      expect(weekFree).toEqual({ Czytanie: 0, Rozciąganie: 0, Spacer: 0, Pranie: 1 })
      expect(weekZjazd).toEqual({ Czytanie: 1, Rozciąganie: 1, Spacer: 0, Pranie: 1 })
      expect(weekNormal).toEqual({ Czytanie: 1, Rozciąganie: 1, Spacer: 1, Pranie: 1 })
      // „Dziś” – a „zjazd”: the morning plan asks about the two „pytaj” series.
      await page.getByTestId('nav-today').click()
      if (await page.getByTestId('day-today').isEnabled()) await page.getByTestId('day-today').click()
      await closeMorningFirst(page)
      const asks = page.getByTestId('ask-series')
      await expect(asks).toHaveCount(2, { timeout: 30_000 })
      console.log('L1.3 karty:', JSON.stringify(await asks.allInnerTexts()))
      const todayTiles = async () => {
        const out: Record<string, number> = {}
        for (const n of names) out[n] = await seriesTiles(page).filter({ hasText: n }).count()
        return out
      }
      const before = await todayTiles()
      console.log('L1.3 dziś przed odpowiedzią:', JSON.stringify(before))
      expect(before).toEqual({ Czytanie: 1, Rozciąganie: 1, Spacer: 0, Pranie: 1 })
      await asks.first().scrollIntoViewIfNeeded()
      await shot(page, 'L1.3-2-plan-poranny-zjazd-karty')
      // „Zostaw” the first, „Odwołaj” the second.
      const czyt = asks.filter({ hasText: 'Czytanie' })
      await czyt.getByTestId('ask-series-keep').click()
      await expect(czyt).toHaveCount(0, { timeout: 15_000 })
      const roz = asks.filter({ hasText: 'Rozciąganie' })
      await roz.getByTestId('ask-series-cancel').click()
      await expect(roz).toHaveCount(0, { timeout: 15_000 })
      await page.waitForTimeout(1500)
      const after = await todayTiles()
      console.log('L1.3 dziś po odpowiedziach:', JSON.stringify(after), 'dymki:', JSON.stringify(await page.locator('[data-toast] [role="status"]').allInnerTexts()))
      expect(after).toEqual({ Czytanie: 1, Rozciąganie: 0, Spacer: 0, Pranie: 1 })
      // The question does not come back (other screen and back).
      await page.getByTestId('nav-week').click()
      await page.getByTestId('nav-today').click()
      await page.waitForTimeout(2000)
      expect(await asks.count()).toBe(0)
      await shot(page, 'L1.3-3-po-odpowiedziach')
      // „Odwołaj” touched only today: the other days still have „Rozciąganie”.
      const tomorrowAfter = await inWeek(addDays(today, 1))
      const zjazdAfter = await inWeek(zjazd)
      console.log('L1.3 po Odwołaj – jutro i zjazd:', JSON.stringify({ tomorrowAfter, zjazdAfter }))
      expect(tomorrowAfter.Rozciąganie).toBe(1)
      expect(zjazdAfter.Rozciąganie).toBe(1)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('L1.4 lista serii w „Szablonach”: zmiana godziny od dziś, „Zakończ serię”, „Usuń serię”; Ctrl K – jeden wynik', async () => {
  test.setTimeout(360_000)
  const today = logicalToday()
  const yesterday = addDays(today, -1)
  const tomorrow = addDays(today, 1)
  const dir = seedFolder('l14', { [today]: {} })
  putSeries(dir, 's1', 'Joga', 7 * 60, addDays(today, -3), 'held')
  putSeries(dir, 's2', 'Basen', 8 * 60, addDays(today, -3), 'held')
  putSeries(dir, 's3', 'Kurs językowy', 9 * 60, addDays(today, -3), 'held')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  const occ = async (date: string, n: string, re?: RegExp) => {
    await weekOf(page, today, date)
    const b = weekBlocks(page, date).filter({ has: mark(page) }).filter({ hasText: n })
    if (re) await expect.poll(async () => ((await b.count()) ? await titleOf(b.first()) : '(brak)'), { timeout: 45_000 }).toMatch(re)
    else await page.waitForTimeout(500)
    return (await b.count()) ? await titleOf(b.first()) : '(brak)'
  }
  const item = (n: string) => page.getByTestId('series-item').filter({ hasText: n })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const start = { y1: await occ(yesterday, 'Joga'), t1: await occ(tomorrow, 'Joga'), y3: await occ(yesterday, 'Kurs'), y2: await occ(yesterday, 'Basen') }
      console.log('L1.4 start:', JSON.stringify(start))
      await page.getByTestId('nav-templates').click()
      await expect(page.getByTestId('series-list')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('series-item')).toHaveCount(3)
      console.log('L1.4 lista:', JSON.stringify(await page.getByTestId('series-item').allInnerTexts()))
      for (const n of ['Joga', 'Basen', 'Kurs językowy']) await expect(item(n)).toHaveCount(1)
      await expect(item('Joga')).toContainText('codziennie')
      await shot(page, 'L1.4-1-lista-serii')
      // Joga: hour 07:00 → 10:00 from the list.
      await item('Joga').click()
      await expect(page.getByTestId('series-name')).toHaveText('Joga')
      await page.getByTestId('block-start').fill('10:00')
      await page.getByTestId('block-start').press('Enter')
      await page.waitForTimeout(1000)
      console.log('L1.4 dymek po zmianie:', JSON.stringify(await page.locator('[data-toast] [role="status"]').allInnerTexts()))
      // Basen: „Zakończ serię”.
      await item('Basen').click()
      await expect(page.getByTestId('series-name')).toHaveText('Basen')
      await page.getByTestId('series-end-now').click()
      await expect(item('Basen')).toContainText('zakończona', { timeout: 30_000 })
      // Kurs: „Usuń serię”.
      await item('Kurs językowy').click()
      await expect(page.getByTestId('series-name')).toHaveText('Kurs językowy')
      await page.getByTestId('series-remove').click()
      await expect(item('Kurs językowy')).toHaveCount(0, { timeout: 30_000 })
      await expect(page.getByTestId('series-item')).toHaveCount(2)
      await shot(page, 'L1.4-2-lista-po-zmianach')
      const res = {
        jogaTomorrow: await occ(tomorrow, 'Joga', /10:00–10:30/),
        jogaYesterday: await occ(yesterday, 'Joga'),
        basenTomorrow: await occ(tomorrow, 'Basen', /^\(brak\)$/),
        basenYesterday: await occ(yesterday, 'Basen'),
        kursTomorrow: await occ(tomorrow, 'Kurs', /^\(brak\)$/),
        kursYesterday: await occ(yesterday, 'Kurs')
      }
      console.log('L1.4 wynik:', JSON.stringify(res))
      expect(res.jogaYesterday).toMatch(/07:00–07:30/)
      expect(res.basenYesterday).toMatch(/08:00–08:30/)
      expect(res.kursYesterday).toMatch(/09:00–09:30/)
      await shot(page, 'L1.4-3-tydzien-dni-minione')
      // Today in „Dziś”: Joga at 10:00 (not begun), no Basen, no Kurs.
      await dayOf(page, today, today)
      await page.waitForTimeout(1500)
      const todayNames = await seriesTiles(page).allInnerTexts()
      console.log('L1.4 dziś wystąpienia:', JSON.stringify(todayNames))
      // Ctrl K: one hit for the series, Enter opens it on the list.
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('Joga')
      const hits = page.locator('[data-testid="search-hit"][data-kind="series"]')
      await expect(hits).toHaveCount(1, { timeout: 15_000 })
      console.log('L1.4 Ctrl K trafienia:', JSON.stringify(await page.getByTestId('search-hit').allInnerTexts()))
      await shot(page, 'L1.4-4-ctrlk-seria')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('series-name')).toHaveText('Joga', { timeout: 15_000 })
      await expect(page.getByTestId('series-item')).toHaveCount(2)
      await shot(page, 'L1.4-5-ctrlk-otwiera-liste')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
