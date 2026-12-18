/**
 * Paczka „Zakończ o…”, przeciąganie minionych, kopiowanie (1.42.0, D700, D706, D707):
 * - „Zakończ o…” w panelu biegnącego bloku – pole godziny (od startu do teraz), blok zrobiony z tym końcem (`block.end` z regułą `endAt`), linia
 *   „Zakończono o HH:MM · Cofnij” nad osią; „Cofnij” – `undo` tego końca.
 * - skończony blok przeciągnięty w przyszłość: przenosi się, jego przebieg znika z dnia (`undo` każdego zdarzenia przebiegu), linia „Przeniesiono: … ·
 *   przebieg zdjęty z dnia · Cofnij”; „Cofnij” – przebieg wraca (✓ na kafelku) i plan wraca.
 * - Ctrl+C dwóch zaznaczonych bloków dziś, Ctrl+V na jutro: kopie w te same godziny, oryginały zostają, linia „Wklejono 2 bloki · Cofnij”.
 */
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { dayFileFrom } from '../../src/shared/model/plan'
import { logicalDayOf, logicalMinuteOf } from '../../src/shared/time/day'
import { addDays } from '../../src/shared/time/zone'
import { runDayAt } from '../helpers/testClock'
import { launch, logicalToday, openBlock, withMainLog } from './app'
import { seedAwake } from './seedAwake'

type Logged = { id: string; k: string; block?: string; target?: string; reason?: string; rule?: string; at?: number }
/** A day's events of every computer's file, in the order written. */
function logged(dataDir: string, day: string): Logged[] {
  const dir = join(dataDir, 'log', day.slice(0, 4), day)
  let names: string[] = []
  try {
    names = readdirSync(dir).filter((n) => n.endsWith('.jsonl'))
  } catch {
    return []
  }
  return names.flatMap((n) =>
    readFileSync(join(dir, n), 'utf8')
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l) as Logged)
  )
}
const blocksOf = (dataDir: string, date: string) => {
  try {
    return dayFileFrom(JSON.parse(readFileSync(join(dataDir, paths.day(date)), 'utf8')) as Record<string, unknown>, date).blocks
  } catch {
    return []
  }
}
const clockOf = (at: number) => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)

test('„Zakończ o…” w panelu (D700, D706): koniec o wybranej godzinie, linia „Zakończono o HH:MM · Cofnij”, „Cofnij” – undo końca', async () => {
  // The app's clock at 15:00 of the logical day (ZT1): the day does not end during the test, whatever the hour CI runs at.
  const now = runDayAt()
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-end-at-'))
  const { today } = seedAwake(dataDir, [{ id: 'run', categoryId: 'inne', startMin: Math.floor(nowMin / 5) * 5, durationMin: 60, fixed: false, origin: 'user', name: 'Pisanie' }], { at: now })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-run')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-run'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-end-at')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('block-end-at').click()
      const field = page.getByTestId('block-end-at-field')
      // Before the start – said, nothing written.
      await field.fill('4:00')
      await page.getByTestId('block-end-at-ok').click()
      await expect(page.getByTestId('block-end-at-why')).toContainText('Wpisz godzinę od ')
      // The start's minute as the field says it (the range is from it to now – the minute of the start rounded as the axis has it).
      const said = (await page.getByTestId('block-end-at-why').textContent()) ?? ''
      const hhmm = /od (\d{2}:\d{2}) do/.exec(said)![1]!
      const start = logged(dataDir, today).find((e) => e.k === 'block.start' && e.block === 'run')!
      expect([clockOf(start.at!), clockOf(start.at! + 60_000)]).toContain(hhmm)
      await field.fill(hhmm)
      await field.press('Enter')
      await expect.poll(() => logged(dataDir, today).filter((e) => e.k === 'block.end' && e.block === 'run').map((e) => e.rule), { timeout: 15_000 }).toEqual(['endAt'])
      await expect(page.getByTestId('group-line-today')).toContainText(`Zakończono o ${hhmm}`)
      await expect(page.getByTestId('block-run').getByTestId('block-finished')).toBeVisible({ timeout: 15_000 })
      const end = logged(dataDir, today).find((e) => e.k === 'block.end' && e.block === 'run')!
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => logged(dataDir, today).some((e) => e.k === 'undo' && e.target === end.id), { timeout: 15_000 }).toBe(true)
      await expect(page.getByTestId('block-run').getByTestId('block-finished')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('skończony blok przeciągnięty w przyszłość (D706): przenosi się, przebieg znika z dnia; „Cofnij” – przebieg i plan wracają', async () => {
  // The app's clock at 15:00 of the logical day (ZT1): room for a move of 2 h before 04:00, whatever the hour CI runs at.
  const now = runDayAt()
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-move-ahead-'))
  const from = Math.floor(nowMin / 5) * 5
  const { today } = seedAwake(dataDir, [{ id: 'done', categoryId: 'inne', startMin: from, durationMin: 30, fixed: false, origin: 'user', name: 'Pisanie' }], { at: now })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      const tile = page.getByTestId('block-done')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await openBlock(tile)
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-finish')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('block-finish').click()
      await expect(tile.getByTestId('block-finished')).toBeVisible({ timeout: 15_000 })
      // D706: the block over drags (to now or later).
      await expect(tile).toHaveAttribute('data-movable', 'true')
      const run = logged(dataDir, today).filter((e) => e.block === 'done' && (e.k === 'block.start' || e.k === 'block.end')).map((e) => e.id)
      expect(run).toHaveLength(2)
      await page.keyboard.press('Escape')
      await tile.evaluate((el) => el.scrollIntoView({ block: 'start' }))
      const box = (await tile.boundingBox())!
      const x = box.x + box.width / 2
      const y = box.y + Math.min(8, box.height / 2)
      // Two hours down (1.1 px a minute).
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x, y + 30, { steps: 3 })
      await page.mouse.move(x, y + 132, { steps: 6 })
      await page.mouse.up()
      await expect.poll(() => logged(dataDir, today).filter((e) => e.k === 'undo' && e.reason === 'unrun').map((e) => e.target).sort(), { timeout: 15_000 }).toEqual([...run].sort())
      const moved = blocksOf(dataDir, today).find((b) => b.id === 'done')!.startMin!
      expect(moved).toBeGreaterThan(from + 60)
      await expect(page.getByTestId('group-line-today')).toContainText('Przeniesiono: Pisanie · przebieg zdjęty z dnia')
      await expect(tile.getByTestId('block-finished')).toHaveCount(0)
      // „Cofnij”: the run back (✓ on the tile), the plan back.
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => blocksOf(dataDir, today).find((b) => b.id === 'done')!.startMin, { timeout: 15_000 }).toBe(from)
      const undos = logged(dataDir, today).filter((e) => e.k === 'undo' && e.reason === 'unrun').map((e) => e.id)
      await expect.poll(() => logged(dataDir, today).filter((e) => e.k === 'undo' && undos.includes(e.target ?? '')).length, { timeout: 15_000 }).toBe(undos.length)
      await expect(tile.getByTestId('block-finished')).toBeVisible({ timeout: 15_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Ctrl+C dwóch bloków, Ctrl+V na jutro (D707): kopie w te same godziny, oryginały zostają, linia „Wklejono 2 bloki · Cofnij”', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-paste-'))
  // Today's evening (after any session): two blocks to copy; tomorrow – nothing at those hours.
  const { today } = seedAwake(dataDir, [
    { id: 'p', categoryId: 'inne', startMin: 19 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Pisanie', note: 'notatka' },
    { id: 'q', categoryId: 'inne', startMin: 20 * 60, durationMin: 45, fixed: false, origin: 'user', name: 'Czytanie' }
  ])
  const tomorrow = addDays(today, 1)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      const tile = (id: string) => page.getByTestId(`block-${id}`)
      await expect(tile('q')).toBeVisible({ timeout: 30_000 })
      await tile('p').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile('p').click({ modifiers: ['Control'], position: { x: 10, y: 8 } })
      await tile('q').click({ modifiers: ['Control'], position: { x: 10, y: 8 } })
      await expect(page.locator('[data-testid^="block-"][data-marked="true"]')).toHaveCount(2)
      await page.keyboard.press('Control+KeyC')
      await expect(page.getByText('Skopiowano do schowka: 2 bloki')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('timeline')).toBeVisible({ timeout: 15_000 })
      // T5228: tomorrow is on the screen (today's tiles gone) before the key – pressed within milliseconds of the click, Ctrl+V met the page still
      // switching and pasted nothing (1 run in 10; the axis is visible on both days, so it told nothing).
      await expect(tile('p')).toHaveCount(0)
      await page.keyboard.press('Control+KeyV')
      await expect.poll(() => blocksOf(dataDir, tomorrow).map((b) => [b.startMin, b.durationMin, b.name]).sort(), { timeout: 15_000 }).toEqual([
        [19 * 60, 30, 'Pisanie'],
        [20 * 60, 45, 'Czytanie']
      ])
      expect(blocksOf(dataDir, tomorrow).some((b) => b.id === 'p' || b.id === 'q')).toBe(false)
      expect(blocksOf(dataDir, tomorrow).find((b) => b.name === 'Pisanie')!.note).toBe('notatka')
      expect(blocksOf(dataDir, today).map((b) => b.id).sort()).toEqual(['p', 'q'])
      await expect(page.getByTestId('group-line-today')).toContainText('Wklejono 2 bloki')
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => blocksOf(dataDir, tomorrow).length, { timeout: 15_000 }).toBe(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
