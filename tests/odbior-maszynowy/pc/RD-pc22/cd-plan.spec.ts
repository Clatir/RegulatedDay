// Machine acceptance RD-pc22 – 1.38.2-C.1 … C.4, D.1 … D.5 (D658, D659, D694): the places of „Zaplanuj…” (up to three buttons), the group's „Od której?”,
// the places while the window stays open, a week with no place; the mini-axis under the fields (gaps from now, the shadow, a click in a gap, a block pushed,
// a fixed block overlapped, a button of a place moves the axis).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { logicalClock, plDate } from '../../../../src/shared/format'
import { paths } from '../../../../src/shared/data/paths'
import { newTask } from '../../../../src/shared/model/requests'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'
import { logicalMinuteOf } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, settle, shot, tmp, write } from './helpers'

type Json = Record<string, unknown>
const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
const putRecord = (dir: string, raw: Json): void => {
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', `${raw.id as string}.json`), JSON.stringify(raw))
}
const records = (dir: string): Json[] => {
  try {
    return readdirSync(join(dir, 'requests'))
      .filter((n) => n.endsWith('.json'))
      .map((n) => JSON.parse(readFileSync(join(dir, 'requests', n), 'utf8')) as Json)
  } catch {
    return []
  }
}
const own = (id: string, startMin: number, durationMin: number, name: string, fixed = false) => ({ id, categoryId: 'inne', startMin, durationMin, fixed, origin: 'user', name })
const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h! * 60 + m!
}
const SLOT_LABEL = /^(dziś|jutro|pn|wt|śr|cz|pt|sb|nd) \d\d:\d\d$/
const SLOT_TITLE = /^\d\d\.\d\d\.\d{4} · [a-ząćęłńóśźż]+, \d\d:\d\d–\d\d:\d\d( · najniższa energia \d+ → \d+)?/

async function openRowPlan(page: Page): Promise<Locator> {
  await page.getByTestId('nav-requests').click()
  const row = page.getByTestId('cases-today-list').getByTestId('case-row')
  await expect(row).toHaveCount(1, { timeout: 15_000 })
  await row.getByTestId('case-plan-open').click()
  await expect(row.getByTestId('plan-axis')).toBeVisible({ timeout: 20_000 })
  return row
}

test('1.38.2-C.1, D.1, D.2, D.5 „Zaplanuj…” sprawy: do 3 miejsc z podpowiedzią, klik ustawia dzień i godzinę bez zapisu; oś pod przyciskami (luki od teraz, „teraz”, cień, „Stanie …”); klik w lukę; przycisk „jutro” przesuwa oś', async () => {
  const now = runDayAt(10 * 60)
  const dataDir = tmp('c1')
  // Today: „Rano” 09:00–10:30 (through now), the fixed „Stały” 11:00–12:00, „Po” 12:45–13:45; free from 13:45.
  const { today } = seedAwake(dataDir, [own('a', hm(9), 90, 'Rano'), own('f', hm(11), 60, 'Stały', true), own('b', hm(12, 45), 60, 'Po')], { at: now })
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), { schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 6 * 60, sessions: NO_SESSIONS, blocks: [own('x', hm(6), 180, 'Jutro rano')] })
  putRecord(dataDir, newTask('t1', now, today, { title: 'Raport', list: 'today', estimateMin: 30 })!)
  const nowMin = logicalMinuteOf(today, now)
  const before = { today: JSON.stringify(blocksOf(dataDir, today)), tomorrow: JSON.stringify(blocksOf(dataDir, tomorrow)) }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const row = await openRowPlan(page)
      const axis = row.getByTestId('plan-axis')
      await expect(axis).toHaveAttribute('data-date', today)
      // C.1: up to three buttons, „dziś / jutro / dzień tygodnia HH:MM”, the full date and the energy in the title.
      const slots = row.getByTestId('gap-slot')
      await expect(slots.first()).toBeVisible({ timeout: 30_000 })
      const n = await slots.count()
      expect(n).toBeGreaterThanOrEqual(1)
      expect(n).toBeLessThanOrEqual(3)
      const found: Array<{ label: string; title: string; date: string; start: number }> = []
      for (let i = 0; i < n; i++) {
        const s = slots.nth(i)
        found.push({ label: (await s.textContent())!.trim(), title: (await s.getAttribute('title'))!, date: (await s.getAttribute('data-date'))!, start: Number(await s.getAttribute('data-start')) })
      }
      test.info().annotations.push({ type: 'miejsca', description: found.map((f) => `${f.label} [${f.title}]`).join(' | ') })
      for (const f of found) {
        expect(f.label).toMatch(SLOT_LABEL)
        expect(f.title).toMatch(SLOT_TITLE)
        expect(f.title.startsWith(plDate(f.date))).toBe(true)
        // Never a place gone by.
        if (f.date === today) expect(f.start).toBeGreaterThanOrEqual(nowMin)
      }
      expect(found.some((f) => / · najniższa energia \d+ → \d+/.test(f.title))).toBe(true)
      await slots.first().hover()
      await shot(page, '1.38.2-C.1-1-miejsca-i-os')

      // D.1: the axis under the buttons – blocks, gaps only from now, the line „teraz” with the part gone by dimmed, the shadow at the hour of „od”, „Stanie …”.
      const gaps = row.getByTestId('plan-axis-gap')
      expect(await gaps.count()).toBeGreaterThan(0)
      for (const g of await gaps.all()) expect(Number(await g.getAttribute('data-end'))).toBeGreaterThan(nowMin)
      for (const g of await gaps.all()) expect(Number(await g.getAttribute('data-start'))).toBeGreaterThanOrEqual(nowMin)
      await expect(row.locator('[data-testid="plan-axis-block"][data-id="f"]')).toBeAttached()
      await expect(row.getByTestId('plan-axis-now')).toBeAttached()
      expect(await row.getByTestId('plan-axis-scroll').evaluate((el) => el.querySelector('.bg-cutoff') != null)).toBe(true)
      const startText = await row.getByTestId('case-plan-start').inputValue()
      await expect(row.getByTestId('plan-axis-shadow')).toHaveAttribute('data-start', String(toMin(startText)))
      await expect(row.getByTestId('plan-axis-text')).toHaveText(new RegExp(`^Stanie ${startText}–\\d\\d:\\d\\d`))
      const form = (await row.getByTestId('case-plan-form').boundingBox())!
      const vp = page.viewportSize()!
      expect(form.x >= 0 && form.x + form.width <= vp.width).toBe(true)
      await row.getByTestId('plan-axis').scrollIntoViewIfNeeded()
      await shot(page, '1.38.2-D.1-1-os-dzis')
      // Clicking each place: the day and the hour into the fields, the shadow there without overlap and nothing pushed – nothing written.
      for (const f of found) {
        await row.locator(`[data-testid="gap-slot"][data-date="${f.date}"][data-start="${f.start}"]`).click()
        await expect(row.getByTestId('case-plan-date')).toHaveValue(plDate(f.date))
        await expect(row.getByTestId('case-plan-start')).toHaveValue(logicalClock(f.start))
        await expect(axis).toHaveAttribute('data-date', f.date, { timeout: 15_000 })
        const shadow = row.getByTestId('plan-axis-shadow')
        await expect(shadow).toHaveAttribute('data-start', String(f.start))
        await expect(shadow).toHaveAttribute('data-clash', 'false')
        await expect(row.getByTestId('plan-axis-was')).toHaveCount(0)
        // D.5: the axis on that day, the places of its day marked.
        await expect(row.locator(`[data-testid="plan-axis-slot"][data-start="${f.start}"]`)).toBeAttached()
        if (f.date === tomorrow) await shot(page, '1.38.2-D.5-1-przycisk-jutro-os')
      }
      expect(JSON.stringify(blocksOf(dataDir, today))).toBe(before.today)
      expect(JSON.stringify(blocksOf(dataDir, tomorrow))).toBe(before.tomorrow)
      expect(records(dataDir).find((r) => r.id === 't1')!.block ?? null).toBeNull()

      // D.2: back to today; a click in a free gap – „od” the point clicked (5 min grid), the shadow there, nothing written.
      await row.getByTestId('case-plan-date').fill(plDate(today))
      await row.getByTestId('case-plan-date').press('Enter')
      await expect(axis).toHaveAttribute('data-date', today, { timeout: 15_000 })
      const big = row.locator(`[data-testid="plan-axis-gap"][data-start="${hm(13, 45)}"]`)
      await expect(big).toBeAttached()
      await big.evaluate((el) => el.scrollIntoView({ block: 'start' }))
      const gb = (await big.boundingBox())!
      const sc = (await row.getByTestId('plan-axis-scroll').boundingBox())!
      const y = Math.min(gb.height - 2, sc.y + sc.height - gb.y - 10, 90)
      const gEnd = Number(await big.getAttribute('data-end'))
      const clicked = hm(13, 45) + (y / gb.height) * (gEnd - hm(13, 45))
      await big.click({ position: { x: 30, y } })
      await expect.poll(async () => toMin(await row.getByTestId('case-plan-start').inputValue()), { timeout: 10_000 }).not.toBe(toMin(startText))
      const expected = toMin(await row.getByTestId('case-plan-start').inputValue())
      test.info().annotations.push({ type: 'klik w lukę', description: `punkt ${clicked.toFixed(1)} min → od ${logicalClock(expected)}` })
      // The point clicked on the grid of 5 min (± one step for the pixel of the edge).
      expect(expected % 5).toBe(0)
      expect(Math.abs(expected - clicked)).toBeLessThanOrEqual(5)
      await expect(row.getByTestId('plan-axis-shadow')).toHaveAttribute('data-start', String(expected))
      await shot(page, '1.38.2-D.2-1-klik-w-luke')
      // A click on a block opens its menu – the hour stays; Esc.
      const fTile = row.locator('[data-testid="plan-axis-block"][data-id="f"]')
      await fTile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await settle(page)
      await row.locator('[data-testid="plan-axis-block-hit"][data-id="f"]').click({ force: true })
      await expect(page.getByTestId('plan-axis-menu')).toBeVisible({ timeout: 5000 })
      await page.keyboard.press('Escape')
      await expect(row.getByTestId('case-plan-start')).toHaveValue(logicalClock(expected))
      // A click in the part gone by (08:00 – no gap there): nothing.
      const scroller = row.getByTestId('plan-axis-scroll')
      const from = Number(await axis.getAttribute('data-from'))
      const ppm = (await scroller.evaluate((el) => el.scrollHeight)) / (Number(await axis.getAttribute('data-to')) - from)
      await scroller.evaluate((el, top) => (el.scrollTop = top), (hm(8) - from) * ppm - 20)
      await settle(page)
      const sb = (await scroller.boundingBox())!
      await page.mouse.click(sb.x + sb.width / 2, sb.y + 20)
      await expect(row.getByTestId('case-plan-start')).toHaveValue(logicalClock(expected))
      expect(JSON.stringify(blocksOf(dataDir, today))).toBe(before.today)
      // „Postaw na osi” writes it at the hour.
      await row.getByTestId('case-plan-save').click()
      await expect.poll(() => blocksOf(dataDir, today).find((b) => b.task === 't1')?.startMin, { timeout: 15_000 }).toBe(expected)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-D.3, D.4 jutro: godzina na blok elastyczny – „przesunie N bloków”, po zapisie dokładnie tam i „Przesunięto N”; godzina na blok stały – różowy cień „nachodzi na …”, zapis działa', async () => {
  const now = runDayAt(10 * 60)
  const dataDir = tmp('d3')
  const { today } = seedAwake(dataDir, [], { at: now })
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), {
    schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 6 * 60, sessions: NO_SESSIONS,
    blocks: [own('x', hm(6), 180, 'Poranek'), own('y', hm(9, 30), 60, 'Elastyczny Y'), own('z', hm(10, 30), 60, 'Elastyczny Z'), own('s', hm(14), 60, 'Stały S', true)]
  })
  putRecord(dataDir, newTask('t1', now, today, { title: 'Raport', list: 'today', estimateMin: 30 })!)
  putRecord(dataDir, newTask('t2', now - 1000, today, { title: 'Telefon', list: 'inbox', estimateMin: 30 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const row = await openRowPlan(page)
      await row.getByTestId('case-plan-date').fill(plDate(tomorrow))
      await row.getByTestId('case-plan-date').press('Enter')
      await expect(row.getByTestId('plan-axis')).toHaveAttribute('data-date', tomorrow, { timeout: 15_000 })
      // Inside „Elastyczny Y” (09:45, after its start): it stays, the shadow overlaps it with its words (D367: only the blocks after the new one are pushed).
      await row.getByTestId('case-plan-start').fill('9:45')
      await row.getByTestId('case-plan-start').press('Enter')
      await expect(row.getByTestId('plan-axis-shadow')).toHaveAttribute('data-start', String(hm(9, 45)))
      await expect(row.getByTestId('plan-axis-text')).toHaveText('Stanie 09:45–10:15 · nachodzi na „Elastyczny Y”')
      await row.getByTestId('plan-axis').scrollIntoViewIfNeeded()
      await shot(page, '1.38.2-D.3-0-wewnatrz-elastycznego-0945')
      // D.3: 09:30 – the place of „Elastyczny Y”.
      await row.getByTestId('case-plan-start').fill('9:30')
      await row.getByTestId('case-plan-start').press('Enter')
      await expect(row.getByTestId('plan-axis-shadow')).toHaveAttribute('data-start', String(hm(9, 30)))
      const was = row.getByTestId('plan-axis-was')
      await expect.poll(() => was.count(), { timeout: 15_000 }).toBeGreaterThan(0)
      const pushed = await was.count()
      const preview: Record<string, number> = {}
      for (const b of await row.locator('[data-testid="plan-axis-block"]').all()) preview[(await b.getAttribute('data-id'))!] = Number(await b.getAttribute('data-start'))
      const text = (await row.getByTestId('plan-axis-text').textContent())!
      test.info().annotations.push({ type: 'podgląd', description: `${text} · ${JSON.stringify(preview)}` })
      expect(text).toMatch(new RegExp(`^Stanie 09:30–10:00 · przesunie ${pushed} blok`))
      await row.getByTestId('plan-axis').scrollIntoViewIfNeeded()
      await shot(page, '1.38.2-D.3-1-podglad-przesuniecia')
      await row.getByTestId('case-plan-save').click()
      await expect.poll(() => blocksOf(dataDir, tomorrow).find((b) => b.task === 't1')?.startMin, { timeout: 15_000 }).toBe(hm(9, 30))
      const saved = Object.fromEntries(blocksOf(dataDir, tomorrow).filter((b) => !b.task).map((b) => [b.id, b.startMin]))
      expect(saved).toEqual(preview)
      // The bar's line „Przesunięto N …”.
      await expect(page.getByText(new RegExp(`Przesunięto ${pushed} blok`)).first()).toBeVisible({ timeout: 15_000 })
      await shot(page, '1.38.2-D.3-2-po-zapisie-przesunieto')
      // „Dziś” of tomorrow and „Tydzień”: the blocks at those places.
      await page.getByTestId('nav-today').click()
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-y')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('block-y').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await expect(page.getByTestId('block-y')).toContainText(logicalClock(preview.y!))
      await expect(page.getByTestId('block-z')).toContainText(logicalClock(preview.z!))
      await shot(page, '1.38.2-D.3-3-dzis-jutra')
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await expect(page.locator('[data-testid^="week-col-"]').first()).toBeVisible({ timeout: 30_000 })
      if (!(await page.getByTestId(`week-col-${tomorrow}`).count())) await page.getByTestId('week-next').click()
      await expect(page.getByTestId(`week-block-${tomorrow}-y`)).toBeVisible({ timeout: 30_000 })
      await page.getByTestId(`week-block-${tomorrow}-y`).evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await shot(page, '1.38.2-D.3-4-tydzien')

      // D.4: the second sprawa at 14:15 on the fixed „Stały S” – the rose shadow with „nachodzi na „Stały S””, „Postaw na osi” on and working.
      await page.getByTestId('nav-requests').click()
      const row2 = page.getByTestId('cases-inbox-list').getByTestId('case-row')
      await expect(row2).toHaveCount(1, { timeout: 15_000 })
      await row2.getByTestId('case-plan-open').click()
      await row2.getByTestId('case-plan-date').fill(plDate(tomorrow))
      await row2.getByTestId('case-plan-date').press('Enter')
      await expect(row2.getByTestId('plan-axis')).toHaveAttribute('data-date', tomorrow, { timeout: 15_000 })
      await row2.getByTestId('case-plan-start').fill('14:15')
      await row2.getByTestId('case-plan-start').press('Enter')
      const shadow = row2.getByTestId('plan-axis-shadow')
      await expect(shadow).toHaveAttribute('data-clash', 'true', { timeout: 15_000 })
      await expect(shadow).toHaveAttribute('title', /nachodzi na „Stały S”/)
      expect(await shadow.evaluate((el) => el.className)).toContain('border-rose')
      await expect(row2.getByTestId('plan-axis-text')).toContainText('nachodzi na „Stały S”')
      await expect(row2.getByTestId('case-plan-save')).toBeEnabled()
      await row2.getByTestId('plan-axis').scrollIntoViewIfNeeded()
      await shot(page, '1.38.2-D.4-1-rozowy-cien-staly')
      await row2.getByTestId('case-plan-save').click()
      await expect.poll(() => blocksOf(dataDir, tomorrow).find((b) => b.task === 't2')?.startMin, { timeout: 15_000 }).toBe(hm(14, 15))
      expect(blocksOf(dataDir, tomorrow).find((b) => b.id === 's')!.startMin).toBe(hm(14))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-C.2 zaznaczone 2 sprawy → „Zaplanuj…” („Od której?”): miejsca dla całej grupy, „Zaplanuj” stawia je jedna za drugą', async () => {
  const now = runDayAt(10 * 60)
  const dataDir = tmp('c2')
  // Today: gaps 10:30–11:00 (30 min – too short for 30 + 45) and 12:00–13:30 (90 min – fits); free from 14:30.
  const { today } = seedAwake(dataDir, [own('a', hm(9), 90, 'Rano'), own('f', hm(11), 60, 'Stały', true), own('b', hm(13, 30), 60, 'Po', true)], { at: now })
  putRecord(dataDir, newTask('t1', now, today, { title: 'Pierwsza', estimateMin: 30 })!)
  putRecord(dataDir, newTask('t2', now - 1000, today, { title: 'Druga', estimateMin: 45 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      const row = (id: string) => page.locator(`[data-testid="case-row"][data-case="${id}"]`)
      await expect(row('t1')).toBeVisible({ timeout: 15_000 })
      await row('t1').click({ position: { x: 4, y: 4 } })
      await row('t2').click({ position: { x: 4, y: 4 }, modifiers: ['Control'] })
      await row('t2').click({ button: 'right', position: { x: 4, y: 4 } })
      await page.getByTestId('cases-menu-plan').click()
      const dialog = page.getByTestId('plan-group')
      await expect(dialog).toBeVisible()
      const slots = dialog.getByTestId('gap-slot')
      await expect(slots.first()).toBeVisible({ timeout: 30_000 })
      const found: Array<{ date: string; start: number; label: string }> = []
      for (const s of await slots.all()) found.push({ date: (await s.getAttribute('data-date'))!, start: Number(await s.getAttribute('data-start')), label: (await s.textContent())!.trim() })
      test.info().annotations.push({ type: 'miejsca grupy', description: found.map((f) => f.label).join(' | ') })
      // The 30-min gap 10:30–11:00 (one sprawa would fit) is not offered for the group of 75 min.
      expect(found.some((f) => f.date === today && f.start >= hm(10, 30) && f.start < hm(11))).toBe(false)
      for (const f of found) {
        await dialog.locator(`[data-testid="gap-slot"][data-date="${f.date}"][data-start="${f.start}"]`).click()
        const shadows = dialog.getByTestId('plan-axis-shadow')
        await expect(shadows).toHaveCount(2, { timeout: 15_000 })
        for (const s of await shadows.all()) await expect(s).toHaveAttribute('data-clash', 'false')
        await expect(dialog.getByTestId('plan-axis-was')).toHaveCount(0)
      }
      await shot(page, '1.38.2-C.2-1-od-ktorej-miejsca')
      // The place of today 12:00 – „Zaplanuj”: one after another, nothing overlapped.
      const pick = found.find((f) => f.date === today) ?? found[0]!
      await dialog.locator(`[data-testid="gap-slot"][data-date="${pick.date}"][data-start="${pick.start}"]`).click()
      await dialog.getByTestId('plan-group-save').click()
      await expect(dialog).toHaveCount(0, { timeout: 15_000 })
      const day = () => blocksOf(dataDir, pick.date)
      await expect.poll(() => day().filter((b) => b.task).map((b) => [b.task, b.startMin, b.durationMin]).sort((a, b) => Number(a[1]) - Number(b[1])), { timeout: 15_000 }).toEqual([
        ['t1', pick.start, 30],
        ['t2', pick.start + 30, 45]
      ])
      const spans = day().filter((b) => b.startMin != null).map((b) => [b.startMin!, b.startMin! + b.durationMin]).sort((a, b) => a[0]! - b[0]!)
      for (let i = 1; i < spans.length; i++) expect(spans[i]![0]!).toBeGreaterThanOrEqual(spans[i - 1]![1]!)
      await shot(page, '1.38.2-C.2-2-po-zaplanuj')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-C.3 okienko „Zaplanuj…” otwarte, gdy mija godzina „dziś HH:MM”: przycisk znika, pojawia się następne miejsce', async () => {
  test.setTimeout(300_000)
  // The app's clock at 15:03:20: the first place today 15:05; it goes by in about 100 s of the real clock.
  const now = runDayAt(15 * 60 + 3) + 20_000
  const dataDir = tmp('c3')
  const { today } = seedAwake(dataDir, [], { at: now })
  putRecord(dataDir, newTask('t1', now, today, { title: 'Raport', list: 'today', estimateMin: 30 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const row = await openRowPlan(page)
      const first = row.locator(`[data-testid="gap-slot"][data-date="${today}"][data-start="${hm(15, 5)}"]`)
      await expect(first).toHaveText('dziś 15:05', { timeout: 30_000 })
      await shot(page, '1.38.2-C.3-1-dzis-1505')
      // Wait for the app's clock to pass 15:05.
      await expect.poll(() => page.evaluate(() => Date.now()), { timeout: 200_000, intervals: [2000] }).toBeGreaterThan(runDayAt(15 * 60 + 5, now))
      await expect(first).toHaveCount(0, { timeout: 30_000 })
      await expect(row.locator(`[data-testid="gap-slot"][data-date="${today}"]`).first()).toBeVisible({ timeout: 30_000 })
      const next = Number(await row.locator(`[data-testid="gap-slot"][data-date="${today}"]`).first().getAttribute('data-start'))
      expect(next).toBeGreaterThan(hm(15, 5))
      test.info().annotations.push({ type: 'następne', description: logicalClock(next) })
      await shot(page, '1.38.2-C.3-2-po-minieciu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-C.4 7 najbliższych dni zajętych: „Brak wolnych miejsc w 7 dniach”, bez przycisków', async () => {
  const now = runDayAt(10 * 60)
  const dataDir = tmp('c4')
  const { today } = seedAwake(dataDir, [own('full0', hm(4), 23 * 60 + 59, 'Zajęte', true)], { at: now })
  for (let i = 1; i < 7; i++) {
    const d = addDays(today, i)
    write(dataDir, paths.day(d), { schema: 1, date: d, dayType: 'zwykly', wakeMin: 4 * 60, sessions: NO_SESSIONS, blocks: [own(`full${i}`, hm(4), 23 * 60 + 59, 'Zajęte', true)] })
  }
  putRecord(dataDir, newTask('t1', now, today, { title: 'Raport', list: 'today', estimateMin: 30 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const row = await openRowPlan(page)
      await expect(row.getByTestId('gap-slots-none')).toHaveText('Brak wolnych miejsc w 7 dniach', { timeout: 60_000 })
      await expect(row.getByTestId('gap-slot')).toHaveCount(0)
      expect(await row.getByTestId('gap-slots-none').evaluate((el) => el.className)).toContain('text-muted')
      await shot(page, '1.38.2-C.4-1-brak-miejsc')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-D.1b oś „Zaplanuj…” w okienku grupy i przy małym oknie mieści się na ekranie', async () => {
  const now = runDayAt(10 * 60)
  const dataDir = tmp('d1b')
  const { today } = seedAwake(dataDir, [own('a', hm(9), 90, 'Rano')], { at: now })
  putRecord(dataDir, newTask('t1', now, today, { title: 'Raport', list: 'today', estimateMin: 30 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1000, height: 700 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const row = await openRowPlan(page)
      await row.getByTestId('plan-axis').scrollIntoViewIfNeeded()
      const box = (await row.getByTestId('plan-axis').boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(1000)
      expect(box.y + box.height).toBeLessThanOrEqual(700)
      await shot(page, '1.38.2-D.1-2-male-okno')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

