/**
 * D1113 „Wstałem teraz” – the heading of „Dziś” and „⋯” of the bar: one click makes the wake now, takes back what the app began by itself while you
 * slept and moves the morning, one „Cofnij” gives it all back; „Wstałeś później?” – one question with „Zastosuj” and „Cofnij”. D1112 – the line of tomorrow in
 * the ritual: the wake and the type changed on the spot, with „Cofnij”; tonight's bedtime goes with the wake. The app's clock at 08:12 / 21:00 (ZT1).
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { logicalDayOf, placeLogical } from '../../src/shared/time/day'
import { addDays } from '../../src/shared/time/zone'
import { launch } from './app'
import { seedAwake } from './seedAwake'

const SHOTS = process.env.RD_SHOTS
/** The window in both themes (only with RD_SHOTS). */
async function shot(page: Page, name: string, testId: string): Promise<void> {
  if (!SHOTS) return
  await page.getByTestId(testId).first().scrollIntoViewIfNeeded()
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate((t) => window.rd.setPrefs({ theme: t }), theme)
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await page.screenshot({ path: join(SHOTS, `${name}-${theme}.png`), animations: 'disabled' })
  }
}
const own = (id: string, categoryId: string, name: string, startMin: number, durationMin: number, more: Record<string, unknown> = {}) => ({ id, categoryId, name, startMin, durationMin, fixed: false, origin: 'user', ...more })
const jsonOf = (dir: string, date: string) => JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')) as { wakeMin?: number; dayType?: string; asked?: Record<string, string>; blocks?: Array<{ id: string; startMin: number }> }
/** The starts of the day's log (every computer's file) without those taken back. */
function begun(dir: string, day: string): string[] {
  const d = join(dir, 'log', day.slice(0, 4), day)
  let names: string[] = []
  try {
    names = readdirSync(d).filter((n) => n.endsWith('.jsonl'))
  } catch {
    return []
  }
  const all = names.flatMap((n) =>
    readFileSync(join(d, n), 'utf8')
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l) as { id: string; k: string; block?: string; target?: string })
  )
  const undone = new Set<string>()
  for (const e of [...all].reverse()) if (e.k === 'undo' && !undone.has(e.id) && e.target) undone.add(e.target)
  return [...new Set(all.filter((e) => e.k === 'block.start' && !undone.has(e.id)).map((e) => e.block!))].sort()
}

test('„Wstałem teraz” w nagłówku „Dziś”, w „⋯” paska i w Ctrl K: jeden klik, jedno „Cofnij” (D1113)', async () => {
  const run = logicalDayOf(Date.now())
  const now = placeLogical(run, 8 * 60 + 12)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-woke-'))
  const { today, dayFile } = seedAwake(
    dataDir,
    [
      own('ru', 'rutyny', 'Poranna rutyna', 6 * 60, 30, { autoStart: true }),
      own('sn', 'posilek', 'Śniadanie', 6 * 60 + 30, 30, { autoStart: true }),
      own('no', 'inne', 'Notatki', 8 * 60 + 30, 45),
      own('st', 'inne', 'Spotkanie', 10 * 60, 60, { fixed: true }),
      own('po', 'inne', 'Porządki', 13 * 60, 30)
    ],
    { at: now }
  )
  writeFileSync(dayFile, JSON.stringify({ ...jsonOf(dataDir, today), wakeMin: 6 * 60 }, null, 2))
  // The routine begun by itself at 06:00 while you slept – as the leader of another computer wrote it (a leader here settles only after some minutes).
  const at = placeLogical(today, 6 * 60)
  const planned = { name: 'Poranna rutyna', task: null, routine: null, requests: [], autoStart: true, autoEnd: true, categoryId: 'rutyny', variantId: null, durationMin: 30, fixed: false, costs: null, routineCosts: null, bgCostPct: null, selfEnd: true }
  const start = { autoRule: 'autoStart', k: 'block.start', block: 'ru', at, bg: false, planned, confirmUntil: null, how: 'auto', day: today, dom: 'timer', id: 'seed-0', c: 'seed', n: 0, t: at, l: at, v: 31 }
  mkdirSync(join(dataDir, 'log', today.slice(0, 4), today), { recursive: true })
  writeFileSync(join(dataDir, paths.log(today, 'seed')), `${JSON.stringify(start)}\n`)
  const starts = () => Object.fromEntries((jsonOf(dataDir, today).blocks ?? []).map((b) => [b.id, b.startMin]))
  const was = { ru: 360, sn: 390, no: 510, st: 600, po: 780 }
  const { app, page, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
    // Nothing begun by hand – the button stands beside „pobudka”.
    expect(begun(dataDir, today)).toEqual(['ru'])
    const button = page.getByTestId('day-woke-now')
    await expect(button).toHaveText('Wstałem teraz', { timeout: 30_000 })
    await expect(button).toHaveAttribute('title', 'Pobudka 08:10, poranne bloki 130 min później; stałe zostają')
    await shot(page, 'wstalem-naglowek', 'day-woke-now')
    await button.click()
    const said = page.getByRole('status').filter({ hasText: 'Przesunięto 3 bloki o 130 min' })
    await expect(said).toBeVisible()
    await expect.poll(starts).toEqual({ ru: 490, sn: 520, no: 640, st: 600, po: 780 })
    expect(jsonOf(dataDir, today).wakeMin).toBe(490)
    await expect.poll(() => begun(dataDir, today)).toEqual([])
    await expect(button).toHaveCount(0)
    await shot(page, 'wstalem-po', 'today')
    await said.getByRole('button', { name: 'Cofnij' }).click()
    await expect.poll(starts).toEqual(was)
    expect(jsonOf(dataDir, today).wakeMin).toBe(360)
    await expect.poll(() => begun(dataDir, today)).toEqual(['ru'])
    await expect(button).toBeVisible()

    // The same in „⋯” of the bar, with its own line.
    const bar = page.getByTestId('bar-main')
    await bar.getByTestId('bar-group-more').click()
    await expect(bar.getByTestId('bar-woke-now')).toHaveText('Wstałem teraz')
    await expect(bar.getByTestId('bar-woke-now-hint')).toHaveText('Pobudka 08:10, poranne bloki 130 min później; stałe zostają')
    await shot(page, 'wstalem-pasek', 'bar-woke-now')
    await bar.getByTestId('bar-woke-now').click()
    const line = bar.getByTestId(`bar-line-wokeNow:${today}`).or(bar.getByText('Przesunięto 3 bloki o 130 min')).first()
    await expect(line).toBeVisible({ timeout: 15_000 })
    await expect.poll(starts).toEqual({ ru: 490, sn: 520, no: 640, st: 600, po: 780 })
    await shot(page, 'wstalem-pasek-linia', 'bar-main')
    await bar.getByRole('button', { name: 'Cofnij', exact: true }).first().click()
    await expect.poll(starts).toEqual(was)

    // Ctrl K: the same action.
    await page.keyboard.press('Control+k')
    await page.getByTestId('search-input').fill('wstałem')
    await expect(page.locator('[data-testid="search-hit"]').filter({ hasText: 'Wstałem teraz' })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('karta „Wstałeś później?”: jedno pytanie z listą zmian, „Zastosuj” i jedno „Cofnij” (D1113, D488)', async () => {
  const run = logicalDayOf(Date.now())
  const now = placeLogical(run, 7 * 60 + 5)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-late-'))
  const { today, dayFile } = seedAwake(dataDir, [], { at: now })
  // The card compares with the template's hours (the day's snapshot): the blocks stand in the ordinary template.
  const tplFile = join(dataDir, 'templates', 'zwykly.json')
  const tpl = JSON.parse(readFileSync(tplFile, 'utf8')) as { versions: Record<string, { blocks: unknown[] }> }
  const mk = (id: string, categoryId: string, name: string, startMin: number, durationMin: number, more: Record<string, unknown> = {}) => ({ ...own(id, categoryId, name, startMin, durationMin, more), origin: 'template' })
  for (const v of Object.values(tpl.versions)) v.blocks = [mk('r', 'rutyny', 'Poranna', 7 * 60 + 5, 20), mk('s', 'posilek', 'Śniadanie', 8 * 60, 20), mk('f', 'inne', 'Stały', 10 * 60, 60, { fixed: true })]
  writeFileSync(tplFile, JSON.stringify(tpl, null, 2))
  const { blocks: _none, ...day } = jsonOf(dataDir, today)
  writeFileSync(dayFile, JSON.stringify({ ...day, wakeMin: 6 * 60 }, null, 2))
  const { app, page, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
    const tile = (name: string) => page.locator('[data-testid^="block-"]').filter({ hasText: name }).first()
    await expect(tile('Poranna')).toBeVisible({ timeout: 60_000 })
    await tile('Poranna').scrollIntoViewIfNeeded()
    const box = (await tile('Poranna').boundingBox())!
    await tile('Poranna').click({ position: { x: 10, y: Math.round(box.height / 2) } })
    await page.getByTestId('block-start').fill('07:35')
    await page.getByTestId('block-start').press('Enter')
    await page.getByTestId('block-editor-close').click()
    const card = page.getByTestId('late-wake')
    await expect(card).toContainText('Wstałeś później? Poranna stoi o 07:35, 30 min później niż w planie.', { timeout: 20_000 })
    await expect(card.locator('li')).toHaveText(['Śniadanie: 08:00 → 08:30'])
    await expect(card.getByRole('button')).toHaveText(['Zastosuj', 'Nie'])
    // While it asks, „Wstałem teraz” is not there: one of the two at a time.
    await expect(page.getByTestId('day-woke-now')).toHaveCount(0)
    await shot(page, 'karta', 'late-wake')
    const before = jsonOf(dataDir, today)
    await card.getByTestId('late-wake-apply').click()
    const said = page.getByRole('status').filter({ hasText: 'Przesunięto 1 blok o 30 min' })
    await expect(said).toBeVisible()
    await expect(card).toHaveCount(0)
    await expect.poll(() => jsonOf(dataDir, today).blocks?.map((b) => b.startMin)).toEqual([7 * 60 + 35, 8 * 60 + 30])
    await said.getByRole('button', { name: 'Cofnij' }).click()
    await expect.poll(() => jsonOf(dataDir, today).blocks).toEqual(before.blocks)
    await expect(card).toBeVisible({ timeout: 15_000 })
    await card.getByTestId('late-wake-no').click()
    await expect(card).toHaveCount(0)
    await expect.poll(() => jsonOf(dataDir, today).asked?.lateWake).toBe('no')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('rytuał: „Jutro …” z pobudką i typem na miejscu, „Cofnij”, pora snu dziś idzie za pobudką jutra (D1112)', async () => {
  const run = logicalDayOf(Date.now())
  const now = placeLogical(run, 20 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-tomorrow-'))
  const { today } = seedAwake(dataDir, [own('z1', 'sprawy', 'Zakupy', 17 * 60, 30, { variantId: 'przy-komputerze' })], { at: now })
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: today }, null, 2))
  const tomorrow = addDays(today, 1)
  writeFileSync(
    join(dataDir, paths.day(tomorrow)),
    JSON.stringify({ schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 9 * 60, sessions: Object.fromEntries(Object.keys((jsonOf(dataDir, today) as unknown as { sessions: Record<string, string> }).sessions).map((s) => [s, 'no'])), blocks: [own('j1', 'rutyny', 'Rutyna', 9 * 60, 30), own('j2', 'inne', 'Spotkanie', 11 * 60, 60, { fixed: true })] })
  )
  const { app, page, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
    const line = page.getByTestId('ritual-tomorrow-line')
    await expect(line).toContainText('pierwszy stały blok 11:00 · 2 bloki', { timeout: 60_000 })
    await expect(line).toContainText(/^Jutro (pn|wt|śr|cz|pt|sb|nd) \d\d\.\d\d/)
    const wake = page.getByTestId('ritual-tomorrow-wake')
    await expect(wake).toHaveValue('09:00')
    await expect(page.getByTestId('ritual-close-bar')).toContainText('Zamknij dzień')
    await shot(page, 'jutro', 'ritual-close-bar')
    /** Tonight's bedtime as the engine counts it now (`window.rd` answers what the window shows). */
    const bedtime = () => page.evaluate(async (d) => (await window.rd.dayData(d)).nextFile?.wakeMin ?? null, today)
    expect(await bedtime()).toBe(540)
    await wake.click()
    await wake.fill('6:30')
    await wake.press('Enter')
    const said = page.getByRole('status').filter({ hasText: 'Pobudka jutro 06:30: przesunięto 1 blok' })
    await expect(said).toBeVisible()
    await expect(wake).toHaveValue('06:30')
    await expect.poll(() => jsonOf(dataDir, tomorrow)).toMatchObject({ wakeMin: 390, blocks: [{ id: 'j1', startMin: 390 }, { id: 'j2', startMin: 660 }] })
    expect(await bedtime()).toBe(390)
    // Enter wrote the wake only: the day is not closed, its keys go on.
    await expect(page.getByTestId('ritual-close')).toBeVisible()
    await expect(page.getByTestId('ritual')).toBeFocused()
    await said.getByRole('button', { name: 'Cofnij' }).click()
    await expect(wake).toHaveValue('09:00')
    await expect.poll(() => jsonOf(dataDir, tomorrow)).toMatchObject({ wakeMin: 540, blocks: [{ id: 'j1', startMin: 540 }, { id: 'j2' }] })
    // The type in the menu on the spot.
    await page.getByTestId('ritual-tomorrow-type').click()
    await expect(page.getByTestId('ritual-tomorrow-type-zwykly')).toHaveAttribute('aria-checked', 'true')
    await shot(page, 'jutro-typ', 'ritual-tomorrow-types')
    await page.getByTestId('ritual-tomorrow-type-regeneracyjny').click()
    await expect(page.getByTestId('ritual-tomorrow-type')).toContainText('Regeneracyjny')
    await expect.poll(() => jsonOf(dataDir, tomorrow).dayType).toBe('regeneracyjny')
    await page.getByRole('status').filter({ hasText: 'Typ dnia jutro: Regeneracyjny' }).getByRole('button', { name: 'Cofnij' }).click()
    await expect(page.getByTestId('ritual-tomorrow-type')).toContainText('Zwykły')
    await expect.poll(() => jsonOf(dataDir, tomorrow).dayType).toBe('zwykly')
    await page.getByTestId('ritual-tomorrow').click()
    await expect(page.getByTestId('day-wake')).toHaveValue('09:00')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
