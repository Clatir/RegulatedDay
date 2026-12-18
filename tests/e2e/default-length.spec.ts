/**
 * D662, D663 in the app: „Długość domyślna” of a subcategory set in Ustawienia → Kategorie (from today) gives a new block whose subcategory is picked in the
 * panel its length; „Zapisz długość na stałe w podkategorii” of the panel sets it (with „Cofnij”); „Zapisz długość na stałe w rutynie” spreads the length on the
 * routine's steps proportionally. The blocks stand at 02:00 of the night after (as `cost-template.spec.ts`): the tests of those blocks run with the app's clock at
 * 15:00 of the logical day (ZT1), ahead of them whatever the hour CI runs at.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { dayFileFrom } from '../../src/shared/model/plan'
import { rdFrom } from '../../src/shared/model/rd'
import { addDays } from '../../src/shared/time/zone'
import { settingsOn } from '../../src/shared/model/settings'
import { clockFrom, runDayAt } from '../helpers/testClock'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

const analizaNow = (dataDir: string, today: string, now = Date.now()) =>
  settingsOn(rdFrom(JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8'))).settings, today, now).categories.analiza!.defaultMin

test('„Długość domyślna” (D662): ustawiona w Kategoriach od dziś – nowy blok z wybraną podkategorią dostaje ją w panelu', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-default-length-'))
  const { today } = seedAwake(dataDir, [])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      const row = page.locator('[data-testid="category-row"][data-category="analiza"]')
      await row.getByTestId('category-default-length').fill('90')
      await row.getByTestId('category-default-length').press('Enter')
      await expect.poll(() => analizaNow(dataDir, today), { timeout: 15_000 }).toBe(90)
      await expect(row.getByTestId('category-default-length')).toHaveValue('1 h 30 min')
      // „Dziś”: a new block (Ctrl+N) – „Inne obowiązki” of 60 min; „Analiza” picked – its 90 min.
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('today')).toBeVisible()
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h')
      await page.getByTestId('block-category').selectOption('analiza')
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h 30 min', { timeout: 15_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('nowy blok z ostatnią podkategorią (D1077): po zapisie bloku „Analiza” Ctrl+N, „+ Blok” i klik w oś „Dziś” zaczynają od niej i jej długości domyślnej; zakres przeciągnięty zachowuje swoją długość', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-new-last-category-'))
  const { today } = seedAwake(dataDir, [], { categories: { ...DEFAULT_SETTINGS.categories, analiza: { ...DEFAULT_SETTINGS.categories.analiza!, defaultMin: 45 } } })
  const tomorrow = addDays(today, 1)
  const blocks = () => {
    try {
      return dayFileFrom(JSON.parse(readFileSync(join(dataDir, paths.day(tomorrow)), 'utf8')), tomorrow).blocks.map((b) => [b.name, b.categoryId, b.durationMin])
    } catch {
      return []
    }
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      // Tomorrow: an empty plan (no exchange, no push).
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('day-title')).not.toContainText('Dziś')
      // Before any block was added: „Inne obowiązki”, an hour.
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('block-category')).toHaveValue('inne')
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h')
      // A block of „Analiza” added (its name committed saves it) – the subcategory is used.
      await page.getByTestId('block-category').selectOption('analiza')
      await page.getByTestId('block-name').fill('Pierwszy')
      await page.getByTestId('block-name').press('Enter')
      await expect.poll(blocks, { timeout: 15_000 }).toEqual([['Pierwszy', 'analiza', 45]])
      await page.keyboard.press('Escape')
      // The next new block (Ctrl+N): „Analiza” with its default length – as the small window of „Tydzień”.
      await page.getByTestId('day-title').click()
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('block-category')).toHaveValue('analiza')
      await expect(page.getByTestId('block-duration')).toHaveValue('45 min')
      // „+ Blok” of the button of the day: the same.
      await page.getByTestId('day-title').click()
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('block-category')).toHaveValue('analiza')
      await expect(page.getByTestId('block-duration')).toHaveValue('45 min')
      // A range dragged over the axis: the subcategory used last, the length of the range (an hour).
      await page.getByTestId('day-title').click()
      const hours = page.getByTestId('timeline-hours')
      await hours.scrollIntoViewIfNeeded()
      const box = (await hours.boundingBox())!
      const x = box.x + box.width / 2
      const bands = await page.getByTestId('energy-bands').boundingBox({ timeout: 1000 }).catch(() => null)
      const top = Math.max(box.y, bands ? bands.y + bands.height : 0, 0) + 10
      const y = top + (Math.min(box.y + box.height, page.viewportSize()!.height) - 90 - top) / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x, y + 20, { steps: 4 })
      await page.mouse.move(x, y + 66, { steps: 4 })
      await page.mouse.up()
      await expect(page.getByTestId('block-category')).toHaveValue('analiza')
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('zakres przeciągnięty (D662, przegląd 3): po pierwszym zapisie (nazwa + Enter) długość dalej Twoja – podkategoria z domyślną 30 min nie rusza 60 min', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-length-ranged-'))
  const { today } = seedAwake(dataDir, [], { categories: { ...DEFAULT_SETTINGS.categories, analiza: { ...DEFAULT_SETTINGS.categories.analiza!, defaultMin: 30 } } })
  const tomorrow = addDays(today, 1)
  const blocks = () => {
    try {
      return dayFileFrom(JSON.parse(readFileSync(join(dataDir, paths.day(tomorrow)), 'utf8')), tomorrow).blocks.map((b) => [b.name, b.categoryId, b.durationMin])
    } catch {
      return []
    }
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      // Tomorrow: an empty plan (no exchange, no push).
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('day-title')).not.toContainText('Dziś')
      // A drag of an hour (66 px) over the axis.
      const hours = page.getByTestId('timeline-hours')
      await hours.scrollIntoViewIfNeeded()
      const box = (await hours.boundingBox())!
      const x = box.x + box.width / 2
      // Under the bands B+, which stick at the top of the day (T5717).
      const bands = await page.getByTestId('energy-bands').boundingBox({ timeout: 1000 }).catch(() => null)
      const top = Math.max(box.y, bands ? bands.y + bands.height : 0, 0) + 10
      const y = top + (Math.min(box.y + box.height, page.viewportSize()!.height) - 90 - top) / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x, y + 20, { steps: 4 })
      await page.mouse.move(x, y + 66, { steps: 4 })
      await page.mouse.up()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h')
      // Its first save: the name and Enter.
      await page.getByTestId('block-name').fill('Zakres')
      await page.getByTestId('block-name').press('Enter')
      await expect.poll(blocks, { timeout: 15_000 }).toEqual([['Zakres', 'inne', 60]])
      await page.getByTestId('block-category').selectOption('analiza')
      await expect.poll(blocks, { timeout: 15_000 }).toEqual([['Zakres', 'analiza', 60]])
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Zapisz długość na stałe w podkategorii” (D662): długość bloku z panelu jako domyślna od dziś, „Cofnij” ją zdejmuje', async () => {
  const at = runDayAt()
  const appNow = clockFrom(at)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-length-category-'))
  const { today } = seedAwake(dataDir, [{ id: 'k', categoryId: 'analiza', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('block-k')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-k').click({ position: { x: 20, y: 16 } })
      await expect(page.getByTestId('block-editor')).toBeVisible()
      const button = page.getByTestId('block-length-source')
      await expect(button).toHaveText('Zapisz długość na stałe w podkategorii „Analiza”')
      await expect(button).toHaveAttribute('data-source', 'category')
      await page.getByTestId('block-duration').fill('45')
      await page.getByTestId('block-duration').press('Enter')
      await button.click()
      await expect.poll(() => analizaNow(dataDir, today, appNow()), { timeout: 15_000 }).toBe(45)
      // The subcategory gives this length now: no button.
      await expect(button).toHaveCount(0, { timeout: 15_000 })
      await page.getByRole('status').filter({ hasText: 'Zapisano długość 45 min na stałe w podkategorii „Analiza” od dziś' }).getByTestId('toast-action').click()
      await expect.poll(() => analizaNow(dataDir, today, appNow()), { timeout: 15_000 }).toBeUndefined()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Zapisz długość na stałe w rutynie” (D663): kroki rutyny proporcjonalnie do długości bloku, „Cofnij” przywraca kroki', async () => {
  const at = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-length-routine-'))
  seedAwake(dataDir, [{ id: 'rut', categoryId: 'rutyny', startMin: 26 * 60, durationMin: 30, fixed: false, origin: 'user', routine: 'poranek' }], { at })
  mkdirSync(join(dataDir, 'routines'), { recursive: true })
  const file = join(dataDir, 'routines', 'poranek.json')
  writeFileSync(file, JSON.stringify({ schema: 1, id: 'poranek', name: 'Poranek', archived: false, normal: [{ id: 'a', name: 'Prysznic', min: 10 }, { id: 'b', name: 'Śniadanie', min: 20 }], worse: [] }))
  const mins = () => (JSON.parse(readFileSync(file, 'utf8')) as { normal: Array<{ min: number }> }).normal.map((s) => s.min)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('block-rut')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-rut').click({ position: { x: 20, y: 16 } })
      await expect(page.getByTestId('block-editor')).toBeVisible()
      // The block lasts as the routine (30 min): nothing to write.
      await expect(page.getByTestId('block-length-source')).toHaveCount(0)
      await page.getByTestId('block-duration').fill('45')
      await page.getByTestId('block-duration').press('Enter')
      const button = page.getByTestId('block-length-source')
      await expect(button).toHaveText('Zapisz długość na stałe w rutynie „Poranek”', { timeout: 15_000 })
      await button.click()
      await expect.poll(mins, { timeout: 15_000 }).toEqual([15, 30])
      await page.getByRole('status').filter({ hasText: 'Zapisano długość 45 min na stałe w rutynie „Poranek” – kroki proporcjonalnie' }).getByTestId('toast-action').click()
      await expect.poll(mins, { timeout: 15_000 }).toEqual([10, 20])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
