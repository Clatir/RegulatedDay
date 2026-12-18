/**
 * „Sprawy” (OPS2, L2: D383, D384, D402, D408): the page that replaced „Prośby” – a task from Ctrl+N, the lists and the move
 * to „Dziś”; the panel of „Dziś” beside the axis: a task dragged onto the axis at 10:00 is a block of 30 min „Inne” named by
 * it (the day's file and the record in one edit, „Cofnij” in the toast); „Powtarzaj” not offered on its block; the morning
 * plan's step of requests takes the tasks of „Dziś”; the shortcut of the quick capture in the settings (validated, switched
 * off). The pytanie „Zadanie zrobione?” of the bar and the ritual's lines are the unit and fs tests' (they need a block that
 * has run); the real Win+Alt+N – `quick-windows.spec.ts` (CI on Windows).
 * HKU2 (D409, D451): the due date set by a button of the row and its badge, the words „!jutro” of the new task (the line under the
 * field, saved without the word), the card „Terminy” of the morning plan with „Na Dziś” and „Pomiń”, the threshold in the settings.
 * HKU3 (D450): the priority chosen in the row (its stripe, the order), the switch „Listy · Macierz” remembered by the window, the drop
 * between the fields of the matrix, the stripe in the panel and on the tile of a block, the morning plan's line of the sprawy „Ważne i pilne”.
 * D465: „Powtarzaj” of a task, the next task made by „Zrobione” and taken back with it by „Cofnij”.
 */
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { plDate } from '../../src/shared/format'
import { paths } from '../../src/shared/data/paths'
import { dayFileFrom } from '../../src/shared/model/plan'
import { newRequest, newTask } from '../../src/shared/model/requests'
import { DEFAULT_SESSIONS } from '../../src/shared/model/settings'
import { logicalDayOf, logicalMinuteOf } from '../../src/shared/time/day'
import { addDays } from '../../src/shared/time/zone'
import { runDayAt } from '../helpers/testClock'
import { dataOpen, launch, logicalToday, withMainLog } from './app'
import { seedAwake } from './seedAwake'

type Json = Record<string, unknown>

const readJson = (file: string): Json | null => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Json
  } catch {
    return null
  }
}

/** The records of requests/ (tasks and requests) in the folder now. */
const records = (dir: string): Json[] => {
  try {
    return readdirSync(join(dir, 'requests'))
      .filter((n) => n.endsWith('.json'))
      .map((n) => readJson(join(dir, 'requests', n)))
      .filter((r): r is Json => r != null)
  } catch {
    return []
  }
}

const putRecord = (dir: string, raw: Json): void => {
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', `${raw.id as string}.json`), JSON.stringify(raw))
}

const blocksOf = (dir: string, today: string) => {
  const raw = readJson(join(dir, paths.day(today)))
  return raw ? dayFileFrom(raw, today).blocks : []
}

/** Press on the centre of `from`, move over `to` (the pointer of a drag, as the plan's other drags are made) – `hold` runs before the release. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, hold?: () => Promise<void>): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x - 12, from.y + 4, { steps: 3 })
  await page.mouse.move(to.x, to.y, { steps: 8 })
  await hold?.()
  await page.mouse.up()
}

const center = async (page: Page, testId: string, within?: Locator) => {
  const b = (await (within ?? page).getByTestId(testId).first().boundingBox())!
  return { x: b.x + Math.min(b.width / 2, 60), y: b.y + b.height / 2 }
}

test('Sprawy: Ctrl+N dodaje zadanie do Skrzynki, lista „Dziś” z sumą; przeciągnięcie z panelu na oś 10:00 daje blok 30 min „Inne” z tytułem zadania; „Cofnij”; „Powtarzaj” niedostępne', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-'))
  const { today } = seedAwake(dataDir, [])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })

      // The page: the same place in the menu and the same key as „Prośby”.
      await expect(page.getByTestId('nav-requests')).toContainText('Sprawy')
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('requests')).toBeVisible()
      await page.keyboard.press('Control+KeyN')
      await expect(page.getByTestId('case-add-title')).toBeFocused()
      await page.getByTestId('case-add-title').fill('Napisać raport')
      await page.getByTestId('case-add-title').press('Enter')
      const row = page.getByTestId('cases-inbox-list').getByTestId('case-row')
      await expect(row).toHaveCount(1)
      // A task: the title, 30 min, „Inne”, no note.
      await expect(row.getByTestId('case-title')).toHaveValue('Napisać raport')
      await expect(row.getByTestId('request-estimate')).toHaveValue('30 min')
      // The row is one line (P25): the subcategory and the list stand under „▸”.
      await row.getByTestId('case-expand').click()
      await expect(row.getByTestId('case-category')).toHaveValue('inne')
      await expect.poll(() => records(dataDir).map((r) => [r.kind, r.title, r.list, r.estimateMin, r.categoryId])).toEqual([['task', 'Napisać raport', 'inbox', 30, 'inne']])
      // A task needs its title: an empty one is refused, the saved one stays.
      await row.getByTestId('case-title').fill('')
      await row.getByTestId('case-title').press('Enter')
      await expect(row.getByTestId('case-title')).toHaveValue('Napisać raport')
      // To „Dziś”: the header says the sum of the estimates.
      await row.getByTestId('case-list').selectOption('today')
      await expect(page.getByTestId('cases-today-list').getByTestId('case-row')).toHaveCount(1)
      await expect(page.getByTestId('cases-today-title')).toHaveText('Dziś · 30 min')
      await expect(page.getByTestId('cases-inbox-list')).toHaveCount(0)
      await expect(page.getByTestId('cases-done')).toContainText('Pusto.')

      // The panel beside the axis of „Dziś”: the task, dragged onto the axis at 10:00.
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('cases-panel-today')).toContainText('Napisać raport')
      await page.getByTestId('timeline-axis').evaluate((el) => el.scrollIntoView({ block: 'start' }))
      const axis = (await page.getByTestId('timeline-axis').boundingBox())!
      const lo = Number(await page.getByTestId('timeline-axis').getAttribute('data-lo'))
      const ppm = Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
      const at10 = { x: axis.x + axis.width / 3, y: axis.y + (10 * 60 - lo) * ppm + 1 }
      await drag(page, await center(page, 'case-chip'), at10, async () => {
        // Held over the axis: where the block would stand.
        await expect(page.getByTestId('case-ghost')).toContainText('10:00–10:30')
        await expect(page.getByTestId('case-drag')).toContainText('Napisać raport')
      })
      await expect.poll(() => blocksOf(dataDir, today).length, { timeout: 15_000 }).toBe(1)
      const block = blocksOf(dataDir, today)[0]!
      expect([block.categoryId, block.startMin, block.durationMin, block.task, block.origin]).toEqual(['inne', 600, 30, records(dataDir)[0]!.id, 'user'])
      // The record is „zaplanowane”: it stays on „Dziś” with the hour.
      await expect.poll(() => records(dataDir)[0]!.block).toBe(block.id)
      await expect(page.getByTestId('cases-panel-today')).toContainText('zaplanowane')
      await expect(page.getByTestId('cases-panel-today')).toContainText('10:00')
      // The block on the axis has the task's title.
      await expect(page.getByTestId(`block-${block.id}`)).toContainText('Napisać raport')

      // „Cofnij” of the toast: the block gone and the record without it – it is not „zaplanowane” any more.
      await page.getByTestId('toast-action').click()
      await expect.poll(() => blocksOf(dataDir, today).length, { timeout: 15_000 }).toBe(0)
      await expect.poll(() => records(dataDir)[0]!.block).toBeNull()
      await expect(page.getByTestId('cases-panel-today')).not.toContainText('zaplanowane')

      // „Zaplanuj” of the panel puts it in the nearest free place; „Powtarzaj” is not offered on its block, with the reason (D408).
      await page.getByTestId('case-plan').click()
      await expect.poll(() => blocksOf(dataDir, today).length, { timeout: 15_000 }).toBe(1)
      const again = blocksOf(dataDir, today)[0]!
      expect([again.categoryId, again.durationMin, again.task]).toEqual(['inne', 30, block.task])
      await page.getByTestId(`block-${again.id}`).click()
      await expect(page.getByTestId('series-unavailable')).toContainText('Blok zadania należy do jednego dnia')
      await expect(page.getByTestId('block-series')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Sprawy: „Zaplanuj…” – mini-„Dziś” pod polami (D658, D694): klik w lukę wpisuje godzinę, cień sprawy i rozsunięte bloki; „Postaw na osi” zapisuje to, co oś pokazała', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-axis-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  const own = (id: string, startMin: number, durationMin: number) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user' })
  // Tomorrow from 6:00: x to 9:00, a gap 9:00–9:30, y 9:30–10:30 and z 10:30–11:30 (flexible – pushed apart), free from 11:30.
  writeFileSync(
    join(dataDir, paths.day(tomorrow)),
    JSON.stringify({ schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 6 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [own('x', 360, 180), own('y', 570, 60), own('z', 630, 60)] })
  )
  putRecord(dataDir, newTask('t1', Date.now(), today, { title: 'Raport', list: 'today', estimateMin: 30 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      const row = page.getByTestId('cases-today-list').getByTestId('case-row')
      await expect(row).toHaveCount(1)
      await row.getByTestId('case-plan-open').click()
      // Today's axis first, then tomorrow's once the day is typed.
      await expect(row.getByTestId('plan-axis')).toHaveAttribute('data-date', today, { timeout: 15_000 })
      await row.getByTestId('case-plan-date').fill(plDate(tomorrow))
      await row.getByTestId('case-plan-date').press('Enter')
      const axis = row.getByTestId('plan-axis')
      await expect(axis).toHaveAttribute('data-date', tomorrow, { timeout: 15_000 })
      // A click at the gap's top edge: its start goes into the field, the shadow stands there, nothing is pushed.
      const gap = row.locator('[data-testid="plan-axis-gap"][data-start="540"]')
      await expect(gap).toHaveAttribute('data-end', '570')
      await gap.click({ position: { x: 20, y: 1 } })
      await expect(row.getByTestId('case-plan-start')).toHaveValue('09:00')
      await expect(row.getByTestId('plan-axis-shadow')).toHaveAttribute('data-start', '540')
      await expect(row.getByTestId('plan-axis-text')).toHaveText('Stanie 09:00–09:30')
      // 9:15 typed: y and z are drawn pushed apart, their old places dashed.
      await row.getByTestId('case-plan-start').fill('9:15')
      await row.getByTestId('case-plan-start').press('Enter')
      await expect(row.getByTestId('plan-axis-shadow')).toHaveAttribute('data-start', '555')
      await expect(row.locator('[data-testid="plan-axis-block"][data-id="y"]')).toHaveAttribute('data-start', '585')
      await expect(row.locator('[data-testid="plan-axis-block"][data-id="z"]')).toHaveAttribute('data-start', '645')
      await expect(row.getByTestId('plan-axis-was')).toHaveCount(2)
      await expect(row.getByTestId('plan-axis-text')).toHaveText('Stanie 09:15–09:45 · przesunie 2 bloki')
      // „Postaw na osi” writes what the axis showed.
      await row.getByTestId('case-plan-save').click()
      const saved = () => blocksOf(dataDir, tomorrow)
        .map((b) => [b.task ?? b.id, b.startMin])
        .sort((a, b) => Number(a[1]) - Number(b[1]))
      await expect.poll(saved, { timeout: 15_000 }).toEqual([
        ['x', 360],
        ['t1', 555],
        ['y', 585],
        ['z', 645]
      ])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Sprawy: „Zaplanuj…” – mini-„Dziś” (D694): klik w blok → „Równolegle z „…”” → „Postaw na osi” zapisuje sprawę w grupie bloku (`alongside`), blok zostaje, nic obok nie przesunięte', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-beside-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  const own = (id: string, startMin: number, durationMin: number) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user' })
  // Tomorrow from 6:00: x to 9:00, a gap 9:00–9:30, y 9:30–10:30 and z 10:30–11:30.
  writeFileSync(
    join(dataDir, paths.day(tomorrow)),
    JSON.stringify({ schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 6 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [own('x', 360, 180), own('y', 570, 60), own('z', 630, 60)] })
  )
  putRecord(dataDir, newTask('t1', Date.now(), today, { title: 'Raport', list: 'today', estimateMin: 30 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      const row = page.getByTestId('cases-today-list').getByTestId('case-row')
      await expect(row).toHaveCount(1)
      await row.getByTestId('case-plan-open').click()
      await row.getByTestId('case-plan-date').fill(plDate(tomorrow))
      await row.getByTestId('case-plan-date').press('Enter')
      await expect(row.getByTestId('plan-axis')).toHaveAttribute('data-date', tomorrow, { timeout: 15_000 })
      // A click on a block: its menu with the two choices.
      const y = row.locator('[data-testid="plan-axis-block"][data-id="y"]')
      const menu = page.getByTestId('plan-axis-menu')
      await y.scrollIntoViewIfNeeded()
      // A scroll of the page that the click itself caused may reach the menu after it opened (it closes on any scroll) – the whole choice is tried again.
      await expect(async () => {
        await y.click()
        await expect(menu).toBeVisible({ timeout: 1000 })
        await expect(page.getByTestId('plan-axis-menu-here')).toHaveText('Godzina tutaj', { timeout: 1000 })
        await expect(page.getByTestId('plan-axis-menu-beside')).toContainText('Równolegle z „', { timeout: 1000 })
        // „Równolegle z „…””: the shadow stands in a lane beside the block at its start, the field shows it, nothing is written yet.
        await page.getByTestId('plan-axis-menu-beside').click({ timeout: 1000 })
        await expect(menu).toHaveCount(0, { timeout: 1000 })
      }).toPass({ timeout: 20_000 })
      const shadow = row.getByTestId('plan-axis-shadow')
      await expect(shadow).toHaveAttribute('data-beside', 'true')
      await expect(shadow).toHaveAttribute('data-start', '570')
      await expect(shadow).toHaveAttribute('data-end', '600')
      await expect(row.getByTestId('case-plan-start')).toHaveValue('09:30')
      await expect(row.getByTestId('plan-axis-text')).toContainText('Równolegle z ')
      expect(blocksOf(dataDir, tomorrow).map((b) => b.id)).toEqual(['x', 'y', 'z'])
      // „Postaw na osi”: the sprawa is in the group of y (`alongside`), y stays, z is not pushed.
      await row.getByTestId('case-plan-save').click()
      // D698: one toast with „Cofnij” – where it stands.
      const toast = page.getByRole('status').filter({ hasText: 'Zaplanowano „Raport” równolegle z „' })
      await expect(toast).toHaveCount(1)
      await expect(toast.getByTestId('toast-action')).toHaveText('Cofnij')
      const saved = () =>
        blocksOf(dataDir, tomorrow)
          .map((b) => [b.task ?? b.id, b.startMin, b.durationMin, b.alongside ?? null])
          .sort((a, b) => Number(a[1]) - Number(b[1]) || String(a[0]).localeCompare(String(b[0])))
      await expect.poll(saved, { timeout: 15_000 }).toEqual([
        ['x', 360, 180, null],
        ['t1', 570, 30, 'y'],
        ['y', 570, 60, null],
        ['z', 630, 60, null]
      ])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('plan poranny: krok próśb obejmuje zadania z „Dziś” – wybrane zadanie to osobny blok, prośby jednym', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-morning-'))
  const { today } = seedAwake(dataDir, [])
  const t = newTask('t1', Date.now(), today, { title: 'Wymienić filtr', list: 'today', estimateMin: 45 })!
  putRecord(dataDir, t)
  putRecord(dataDir, newTask('t2', Date.now() - 1000, today, { title: 'Ze Skrzynki' })!)
  putRecord(dataDir, newRequest('r1', Date.now() - 2000, { person: null, estimateMin: 20, note: 'zakupy' }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
      // On Monday „Strona B tygodnia” comes first, then „Cele na <miesiąc>” and the first check-in – each skipped.
      if (await page.getByTestId('side-b').isVisible()) await page.getByTestId('side-b-done').click()
      await page.getByTestId('goals-skip').click()
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      const pick = page.getByTestId('queue-pick')
      await expect(pick).toBeVisible()
      // The task of „Dziś” and the request – not the task of „Skrzynka”.
      await expect(pick.getByTestId('queue-item')).toHaveCount(2)
      await expect(pick).toContainText('Wymienić filtr')
      await expect(pick).not.toContainText('Ze Skrzynki')
      // D408: the task of „Dziś” is chosen at once, the request is not.
      await expect(pick.getByTestId('queue-item').filter({ hasText: 'Wymienić filtr' }).getByRole('checkbox')).toBeChecked()
      await expect(pick.getByTestId('queue-item').filter({ hasText: 'zakupy' }).getByRole('checkbox')).not.toBeChecked()
      await pick.getByTestId('queue-add').click()
      await expect.poll(() => blocksOf(dataDir, today).map((b) => [b.task, b.durationMin, b.categoryId])).toEqual([['t1', 45, 'inne']])
      await expect.poll(() => records(dataDir).find((r) => r.id === 't1')!.block).toBe(blocksOf(dataDir, today)[0]!.id)
      // The request stays in the step; the task is planned and gone from it.
      await expect(pick.getByTestId('queue-item')).toHaveCount(1)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('plan poranny: „Rozłóż w luki” (D624) – trzy sprawy „Dziś” w dwóch lukach: dwie stoją, trzecia policzona; „Cofnij” z linii zdejmuje bloki', async () => {
  // The gaps stand from a quarter after now; the maximum is set to 23:59 – the app's clock at 15:00 of the logical day (ZT1), so that they fit before it
  // whatever the hour CI runs at.
  const now = runDayAt()
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  const gap = Math.ceil(nowMin / 5) * 5 + 15
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-gaps-'))
  const own = (id: string, startMin: number, durationMin: number, fixed = false) => ({ id, categoryId: 'inne', startMin, durationMin, fixed, origin: 'user' })
  // Now to the first gap – a fixed block; then gaps of 30 min (gap … +30) and 45 min (+90 … +135), the rest to the maximum taken.
  const start = Math.max(240, Math.floor(nowMin / 5) * 5 - 30)
  const { today } = seedAwake(dataDir, [own('p', start, gap - start, true), own('a', gap + 30, 60), own('b', gap + 135, Math.max(5, 1440 - (gap + 135)))], { maxMin: 1439, at: now })
  putRecord(dataDir, newTask('t1', now, today, { title: 'Pierwsza', list: 'today', estimateMin: 30 })!)
  putRecord(dataDir, newTask('t2', now - 1000, today, { title: 'Druga', list: 'today', estimateMin: 45 })!)
  putRecord(dataDir, newTask('t3', now - 2000, today, { title: 'Trzecia', list: 'today', estimateMin: 30 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
      if (await page.getByTestId('side-b').isVisible()) await page.getByTestId('side-b-done').click()
      await page.getByTestId('goals-skip').click()
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      const pick = page.getByTestId('queue-pick')
      await pick.getByTestId('queue-gaps').click()
      // One edit: the two blocks in the gaps, the blocks of the day where they were, the third sprawa without a block.
      await expect.poll(() => blocksOf(dataDir, today).filter((b) => b.task).map((b) => [b.task, b.startMin, b.durationMin]), { timeout: 15_000 }).toEqual([
        ['t1', gap, 30],
        ['t2', gap + 90, 45]
      ])
      expect(blocksOf(dataDir, today).filter((b) => !b.task).map((b) => [b.id, b.startMin])).toEqual([['p', start], ['a', gap + 30], ['b', gap + 135]])
      expect(records(dataDir).find((r) => r.id === 't3')!.block).toBeNull()
      await expect(page.getByTestId('group-line-today')).toContainText('Zaplanowano 2 sprawy w lukach · 1 się nie zmieściła')
      // „Cofnij”: the blocks go, the sprawy are on „Dziś” again without a block – the button stays for them.
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => blocksOf(dataDir, today).filter((b) => b.task).length, { timeout: 15_000 }).toBe(0)
      await expect.poll(() => records(dataDir).filter((r) => r.block != null).length).toBe(0)
      await expect(pick.getByTestId('queue-gaps')).toBeVisible()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

/** This computer's prefs as the main process holds them. */
const prefs = (page: Page) => page.evaluate(() => window.rd.prefs())

test('Ustawienia: skrót szybkiego zapisu – nieprawidłowy odrzucony z powodem, prawidłowy zapisany, wyłączony; uwaga o skrócie', async () => {
  const { app, page, userData, errors } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      await page.getByTestId('nav-settings').click()
      const key = page.getByTestId('pref-quick-key')
      await expect(key).toHaveValue('Win+Alt+N')
      // A key without Ctrl or Alt is refused with its reason – nothing is sent (the default does not return in silence).
      await key.fill('N')
      await key.press('Enter')
      await expect(page.getByTestId('pref-quick-key-error')).toContainText('Ctrl lub Alt')
      expect((await prefs(page)).quickKey).toBe('Super+Alt+N')
      await key.fill('win+alt+f11')
      await key.press('Enter')
      await expect(key).toHaveValue('Win+Alt+F11')
      await expect.poll(async () => (await prefs(page)).quickKey).toBe('Super+Alt+F11')
      // Windows' answer is told under the field: it works, or another program holds it.
      await expect(page.getByTestId('pref-quick-note')).toContainText(/Otwiera małe okienko|Skrót zajęty przez inny program/)
      await page.getByTestId('pref-quick-on').click()
      await expect.poll(async () => (await prefs(page)).quickOn).toBe(false)
      await expect(page.getByTestId('pref-quick-note')).toContainText('Wyłączony')
      await expect(page.getByTestId('pref-quick-key')).toHaveCount(0)
      // On again: your own shortcut, not the default (T759).
      await page.getByTestId('pref-quick-on').click()
      await expect.poll(async () => prefs(page)).toMatchObject({ quickOn: true, quickKey: 'Super+Alt+F11' })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('rytuał wieczorny: niezrobione zadanie z „Dziś” wymienione („wrócą o 04:00”), „Zrobione” w rytuale przenosi je na listę Zrobione', async () => {
  // The app's clock at 15:00 of the logical day (ZT1): the block before now stands after the day's start at 04:00, whatever the hour CI runs at.
  const now = runDayAt()
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-ritual-'))
  // A day without work whose only block (life, not work) is over before now: its ritual is due (D1037); its first day is today (D320).
  const start = Math.floor((nowMin - 65) / 5) * 5
  const { today } = seedAwake(dataDir, [{ id: 'z1', categoryId: 'sprawy', variantId: 'przy-komputerze', startMin: start, durationMin: 30, fixed: false, origin: 'user', name: 'Zakupy' }], { at: now })
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: today }, null, 2))
  putRecord(dataDir, newTask('t1', now, today, { title: 'Oddać książki', list: 'today' })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('ritual')).toBeVisible({ timeout: 30_000 })
      // D1063: Sprawy are in the unfolded card.
      await page.getByTestId('ritual-unfold').click()
      const part = page.getByTestId('ritual-cases')
      await expect(part.getByTestId('ritual-cases-back')).toContainText('Niezrobione z „Dziś” wrócą o 04:00 do „W tym tygodniu”')
      await expect(part.getByTestId('ritual-case-back')).toContainText('Oddać książki')
      // A weekday other than Sunday: no line of „Kiedyś / Może”.
      if (new Date(`${today}T12:00:00Z`).getUTCDay() !== 0) await expect(page.getByTestId('ritual-someday')).toHaveCount(0)
      await part.getByTestId('ritual-case-done').click()
      await expect.poll(() => records(dataDir)[0]!.list).toBe('done')
      await expect(page.getByTestId('ritual-case-back')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Sprawy: termin ustawiony przyciskiem „Jutro” – znaczek „Termin jutro” na liście, „Wyczyść” go zdejmuje; „Po terminie” czerwony', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-due-'))
  const { today } = seedAwake(dataDir, [])
  putRecord(dataDir, newTask('t1', Date.now(), today, { title: 'Zapłacić podatek' })!)
  putRecord(dataDir, newTask('t2', Date.now() - 1000, today, { title: 'Oddać formularz', dueDate: addDays(today, -2) })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.getByTestId('nav-requests').click()
      const rows = page.getByTestId('cases-inbox-list').getByTestId('case-row')
      await expect(rows).toHaveCount(2)
      // The one past its date is first, with the red badge; the other has none yet.
      await expect(rows.first().getByTestId('case-title')).toHaveValue('Oddać formularz')
      await expect(rows.first().getByTestId('case-due')).toHaveText('Po terminie')
      await expect(rows.first().getByTestId('case-due')).toHaveAttribute('data-tone', 'over')
      const row = rows.nth(1)
      await expect(row.getByTestId('case-title')).toHaveValue('Zapłacić podatek')
      await expect(row.getByTestId('case-due')).toHaveCount(0)
      // „Terminy” of the row: „Jutro” sets the due date, the field shows it.
      await row.getByTestId('case-expand').click()
      await row.getByTestId('case-dates-open').click()
      await row.getByTestId('case-due-tomorrow').click()
      await expect(row.getByTestId('case-due')).toHaveText('Termin jutro')
      await expect(row.getByTestId('case-due')).toHaveAttribute('data-tone', 'soon')
      await expect.poll(() => records(dataDir).find((r) => r.id === 't1')!.dueDate).toBe(addDays(today, 1))
      await expect(row.getByTestId('case-due-date')).toHaveValue(/\d{2}\.\d{2}\.\d{4}/)
      // The date of doing: „Dziś” – the sprawa goes to „Dziś” (its date of doing is today); the due date stays.
      await row.getByTestId('case-do-today').click()
      await expect.poll(() => records(dataDir).find((r) => r.id === 't1')!.doDate).toBe(today)
      const moved = page.getByTestId('cases-today-list').getByTestId('case-row')
      await expect(moved).toHaveCount(1)
      await expect(moved.getByTestId('case-due')).toHaveText('Termin jutro')
      // A date of doing that has gone by (D454): the note under the field, the sprawa stays on „Dziś”, nothing refused.
      // The row moved to another list stands expanded still (its id is what keeps it open).
      await expect(moved.getByTestId('case-more')).toBeVisible()
      await moved.getByTestId('case-dates-open').click()
      await moved.getByTestId('case-do-date').fill(plDate(addDays(today, -3)))
      await moved.getByTestId('case-do-date').press('Enter')
      await expect(moved.getByTestId('case-do-note')).toHaveText('Ta data już minęła')
      await expect.poll(() => records(dataDir).find((r) => r.id === 't1')!.doDate).toBe(addDays(today, -3))
      await expect(page.getByTestId('cases-today-list').getByTestId('case-row')).toHaveCount(1)
      // „Wyczyść”: the badge goes (the row is a new one on the other list – its dates open again).
      await moved.getByTestId('case-due-clear').click()
      await expect(moved.getByTestId('case-due')).toHaveCount(0)
      await expect.poll(() => records(dataDir).find((r) => r.id === 't1')!.dueDate).toBeNull()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Sprawy: szybki zapis „!jutro” – podgląd pod polem przed Enter, zadanie zapisane bez słowa w tytule z terminem na jutro', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-quickdate-'))
  const { today } = seedAwake(dataDir, [])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      // Ctrl+N belongs to the page. The window shows before the data folder opens, and until it does „Sprawy” is „Otwieram
      // folder danych…” with no page to take the key (failed twice on the 1.20.0 run). „Dziś” shown = the folder open; then
      // the click mounts „Sprawy”, and the effects of a render from a click (its Ctrl+N) run before the page can be seen.
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await dataOpen(page)
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('requests')).toBeVisible()
      await page.keyboard.press('Control+KeyN')
      const field = page.getByTestId('case-add-title')
      await expect(field).toBeFocused()
      await expect(page.getByTestId('case-add-preview')).toHaveCount(0)
      await field.fill('Napisać raport !jutro @dziś')
      await expect(page.getByTestId('case-add-preview')).toHaveText('Termin: jutro · Wykonać: dziś')
      await field.press('Enter')
      await expect.poll(() => records(dataDir).map((r) => [r.title, r.dueDate, r.doDate])).toEqual([['Napisać raport', addDays(today, 1), today]])
      // The date of doing is today: it stands on „Dziś”, with its badge, the words gone from the title.
      const row = page.getByTestId('cases-today-list').getByTestId('case-row')
      await expect(row).toHaveCount(1)
      await expect(row.getByTestId('case-title')).toHaveValue('Napisać raport')
      await expect(row.getByTestId('case-due')).toHaveText('Termin jutro')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

/** A list as an editor puts it on the clipboard: markers of three kinds, a checkbox, an empty line, CRLF. */
const LIST = '- Kup mleko\r\n\r\n- [ ] Raport @jutro 15:00 1h #anal\n1. Telefon do mamy\n* Oddać książki !jutro'

test('Sprawy: wklejona lista (N11) – pytanie pod polem, Enter dodaje 4 sprawy (godzina – blok na jutrze), dymek „Cofnij” zdejmuje wszystkie; Esc – jeden tytuł', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-paste-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await dataOpen(page)
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('requests')).toBeVisible()
      await page.keyboard.press('Control+KeyN')
      const field = page.getByTestId('case-add-title')
      await expect(field).toBeFocused()
      const paste = (text: string) =>
        field.evaluate((el, t) => {
          const data = new DataTransfer()
          data.setData('text/plain', t)
          el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
        }, text)
      await paste(LIST)
      await expect(field).toHaveValue('')
      await expect(page.getByTestId('case-add-paste')).toHaveText('Dodać 4 sprawy? · Enter · Esc – jeden tytuł')
      // The first Esc only answers the question: one title in the field, the field stays.
      await field.press('Escape')
      await expect(field).toHaveValue('- Kup mleko - [ ] Raport @jutro 15:00 1h #anal 1. Telefon do mamy * Oddać książki !jutro')
      await expect(page.getByTestId('case-add-paste')).toHaveCount(0)
      await field.fill('')
      await paste(LIST)
      await field.press('Enter')
      await expect.poll(() => records(dataDir).map((r) => r.title).sort()).toEqual(['Kup mleko', 'Oddać książki', 'Raport', 'Telefon do mamy'])
      expect(records(dataDir).find((r) => r.title === 'Raport')).toMatchObject({ estimateMin: 60, categoryId: 'analiza', doDate: tomorrow, day: tomorrow })
      expect(records(dataDir).find((r) => r.title === 'Oddać książki')).toMatchObject({ dueDate: tomorrow })
      await expect.poll(() => blocksOf(dataDir, tomorrow).map((b) => b.startMin)).toEqual([900])
      await expect(field).toHaveCount(0)
      await expect(page.getByRole('status').filter({ hasText: 'Dodano 4 sprawy' })).toBeVisible()
      // „Cofnij” of the toast: all four and the block gone.
      await page.getByTestId('toast-action').click()
      await expect.poll(() => records(dataDir)).toEqual([])
      await expect.poll(() => blocksOf(dataDir, tomorrow)).toEqual([])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('plan poranny: karta „Terminy” – sprawy po terminie i z terminem w progu; „Pomiń” chowa do końca dnia, „Na Dziś” przenosi na „Dziś”; pusta – bez karty', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-deadlines-'))
  const { today } = seedAwake(dataDir, [])
  putRecord(dataDir, newTask('a', Date.now(), today, { title: 'Zapłacić podatek', dueDate: addDays(today, -1) })!)
  putRecord(dataDir, newTask('b', Date.now() - 1000, today, { title: 'Wysłać faktury', dueDate: addDays(today, 1) })!)
  putRecord(dataDir, newTask('c', Date.now() - 2000, today, { title: 'Daleki termin', dueDate: addDays(today, 5) })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
      if (await page.getByTestId('side-b').isVisible()) await page.getByTestId('side-b-done').click()
      await page.getByTestId('goals-skip').click()
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      const card = page.getByTestId('deadline-card')
      await expect(card).toBeVisible()
      // The one past its date and the one due tomorrow (the threshold is 2 days) – not the one in 5 days.
      await expect(card.getByTestId('deadline-item')).toHaveCount(2)
      await expect(card).not.toContainText('Daleki termin')
      await expect(card.getByTestId('deadline-item').first()).toContainText('Zapłacić podatek')
      await expect(card.getByTestId('deadline-item').first().getByTestId('case-due')).toHaveText('Po terminie')
      // „Pomiń”: gone from the card, kept in the day's file (every computer), the sprawa itself untouched.
      await card.getByTestId('deadline-item').filter({ hasText: 'Wysłać faktury' }).getByTestId('deadline-skip').click()
      await expect(card.getByTestId('deadline-item')).toHaveCount(1)
      await expect.poll(() => (readJson(join(dataDir, paths.day(today)))?.asked as Record<string, string> | undefined)?.['deadline:b']).toBe('skip')
      expect(records(dataDir).find((r) => r.id === 'b')!.list).toBe('inbox')
      // „Na Dziś”: the list changes, the card is gone (nothing is left on it), the step of tasks offers the sprawa.
      await card.getByTestId('deadline-today').click()
      await expect.poll(() => records(dataDir).find((r) => r.id === 'a')!.list).toBe('today')
      await expect(page.getByTestId('deadline-card')).toHaveCount(0)
      await expect(page.getByTestId('queue-pick')).toContainText('Zapłacić podatek')
      // D454: in the step the sprawa has the badge of its due date (the card no longer says it).
      await expect(page.getByTestId('queue-item').filter({ hasText: 'Zapłacić podatek' }).getByTestId('case-due')).toHaveText('Po terminie')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Ustawienia: sekcja „Sprawy” – próg terminu w planie porannym (domyślnie 2 dni, 1–7), zapisany we wspólnych ustawieniach', async () => {
  const { app, page, userData, errors } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      await page.getByTestId('nav-settings').click()
      await expect(page.getByTestId('settings-cases')).toContainText('Ostrzegaj o terminie na')
      const field = page.getByTestId('setting-deadlineDays')
      await expect(field).toHaveValue('2')
      await field.fill('9')
      await field.press('Enter')
      await expect(page.getByTestId('setting-deadlineDays-error')).toBeVisible()
      await field.fill('5')
      await field.press('Enter')
      await page.getByTestId('nav-today').click()
      await page.getByTestId('nav-settings').click()
      await expect(page.getByTestId('setting-deadlineDays')).toHaveValue('5')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Sprawy: priorytet w wierszu – pasek z lewej i kolejność; przełącznik „Macierz”, przeciągnięcie z „Ważne” do „Ważne i pilne”, wybór pamiętany po zmianie strony', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-priority-'))
  const { today } = seedAwake(dataDir, [])
  putRecord(dataDir, newTask('t1', Date.now(), today, { title: 'Napisać raport' })!)
  putRecord(dataDir, newTask('t2', Date.now() - 1000, today, { title: 'Zapłacić czynsz', priority: 'p2' })!)
  putRecord(dataDir, newTask('t3', Date.now() - 2000, today, { title: 'Posprzątać biurko' })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await page.getByTestId('nav-requests').click()
      const rows = page.getByTestId('cases-inbox-list').getByTestId('case-row')
      await expect(rows).toHaveCount(3)
      // D450: P2 first (set in the file), then the two without a priority as they were (the newest first); no stripe without one.
      await expect(rows.nth(0).getByTestId('case-title')).toHaveValue('Zapłacić czynsz')
      await expect(rows.nth(0).getByTestId('case-priority')).toHaveAttribute('data-priority', 'p2')
      await expect(rows.nth(1).getByTestId('case-title')).toHaveValue('Napisać raport')
      await expect(rows.nth(1).getByTestId('case-priority')).toHaveCount(0)
      await rows.nth(1).getByTestId('case-expand').click()
      await expect(rows.nth(1).getByTestId('case-priority-choice')).toHaveValue('none')
      // „Ważne i pilne” chosen in the row: the stripe, the record and the place in the list (above P2).
      await rows.nth(1).getByTestId('case-priority-choice').selectOption('p1')
      await expect.poll(() => records(dataDir).find((r) => r.id === 't1')!.priority).toBe('p1')
      await expect(rows.nth(0).getByTestId('case-title')).toHaveValue('Napisać raport')
      await expect(rows.nth(0).getByTestId('case-priority')).toHaveAttribute('aria-label', 'Ważne i pilne')
      await expect(rows.nth(0).getByTestId('case-priority')).toHaveAttribute('data-priority', 'p1')
      await rows.nth(2).getByTestId('case-expand').click()
      await expect(rows.nth(2).getByTestId('case-priority-choice')).toHaveValue('none')

      // The switch „Listy · Macierz”: the matrix in place of the lists.
      await expect(page.getByTestId('cases-view-lists')).toHaveAttribute('aria-pressed', 'true')
      await page.getByTestId('cases-view-matrix').click()
      await expect(page.getByTestId('cases-matrix')).toBeVisible()
      await expect(page.getByTestId('cases-inbox-list')).toHaveCount(0)
      const p1 = page.getByTestId('matrix-p1')
      const p2 = page.getByTestId('matrix-p2')
      await expect(p1.getByTestId('matrix-card')).toHaveCount(1)
      await expect(p1).toContainText('Napisać raport')
      await expect(p2).toContainText('Zapłacić czynsz')
      await expect(page.getByTestId('matrix-none')).toContainText('Posprzątać biurko')
      await expect(page.getByTestId('matrix-p3')).toContainText('Pusto.')
      // The filter picks the list: nothing of „Dziś” yet; „wszystkie” brings them back.
      await page.getByTestId('matrix-filter-today').click()
      await expect(page.getByTestId('matrix-card')).toHaveCount(0)
      await page.getByTestId('matrix-filter-all').click()
      await expect(page.getByTestId('matrix-card')).toHaveCount(3)

      // Dragged from „Ważne” to „Ważne i pilne”: one write, the card in its new field.
      await drag(page, await center(page, 'matrix-card', p2), await center(page, 'matrix-p1'), async () => {
        await expect(page.getByTestId('matrix-drag')).toContainText('Zapłacić czynsz')
        await expect(p1).toHaveAttribute('data-over', 'true')
      })
      await expect.poll(() => records(dataDir).find((r) => r.id === 't2')!.priority).toBe('p1')
      await expect(p1.getByTestId('matrix-card')).toHaveCount(2)
      await expect(p2.getByTestId('matrix-card')).toHaveCount(0)
      // Into „Bez priorytetu”: the priority is cleared.
      await drag(page, await center(page, 'matrix-card', p1), await center(page, 'matrix-none'))
      await expect.poll(() => records(dataDir).filter((r) => r.priority == null).length).toBe(2)
      await expect(page.getByTestId('matrix-none').getByTestId('matrix-card')).toHaveCount(2)

      // The choice is remembered by the window: away and back – still the matrix, with its filter (D457); „Listy” remembered too.
      await page.getByTestId('matrix-filter-inbox').click()
      await page.getByTestId('nav-today').click()
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('cases-matrix')).toBeVisible()
      await expect(page.getByTestId('matrix-filter-inbox')).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByTestId('matrix-filter-all')).toHaveAttribute('aria-pressed', 'false')
      await page.getByTestId('cases-view-lists').click()
      await expect(page.getByTestId('cases-inbox-list')).toBeVisible()
      await page.getByTestId('nav-today').click()
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('cases-inbox-list')).toBeVisible()
      await expect(page.getByTestId('cases-matrix')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('priorytet: pasek przy sprawie w panelu przy osi „Dziś” i na kafelku jej bloku (kolor bloku dalej z kategorii)', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-priority-axis-'))
  const { today } = seedAwake(dataDir, [])
  putRecord(dataDir, newTask('t1', Date.now(), today, { title: 'Wymienić filtr', list: 'today', priority: 'p1' })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const chip = page.getByTestId('cases-panel-today').getByTestId('case-chip')
      await expect(chip.getByTestId('case-priority')).toHaveAttribute('data-priority', 'p1')
      await expect(chip.getByTestId('case-priority')).toHaveAttribute('aria-label', 'Ważne i pilne')
      await page.getByTestId('timeline-axis').evaluate((el) => el.scrollIntoView({ block: 'start' }))
      const axis = (await page.getByTestId('timeline-axis').boundingBox())!
      const lo = Number(await page.getByTestId('timeline-axis').getAttribute('data-lo'))
      const ppm = Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
      await drag(page, await center(page, 'case-chip'), { x: axis.x + axis.width / 3, y: axis.y + (10 * 60 - lo) * ppm + 1 })
      await expect.poll(() => blocksOf(dataDir, today).length, { timeout: 15_000 }).toBe(1)
      const tile = page.getByTestId(`block-${blocksOf(dataDir, today)[0]!.id}`)
      await expect(tile.getByTestId('block-priority')).toHaveAttribute('data-priority', 'p1')
      await expect(tile.getByTestId('block-priority')).toHaveAttribute('aria-label', 'Ważne i pilne')
      // The colour of the tile stays the category's („Inne”): its edge is not the priority's.
      const edge = await tile.evaluate((el) => getComputedStyle(el).borderLeftColor)
      const stripe = await tile.getByTestId('block-priority').evaluate((el) => getComputedStyle(el).backgroundColor)
      expect(edge).not.toBe(stripe)
      // Not against the edge: 2 px of the tile's own background between them (the colours may be the same – two stripes, not one).
      const edgeWidth = await tile.evaluate((el) => parseFloat(getComputedStyle(el).borderLeftWidth))
      const tileBox = (await tile.boundingBox())!
      const stripeBox = (await tile.getByTestId('block-priority').boundingBox())!
      expect(stripeBox.x - (tileBox.x + edgeWidth)).toBeGreaterThanOrEqual(1.9)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

/** Two sprawy „Ważne i pilne” (one of „Dziś”, one of „W tym tygodniu”), one of „Kiedyś / Może” and one „Ważne” – the morning plan's line (D450). */
function seedPriorityMorning(prefix: string) {
  const dataDir = mkdtempSync(join(tmpdir(), prefix))
  const { today } = seedAwake(dataDir, [])
  putRecord(dataDir, newTask('a', Date.now(), today, { title: 'Oddać wniosek', list: 'today', priority: 'p1' })!)
  putRecord(dataDir, newTask('b', Date.now() - 1000, today, { title: 'Zapłacić podatek', list: 'week', priority: 'p1' })!)
  putRecord(dataDir, newTask('c', Date.now() - 2000, today, { title: 'Kiedyś ważne', list: 'someday', priority: 'p1' })!)
  putRecord(dataDir, newTask('d', Date.now() - 3000, today, { title: 'Tylko ważne', list: 'today', priority: 'p2' })!)
  return { dataDir, today }
}

test('plan poranny: linia „N spraw ważnych i pilnych bez miejsca w planie” – tylko „Dziś” i „W tym tygodniu”, znika, gdy którakolwiek z nich dostaje blok dziś (D450 dosłownie)', async () => {
  const { dataDir, today } = seedPriorityMorning('rd-e2e-cases-priority-morning-')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
      if (await page.getByTestId('side-b').isVisible()) await page.getByTestId('side-b-done').click()
      await page.getByTestId('goals-skip').click()
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      // „Dziś” and „W tym tygodniu” – not „Kiedyś / Może”, not the P2 one.
      await expect(page.getByTestId('priority-line-text')).toHaveText('2 sprawy ważne i pilne bez miejsca w planie')
      // The tasks of „Dziś” get their blocks (the step chose them at once): one of the sprawy „Ważne i pilne” has a place – no line,
      // though the one of the week still has none (the line speaks only when none of them has a place).
      await page.getByTestId('queue-pick').getByTestId('queue-add').click()
      await expect.poll(() => blocksOf(dataDir, today).map((b) => b.task).sort()).toEqual(['a', 'd'])
      await expect(page.getByTestId('priority-line')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('plan poranny: „Pokaż w „Sprawach”” z linii o priorytecie otwiera macierz', async () => {
  const { dataDir } = seedPriorityMorning('rd-e2e-cases-priority-link-')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
      if (await page.getByTestId('side-b').isVisible()) await page.getByTestId('side-b-done').click()
      await page.getByTestId('goals-skip').click()
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      await expect(page.getByTestId('priority-line-text')).toHaveText('2 sprawy ważne i pilne bez miejsca w planie')
      // The link: the page „Sprawy” on the matrix, the sprawa under „Ważne i pilne” – a filter remembered from before (D457)
      // that would hide it is put back to „wszystkie”.
      await page.evaluate(() => localStorage.setItem('rd.casesMatrixFilter', 'someday'))
      await page.getByTestId('priority-line-open').click()
      await expect(page.getByTestId('cases-matrix')).toBeVisible()
      await expect(page.getByTestId('matrix-filter-all')).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByTestId('matrix-p1')).toContainText('Zapłacić podatek')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('plan poranny: bez spraw „Ważne i pilne” nie ma linii o priorytecie', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-priority-none-'))
  const { today } = seedAwake(dataDir, [])
  putRecord(dataDir, newTask('a', Date.now(), today, { title: 'Zwykłe zadanie', list: 'today' })!)
  putRecord(dataDir, newTask('b', Date.now() - 1000, today, { title: 'Tylko ważne', list: 'week', priority: 'p2' })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
      if (await page.getByTestId('side-b').isVisible()) await page.getByTestId('side-b-done').click()
      await page.getByTestId('goals-skip').click()
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      await expect(page.getByTestId('queue-pick')).toContainText('Zwykłe zadanie')
      await expect(page.getByTestId('priority-line')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Sprawy: „+ Prośba” i Ctrl K „Nowa prośba” w widoku „Macierz” przełączają na „Listy” i dają fokus polu nowej prośby (HKU3)', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-matrix-new-'))
  const { today } = seedAwake(dataDir, [])
  putRecord(dataDir, newTask('t1', Date.now(), today, { title: 'Napisać raport', priority: 'p1' })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await page.getByTestId('nav-requests').click()
      await page.getByTestId('cases-view-matrix').click()
      await expect(page.getByTestId('cases-matrix')).toBeVisible()
      const fresh = page.locator('[data-testid="case-row"][data-kind="request"]')

      // The button: the lists, the note field of the new request focused (the matrix has no row to edit).
      await page.getByTestId('request-new').click()
      await expect(page.getByTestId('cases-view-lists')).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByTestId('cases-matrix')).toHaveCount(0)
      await expect(fresh).toHaveCount(1)
      await expect(fresh.getByTestId('request-note')).toBeFocused()

      // A saved filter that would hide the new request („zadania”) is cleared – the row exists and has the focus (as by Ctrl K).
      await page.getByTestId('cases-view-lists').click()
      await page.getByTestId('filter-kind:task').click()
      await expect(fresh).toHaveCount(0)
      await page.getByTestId('cases-view-matrix').click()
      await page.getByTestId('request-new').click()
      await expect(page.getByTestId('cases-view-lists')).toHaveAttribute('aria-pressed', 'true')
      await expect(fresh).toHaveCount(2)
      await expect(fresh.locator('[data-testid="request-note"]:focus')).toHaveCount(1)
      await expect(page.getByTestId('filter-kind:task')).toHaveAttribute('aria-pressed', 'false')

      // Ctrl K „Nowa prośba” from the matrix: the same.
      await page.getByTestId('cases-view-matrix').click()
      await expect(page.getByTestId('cases-matrix')).toBeVisible()
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('Nowa prośba')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('cases-view-lists')).toHaveAttribute('aria-pressed', 'true')
      await expect(fresh).toHaveCount(3)
      await expect(fresh.locator('[data-testid="request-note"]:focus')).toHaveCount(1)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Sprawy (UX17, P25, F8): wiersz w jednym wierszu z menu „…”; w Macierzy klik otwiera wiersz, strzałki chodzą po kartach, prawy przycisk – „Priorytet”', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-ux17-'))
  const { today } = seedAwake(dataDir, [])
  putRecord(dataDir, newTask('t1', Date.now(), today, { title: 'Napisać raport', priority: 'p1' })!)
  putRecord(dataDir, newTask('t2', Date.now() - 1000, today, { title: 'Zapłacić czynsz', priority: 'p1' })!)
  putRecord(dataDir, newTask('t3', Date.now() - 2000, today, { title: 'Posprzątać biurko' })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await page.getByTestId('nav-requests').click()
      await page.getByTestId('cases-view-lists').click()
      const row = page.locator('[data-testid="case-row"][data-case="t1"]')
      // One line: nothing of the second line is there until „▸” opens it.
      await expect(row.getByTestId('case-line')).toBeVisible()
      await expect(row.getByTestId('case-priority-chip')).toHaveText('P1')
      await expect(row.getByTestId('case-list')).toHaveCount(0)
      await expect(row.getByTestId('case-done')).toHaveCount(0)
      const box = await row.boundingBox()
      expect(box!.height).toBeLessThan(48)
      // The menu „…”: Priorytet ▸ „Ważne” – the chip and the record.
      await row.getByTestId('case-menu').click()
      await page.getByTestId('case-menu-priority').click()
      await page.getByTestId('case-menu-priority-p2').click()
      await expect(row.getByTestId('case-priority-chip')).toHaveText('P2')
      await expect.poll(() => records(dataDir).find((r) => r.id === 't1')!.priority).toBe('p2')
      // UX18 (E7): „Historia” in the menu „…” – the history of this sprawa, its version from before the change shown.
      await row.getByTestId('case-menu').click()
      await page.getByTestId('case-menu-history').click()
      await expect(page.getByTestId('history-versions')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('nav-requests').click()
      await expect(row.getByTestId('case-line')).toBeVisible()

      // The matrix: the arrows walk the cards, Enter opens the row in the lists with the title focused.
      await page.getByTestId('cases-view-matrix').click()
      const cards = page.getByTestId('matrix-card')
      await expect(cards).toHaveCount(3)
      await page.getByTestId('matrix-p1').getByTestId('matrix-card').first().focus()
      await page.keyboard.press('ArrowRight')
      await expect(page.getByTestId('matrix-p2').getByTestId('matrix-card')).toBeFocused()
      await page.keyboard.press('ArrowDown')
      await expect(page.getByTestId('matrix-none').getByTestId('matrix-card')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('cases-matrix')).toHaveCount(0)
      await expect(page.locator('[data-testid="case-row"][data-case="t3"]').getByTestId('case-title')).toBeFocused()

      // A click on a card opens the row too; the right button – „Priorytet ▸” writes it in one go.
      await page.getByTestId('cases-view-matrix').click()
      await page.locator('[data-testid="matrix-card"][data-case="t2"]').click({ button: 'right' })
      await page.getByTestId('matrix-menu-priority').click()
      await page.getByTestId('case-menu-priority-p4').click()
      await expect.poll(() => records(dataDir).find((r) => r.id === 't2')!.priority).toBe('p4')
      await page.locator('[data-testid="matrix-card"][data-case="t2"]').click()
      await expect(page.getByTestId('cases-matrix')).toHaveCount(0)
      await expect(page.locator('[data-testid="case-row"][data-case="t2"]').getByTestId('case-title')).toBeFocused()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Sprawy: „Powtarzaj” codziennie – reguła przy zadaniu; „Zrobione” daje od razu następne z Wykonać jutro, „Cofnij” zdejmuje je i przywraca zadanie (D465)', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-repeat-'))
  const { today } = seedAwake(dataDir, [])
  putRecord(dataDir, newTask('t1', Date.now(), today, { title: 'Podlać kwiaty', doDate: today })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      const row = page.locator('[data-case="t1"]')
      await expect(row).toBeVisible()
      await row.getByTestId('case-expand').click()
      await row.getByTestId('case-repeat-open').click()
      const form = row.getByTestId('case-repeat-form')
      await expect(form.getByTestId('series-special')).toHaveCount(0)
      await form.getByTestId('series-rule').selectOption('daily')
      await form.getByTestId('case-repeat-save').click()
      await expect(row.getByTestId('case-status')).toContainText('↻ codziennie')
      await expect.poll(() => (records(dataDir).find((r) => r.id === 't1')?.repeat as Json | undefined)?.rule).toEqual({ kind: 'daily' })

      await row.getByTestId('case-done').click()
      await expect(page.getByText('Następne: „Podlać kwiaty” – wykonać jutro')).toBeVisible()
      await expect.poll(() => records(dataDir).map((r) => [r.id === 't1' ? 't1' : 'next', r.state, r.doDate]).sort()).toEqual([
        ['next', 'queued', addDays(today, 1)],
        ['t1', 'done', today]
      ])
      // The window shows the next one (the done one in „Zrobione”); „Cofnij”: the next one removed, the task back on its list.
      await expect(page.getByTestId('case-row')).toHaveCount(2)
      await page.getByRole('button', { name: 'Cofnij' }).click()
      await expect.poll(() => records(dataDir).map((r) => [r.id, r.state])).toEqual([['t1', 'queued']])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Sprawy: Ctrl+klik dwóch spraw, prawy przycisk → „Przenieś na listę” → „Dziś” – linia „Przeniesiono 2 sprawy”, napis „Zaznaczone: 2”, „Cofnij” przywraca Skrzynkę (D527–D529)', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cases-select-'))
  const { today } = seedAwake(dataDir, [])
  for (const [i, id] of ['t1', 't2', 't3'].entries()) putRecord(dataDir, newTask(id, Date.now() - i * 1000, today, { title: `Zadanie ${i + 1}`, estimateMin: 30 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      const row = (id: string) => page.locator(`[data-testid="case-row"][data-case="${id}"]`)
      await expect(row('t1')).toBeVisible()
      // A click on the row's free part selects it; Ctrl+click joins another; the line over the lists counts them.
      await row('t1').click({ position: { x: 4, y: 4 } })
      await row('t2').click({ position: { x: 4, y: 4 }, modifiers: ['Control'] })
      await expect(page.locator('[data-testid="case-row"][data-selected="true"]')).toHaveCount(2)
      await expect(page.getByTestId('cases-selection')).toContainText('Zaznaczone: 2 · 1 h')
      // The right button on a selected row: „Zmień 2 sprawy” (the application's own menu).
      await row('t2').click({ button: 'right', position: { x: 4, y: 4 } })
      const menu = page.getByTestId('context-menu')
      await expect(menu).toContainText('Zmień 2 sprawy')
      await menu.getByTestId('cases-menu-list').click()
      await page.getByTestId('cases-menu-list-today').click()
      await expect(page.getByTestId('group-line-cases')).toContainText('Przeniesiono 2 sprawy')
      await expect.poll(() => records(dataDir).map((r) => [r.id, r.list]).sort()).toEqual([['t1', 'today'], ['t2', 'today'], ['t3', 'inbox']])
      await page.getByTestId('group-line-cases-undo').click()
      await expect.poll(() => records(dataDir).map((r) => [r.id, r.list]).sort()).toEqual([['t1', 'inbox'], ['t2', 'inbox'], ['t3', 'inbox']])
      await expect(page.getByTestId('group-line-cases')).toHaveCount(0)
      // Esc clears the selection.
      await page.keyboard.press('Escape')
      await expect(page.locator('[data-testid="case-row"][data-selected="true"]')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
