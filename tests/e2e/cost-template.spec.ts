/**
 * D640 in the app: the window of a tile's cost on a block of the day's template in „Dziś” has „Zapisz na stałe w szablonie „X”” (D649). A click writes the cost the day has
 * to the template's block in the version in force – in place, from today (`costsFrom`: the days before keep the cost they had), with „Cofnij” in the toast
 * (the template's file as before the click). And the window's buttons wrap inside it (1.38.1): „Jak podkategoria (−100·−100·−100·−100)” and a long
 * name of a template never stand past its edge. Runs at any hour but 02:00–03:00 (the block at 02:00 of the night after, as `cost-routine.spec.ts`).
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { templateBlockId } from '../../src/shared/engine/createDay'
import { rdFrom } from '../../src/shared/model/rd'
import { DEFAULT_SETTINGS, settingsOn } from '../../src/shared/model/settings'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

const NAME = 'Dzień zwykły z bardzo długą nazwą szablonu na próbę ramki'

test('„Zapisz na stałe w szablonie” (D640, D649): koszt bloku idzie do wersji szablonu od dziś, „Cofnij” przywraca plik; przyciski okienka mieszczą się w nim', async () => {
  // The block stands at 02:00–03:00 of the night after (Polish time): in that hour it is not the one the test means – skipped (as the heading says).
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', hourCycle: 'h23' }).format(new Date()))
  test.skip(hour === 2, 'blok o 02:00 nocy po – w tej godzinie trwa')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cost-template-'))
  // The subcategory's cost of three digits: the longest „Jak podkategoria (…)”.
  const analiza = { ...DEFAULT_SETTINGS.categories.analiza!, costs: { head: -100, emotions: -100, senses: -100, body: -100 } }
  const { today } = seedAwake(dataDir, [], { categories: { ...DEFAULT_SETTINGS.categories, analiza } })
  // The ordinary template as the wizard wrote it, with one block of its own cost at 02:00 of the night after.
  const file = join(dataDir, 'templates', 'zwykly.json')
  const seeded = JSON.parse(readFileSync(file, 'utf8')) as { name: string; versions: Record<string, { blocks: unknown[] }> }
  const from = Object.keys(seeded.versions).sort()[0]!
  seeded.name = NAME
  seeded.versions[from]!.blocks.push({ id: 'tb', categoryId: 'analiza', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'template', costs: { head: 4, emotions: 0, senses: 1, body: 0 } })
  writeFileSync(file, JSON.stringify(seeded, null, 2))
  const blockOf = () => (JSON.parse(readFileSync(file, 'utf8')) as { versions: Record<string, { blocks: Array<{ id: string; costs?: unknown; costsFrom?: unknown }> }> }).versions[from]!.blocks.find((b) => b.id === 'tb')!
  const id = templateBlockId(today, 'zwykly', 'tb')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId(`block-${id}-cost`)).toHaveText('4 · 0 · 1 · 0', { timeout: 30_000 })
      // The tile at the end of the axis: scrolled to first and the scroll's own event let go – a scroll of the page closes the window (D501), and the
      // one Playwright makes before a click comes after the click.
      await page.getByTestId(`block-${id}-cost`).scrollIntoViewIfNeeded()
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
      await page.getByTestId(`block-${id}-cost`).click()
      await expect(page.getByTestId('cost-pop')).toBeVisible()
      await expect(page.getByTestId('cost-pop-reset')).toHaveText('Jak podkategoria (−100·−100·−100·−100)')
      await expect(page.getByTestId('cost-pop-source')).toHaveText(`Zapisz na stałe w szablonie „${NAME}”`)
      // The template has this cost already: nothing to do.
      await expect(page.getByTestId('cost-pop-source')).toBeDisabled()
      // 1.38.1: both buttons wrap inside the window – nothing past its edge, no text cut.
      const fits = await page.evaluate(() => {
        const pop = document.querySelector('[data-testid="cost-pop"]')!.getBoundingClientRect()
        return ['cost-pop-reset', 'cost-pop-source'].map((testId) => {
          const el = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!
          const r = el.getBoundingClientRect()
          return { testId, inside: r.left >= pop.left - 0.5 && r.right <= pop.right + 0.5, whole: el.scrollWidth <= el.clientWidth + 1 }
        })
      })
      expect(fits).toEqual([
        { testId: 'cost-pop-reset', inside: true, whole: true },
        { testId: 'cost-pop-source', inside: true, whole: true }
      ])
      await page.getByTestId('cost-pop-head-plus').click()
      await expect(page.getByTestId('cost-pop-source')).toBeEnabled({ timeout: 15_000 })
      await page.getByTestId('cost-pop-source').click()
      // In place – the same version, the days before today at the cost they had.
      await expect.poll(blockOf, { timeout: 15_000 }).toMatchObject({ costs: { head: 5, emotions: 0, senses: 1, body: 0 }, costsFrom: { steps: [{ until: today, costs: { head: 4, emotions: 0, senses: 1, body: 0 } }], after: { head: 5, emotions: 0, senses: 1, body: 0 } } })
      expect(Object.keys((JSON.parse(readFileSync(file, 'utf8')) as { versions: object }).versions)).toEqual(Object.keys(seeded.versions))
      await expect(page.getByTestId('cost-pop-source')).toBeDisabled({ timeout: 15_000 })
      // „Cofnij”: the template's file as before the click – no cost from a date.
      const toast = page.getByRole('status').filter({ hasText: `Zapisano koszt na stałe w szablonie „${NAME}” od dziś` })
      await toast.getByTestId('toast-action').click()
      await expect.poll(blockOf, { timeout: 15_000 }).toMatchObject({ costs: { head: 4, emotions: 0, senses: 1, body: 0 } })
      expect(blockOf()).not.toHaveProperty('costsFrom')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

/** The hour of the block (02:00–03:00 of the night after, Polish time): the tests skip it. */
const blockHour = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', hourCycle: 'h23' }).format(new Date())) === 2

test('„Zapisz na stałe w podkategorii” (D649): własny koszt bloku idzie do ustawień od dziś, „Cofnij” przywraca koszt sprzed', async () => {
  test.skip(blockHour(), 'blok o 02:00 nocy po – w tej godzinie trwa')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cost-source-'))
  const { today } = seedAwake(dataDir, [{ id: 'own', categoryId: 'analiza', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user', costs: { head: 4, emotions: 0, senses: 1, body: 0 } }])
  const name = rdFrom(undefined).categories.analiza!.name
  const analizaNow = () => settingsOn(rdFrom(JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8'))).settings, today, Date.now()).categories.analiza!.costs
  const before = analizaNow()
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('block-own-cost')).toHaveText('4 · 0 · 1 · 0', { timeout: 30_000 })
      await page.getByTestId('block-own-cost').scrollIntoViewIfNeeded()
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
      await page.getByTestId('block-own-cost').click()
      await expect(page.getByTestId('cost-pop-source')).toHaveText(`Zapisz na stałe w podkategorii „${name}”`)
      await expect(page.getByTestId('cost-pop-source')).toHaveAttribute('data-source', 'category')
      await page.getByTestId('cost-pop-source').click()
      await expect.poll(analizaNow, { timeout: 15_000 }).toEqual({ head: 4, emotions: 0, senses: 1, body: 0 })
      await expect(page.getByTestId('cost-pop-source')).toBeDisabled({ timeout: 15_000 })
      await page.getByRole('status').filter({ hasText: `Zapisano na stałe w podkategorii „${name}” od dziś` }).getByTestId('toast-action').click()
      await expect.poll(analizaNow, { timeout: 15_000 }).toEqual(before)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Zapisz długość na stałe w szablonie” (D649): długość bloku szablonu z panelu idzie do wersji od dziś (próg), „Cofnij” przywraca plik', async () => {
  test.skip(blockHour(), 'blok o 02:00 nocy po – w tej godzinie trwa')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-length-source-'))
  const { today } = seedAwake(dataDir, [])
  const file = join(dataDir, 'templates', 'zwykly.json')
  const seeded = JSON.parse(readFileSync(file, 'utf8')) as { name: string; versions: Record<string, { blocks: unknown[] }> }
  const from = Object.keys(seeded.versions).sort()[0]!
  seeded.versions[from]!.blocks.push({ id: 'tb', categoryId: 'analiza', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'template' })
  writeFileSync(file, JSON.stringify(seeded, null, 2))
  const blockOf = () => (JSON.parse(readFileSync(file, 'utf8')) as { versions: Record<string, { blocks: Array<{ id: string; durationMin?: number; durationFrom?: unknown }> }> }).versions[from]!.blocks.find((b) => b.id === 'tb')!
  const id = templateBlockId(today, 'zwykly', 'tb')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId(`block-${id}`)).toBeVisible({ timeout: 30_000 })
      await page.getByTestId(`block-${id}`).click({ position: { x: 20, y: 16 } })
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(page.getByTestId('block-length-source')).toHaveCount(0)
      await page.getByTestId('block-duration').fill('45')
      await page.getByTestId('block-duration').press('Enter')
      await expect(page.getByTestId('block-length-source')).toHaveText(`Zapisz długość na stałe w szablonie „${seeded.name}”`, { timeout: 15_000 })
      // D649 przegląd 1: a length typed and left by the click itself (no Enter) – the template gets it, not the one saved before (45).
      await page.getByTestId('block-duration').fill('30')
      await page.getByTestId('block-length-source').click()
      await expect.poll(blockOf, { timeout: 15_000 }).toMatchObject({ durationMin: 30, durationFrom: { steps: [{ until: today, durationMin: 60 }], after: 30 } })
      await expect(page.getByTestId('block-length-source')).toHaveCount(0, { timeout: 15_000 })
      await page.getByRole('status').filter({ hasText: `Zapisano długość na stałe w szablonie „${seeded.name}” od dziś` }).getByTestId('toast-action').click()
      await expect.poll(blockOf, { timeout: 15_000 }).toMatchObject({ durationMin: 60 })
      expect(blockOf()).not.toHaveProperty('durationFrom')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

