// RD-pc14: N15.1–N15.4 – „Zapisz jako szablon…” / „Zapisz jako rutynę…” (D615–D619).
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { templateBlockId } from '../../../../src/shared/engine/createDay'
import { plDayMonth } from '../../../../src/shared/format'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, mondayOf, readJson, shot, tmp, write } from './helpers'

type Version = { blocks: Array<{ id: string; startMin: number; name?: string | null; fixed?: boolean }> }
const versionsOf = (dir: string) => (readJson(join(dir, paths.record('template', 'zwykly')))?.versions ?? {}) as Record<string, Version>
const NO = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))

test('N15.1 + N15.2 – dziś jako szablon od jutra: linia, dzień za 2 dni z tymi blokami, dziś i wczoraj bez zmian; Ctrl+Z cofa (wersja znika, starsze nietknięte)', async () => {
  const dataDir = tmp('n15')
  const { today, dayFile } = seedAwake(dataDir, [
    { id: 'a', categoryId: 'inne', startMin: 18 * 60, durationMin: 60, fixed: false, name: 'Raport' },
    { id: 'b', categoryId: 'inne', startMin: 20 * 60, durationMin: 30, fixed: false, name: 'Trening' },
    { id: 'c', categoryId: 'inne', startMin: 21 * 60, durationMin: 45, fixed: true, name: 'Kolacja stała' }
  ])
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(today), { ...JSON.parse(readFileSync(dayFile, 'utf8')), wakeMin: 6 * 60 })
  const yesterday = addDays(today, -1)
  write(dataDir, paths.day(yesterday), { schema: 1, date: yesterday, dayType: 'zwykly', sessions: NO, blocks: [{ id: 'y', categoryId: 'inne', startMin: 9 * 60, durationMin: 30, fixed: false, name: 'Wczoraj' }] })
  const later = addDays(today, 2)
  write(dataDir, paths.day(later), { schema: 1, date: later, dayType: 'zwykly', sessions: NO })
  const oldVersions = versionsOf(dataDir)
  const todayBefore = readFileSync(dayFile, 'utf8')
  const yBefore = readFileSync(join(dataDir, paths.day(yesterday)), 'utf8')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-menu').click()
      await page.getByTestId('day-save-template').click()
      const dialog = page.getByTestId('save-template')
      await expect(dialog).toBeVisible()
      await expect(page.getByTestId('save-template-which')).toHaveValue('zwykly')
      await expect(page.getByTestId('save-template-going')).toContainText('3 bloki')
      await shot(page, 'N15.1-1-okno')
      await page.getByTestId('save-template-apply').click()
      await expect(dialog).toHaveCount(0)
      const line = page.getByTestId('group-line-today')
      await expect(line).toContainText(`Zapisano 3 bloki w szablonie „Dzień zwykły” od ${plDayMonth(tomorrow)}`)
      await expect(page.getByTestId('group-line-today-undo')).toHaveText('Cofnij')
      await shot(page, 'N15.1-2-linia')
      await expect.poll(() => Object.keys(versionsOf(dataDir)).includes(tomorrow), { timeout: 15_000 }).toBe(true)
      const v = versionsOf(dataDir)
      for (const [from, version] of Object.entries(oldVersions)) expect(v[from]).toEqual(version)
      const made = v[tomorrow]!.blocks.filter((b) => ['Raport', 'Trening', 'Kolacja stała'].includes(b.name ?? ''))
      expect(made.map((b) => [b.name, b.startMin])).toEqual([['Raport', 18 * 60], ['Trening', 20 * 60], ['Kolacja stała', 21 * 60]])
      expect(readFileSync(dayFile, 'utf8')).toBe(todayBefore)
      expect(readFileSync(join(dataDir, paths.day(yesterday)), 'utf8')).toBe(yBefore)
      // The day in 2 days: the same blocks, hours and names.
      await page.getByTestId('day-next').click()
      await page.getByTestId('day-next').click()
      const tiles = made.map((b) => page.getByTestId(`block-${templateBlockId(later, 'zwykly', b.id)}`))
      for (const t of tiles) await expect(t).toBeVisible({ timeout: 30_000 })
      await expect(tiles[0]!).toContainText('18:00')
      await expect(tiles[0]!).toContainText('Raport')
      await expect(tiles[1]!).toContainText('20:00')
      await expect(tiles[1]!).toContainText('Trening')
      await expect(tiles[2]!).toContainText('21:00')
      await expect(tiles[2]!).toContainText('Kolacja stała')
      await tiles[0]!.scrollIntoViewIfNeeded()
      await shot(page, 'N15.1-3-dzien-za-2-dni')
      // Yesterday still has only its own block.
      await page.getByTestId('day-today').click()
      await page.getByTestId('day-prev').click()
      await expect(page.getByTestId('block-y')).toBeVisible({ timeout: 15_000 })
      for (const b of made) await expect(page.getByTestId(`block-${templateBlockId(yesterday, 'zwykly', b.id)}`)).toHaveCount(0)
      // N15.2: Ctrl+Z (the window's undo) instead of the line's „Cofnij”.
      await page.getByTestId('day-today').click()
      await page.locator('body').click({ position: { x: 5, y: 500 } })
      await page.keyboard.press('Control+z')
      await expect.poll(() => Object.keys(versionsOf(dataDir)).includes(tomorrow), { timeout: 15_000 }).toBe(false)
      const back = versionsOf(dataDir)
      expect(back).toEqual(oldVersions)
      await page.getByTestId('day-next').click()
      await page.getByTestId('day-next').click()
      for (const t of tiles) await expect(t).toHaveCount(0, { timeout: 30_000 })
      await shot(page, 'N15.2-1-po-ctrl-z')
      await page.getByTestId('nav-templates').click()
      await shot(page, 'N15.2-2-szablony')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N15.3 – „Tydzień”: Ctrl+klik 3 bloki jednego dnia → „Zapisz jako rutynę…” – nazwa pierwszego, kroki w kolejności startu; bloki bez zmian; dwa dni – pozycja wyłączona z podpowiedzią', async () => {
  const dataDir = tmp('n15-3')
  const { today } = seedAwake(dataDir, [])
  const tue = addDays(mondayOf(today), 8)
  const thu = addDays(tue, 2)
  const blk = (id: string, startMin: number, durationMin: number, name: string) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, name })
  write(dataDir, paths.day(tue), { schema: 1, date: tue, dayType: 'zwykly', sessions: NO, blocks: [blk('w2', 20 * 60, 45, 'Drugi krok'), blk('w1', 19 * 60, 30, 'Pierwszy krok'), blk('w3', 21 * 60, 20, 'Trzeci krok')] })
  write(dataDir, paths.day(thu), { schema: 1, date: thu, dayType: 'zwykly', sessions: NO, blocks: [blk('x1', 19 * 60, 60, 'Czwartek')] })
  const tueBefore = readFileSync(join(dataDir, paths.day(tue)), 'utf8')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await page.getByTestId('week-next').click()
      const b = (d: string, id: string) => page.getByTestId(`week-block-${d}-${id}`)
      await expect(b(tue, 'w2')).toBeVisible({ timeout: 30_000 })
      await b(tue, 'w2').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      // Picked out of order: second, third, first.
      await b(tue, 'w2').click({ modifiers: ['Control'] })
      await b(tue, 'w3').click({ modifiers: ['Control'] })
      await b(tue, 'w1').click({ modifiers: ['Control'] })
      await b(tue, 'w1').click({ button: 'right' })
      await expect(page.getByTestId('block-menu-save-routine')).toBeVisible()
      await page.getByTestId('block-menu-save-routine').click()
      const dialog = page.getByTestId('save-routine')
      await expect(dialog).toBeVisible()
      await expect(page.getByTestId('new-routine-name')).toHaveValue('Pierwszy krok')
      await shot(page, 'N15.3-1-okno-rutyny')
      await page.getByTestId('new-thing-save').click()
      await expect(dialog).toHaveCount(0)
      await expect(page.getByTestId('group-line-week')).toContainText('Zapisano rutynę „Pierwszy krok” · 3 kroki')
      const routineDir = join(dataDir, 'routines')
      const files = () => (existsSync(routineDir) ? readdirSync(routineDir).filter((f) => f.endsWith('.json')) : [])
      await expect.poll(() => files().length, { timeout: 15_000 }).toBe(1)
      const routine = readJson(join(routineDir, files()[0]!))!
      expect((routine.normal as Array<{ name: string; min: number }>).map((s) => [s.name, s.min])).toEqual([
        ['Pierwszy krok', 30],
        ['Drugi krok', 45],
        ['Trzeci krok', 20]
      ])
      expect(readFileSync(join(dataDir, paths.day(tue)), 'utf8')).toBe(tueBefore)
      expect(blocksOf(dataDir, tue).every((x) => x.routine == null)).toBe(true)
      await shot(page, 'N15.3-2-linia')
      // Blocks of two days.
      await page.keyboard.press('Escape')
      await b(tue, 'w1').click({ modifiers: ['Control'] })
      await b(thu, 'x1').click({ modifiers: ['Control'] })
      await b(thu, 'x1').click({ button: 'right' })
      const item = page.getByTestId('block-menu-save-routine')
      await expect(item).toBeVisible()
      await expect(item).toHaveAttribute('aria-disabled', 'true')
      await expect(page.getByTestId('block-menu')).toContainText('Szablon i rutynę zapiszesz z bloków jednego dnia')
      await expect(page.getByTestId('block-menu-save-template')).toHaveAttribute('aria-disabled', 'true')
      await shot(page, 'N15.3-3-dwa-dni-wylaczone')
      await item.click({ force: true })
      await expect(page.getByTestId('save-routine')).toHaveCount(0)
      expect(files().length).toBe(1)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N15.4 – dzień z pobudką o godzinę później jako szablon: w przyszłym dniu z pobudką szablonu poranny blok o godzinę wcześniej, stały bez zmian', async () => {
  const dataDir = tmp('n15-4')
  const { today, dayFile } = seedAwake(dataDir, [
    // Before the first fixed block of the template – its London session entry at 08:00 (winter) bounds the morning.
    { id: 'm', categoryId: 'inne', startMin: 7 * 60 + 15, durationMin: 30, fixed: false, name: 'Poranny' },
    { id: 'f', categoryId: 'inne', startMin: 13 * 60, durationMin: 60, fixed: true, name: 'Stały' }
  ])
  const tomorrow = addDays(today, 1)
  // Today woken at 07:00 – an hour after the template's 06:00.
  write(dataDir, paths.day(today), { ...JSON.parse(readFileSync(dayFile, 'utf8')), wakeMin: 7 * 60 })
  const later = addDays(today, 2)
  write(dataDir, paths.day(later), { schema: 1, date: later, dayType: 'zwykly', sessions: NO })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-m')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-menu').click()
      await page.getByTestId('day-save-template').click()
      await expect(page.getByTestId('save-template')).toBeVisible()
      await shot(page, 'N15.4-1-okno')
      await page.getByTestId('save-template-apply').click()
      await expect.poll(() => Object.keys(versionsOf(dataDir)).includes(tomorrow), { timeout: 15_000 }).toBe(true)
      const made = versionsOf(dataDir)[tomorrow]!.blocks
      const by = (n: string) => made.find((x) => x.name === n)!
      expect([by('Poranny').startMin, by('Stały').startMin]).toEqual([6 * 60 + 15, 13 * 60])
      await page.getByTestId('day-next').click()
      await page.getByTestId('day-next').click()
      const m = page.getByTestId(`block-${templateBlockId(later, 'zwykly', by('Poranny').id)}`)
      const f = page.getByTestId(`block-${templateBlockId(later, 'zwykly', by('Stały').id)}`)
      await expect(m).toBeVisible({ timeout: 30_000 })
      await expect(m).toContainText('06:15')
      await expect(f).toContainText('13:00')
      await m.scrollIntoViewIfNeeded()
      await shot(page, 'N15.4-2-przyszly-dzien')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
