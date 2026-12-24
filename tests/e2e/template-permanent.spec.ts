/**
 * „Na stałe w szablonie” (D1119) in the app: the hour of a template's block changed on the day – one more click in its panel writes it to the template from
 * today (the button says the template and the date), „Cofnij” of the toast brings the file back; a block of yours – in the template from tomorrow, from the
 * panel; a template's block called off for good from the menu of the right button – off the day and out of the template, the block „po bloku” of it stays at
 * its hour, one „Cofnij” brings both back; „Tydzień” has the same entries. The app's clock at 15:00 of the logical day (ZT1). `RD_SHOTS=<folder>` saves the
 * panel and the menu in both themes.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { templateBlockId } from '../../src/shared/engine/createDay'
import { plDayMonth } from '../../src/shared/format'
import { addDays } from '../../src/shared/time/zone'
import { runDayAt } from '../helpers/testClock'
import { launch, openBlock, withMainLog } from './app'
import { seedAwake } from './seedAwake'

const SHOTS = process.env.RD_SHOTS
const NAME = 'Dzień zwykły'
const H = 60

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate((t) => window.rd.setPrefs({ theme: t }), theme)
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await page.screenshot({ path: join(SHOTS, `${name}-${theme}.png`), animations: 'disabled' })
  }
}

type FileBlock = { id: string; startMin: number | null; anchor?: string | null; placeFrom?: { steps: Array<{ until: string }> }; since?: string; until?: string; name?: string }

/** A day made by the template „Dzień zwykły” with „Spacer” at 18:00 and „Herbata” after it, and „Czytanie” of the day alone at 21:00. */
function seed(at: number) {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-permanent-'))
  const { today, dayFile } = seedAwake(dataDir, [{ id: 'mine', name: 'Czytanie', categoryId: 'inne', startMin: 21 * H, durationMin: 45, fixed: false, origin: 'user' }], { at })
  const file = join(dataDir, 'templates', 'zwykly.json')
  const tpl = JSON.parse(readFileSync(file, 'utf8')) as { name: string; versions: Record<string, { blocks: unknown[] }> }
  const from = Object.keys(tpl.versions).sort()[0]!
  tpl.name = NAME
  tpl.versions[from]!.blocks.push(
    { id: 'spacer', name: 'Spacer', categoryId: 'inne', startMin: 18 * H, durationMin: 60, fixed: false, origin: 'template' },
    { id: 'herbata', name: 'Herbata', categoryId: 'inne', startMin: null, anchor: 'spacer', durationMin: 45, fixed: false, origin: 'template' }
  )
  writeFileSync(file, JSON.stringify(tpl, null, 2))
  const blocks = () => (JSON.parse(readFileSync(file, 'utf8')) as { versions: Record<string, { blocks: FileBlock[] }> }).versions[from]!.blocks
  return { dataDir, today, dayFile, blocks, blockOf: (id: string) => blocks().find((b) => b.id === id), idOf: (id: string) => templateBlockId(today, 'zwykly', id) }
}
const undoOf = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text }).getByTestId('toast-action')

test('panel (D1119): zmieniona godzina jednym klikiem w szablonie od dziś, Twój blok – od jutra; „Cofnij” oddaje szablon', async () => {
  const at = runDayAt()
  const { dataDir, today, blocks, blockOf, idOf } = seed(at)
  const tomorrow = plDayMonth(addDays(today, 1))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      const tile = page.getByTestId(`block-${idOf('spacer')}`)
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await openBlock(tile)
      await expect(page.getByTestId('block-editor')).toBeVisible()
      // The template's own hour: nothing to keep; the block can be called off for good.
      await expect(page.getByTestId('block-permanent-hour')).toHaveCount(0)
      await expect(page.getByTestId('block-permanent-cancel')).toHaveText(`Odwołaj na stałe w szablonie „${NAME}” od dziś`)
      if (SHOTS) {
        await page.getByTestId('block-permanent-cancel').scrollIntoViewIfNeeded()
        await shot(page, 'panel-odwolaj')
      }
      await page.getByTestId('block-start').fill('19:00')
      await page.getByTestId('block-start').press('Enter')
      const hour = page.getByTestId('block-permanent-hour')
      await expect(hour).toHaveText(`Zapisz godzinę na stałe w szablonie „${NAME}” od dziś`, { timeout: 15_000 })
      await shot(page, 'panel-godzina')
      // An hour typed and left by the click itself – the template gets it, not the one saved before.
      await page.getByTestId('block-start').fill('19:30')
      await hour.click()
      await expect.poll(() => blockOf('spacer'), { timeout: 15_000 }).toMatchObject({ startMin: 19 * H + 30, placeFrom: { steps: [{ until: today }] } })
      await expect(hour).toHaveCount(0, { timeout: 15_000 })
      await undoOf(page, `Zapisano godzinę na stałe w szablonie „${NAME}” od dziś`).click()
      await expect.poll(() => blockOf('spacer')?.startMin, { timeout: 15_000 }).toBe(18 * H)
      expect(blockOf('spacer')).not.toHaveProperty('placeFrom')
      // The day keeps its own hour: the button is back.
      await expect(hour).toBeVisible({ timeout: 15_000 })

      // „Czytanie” is of this day alone: into the template from tomorrow.
      await openBlock(page.getByTestId('block-mine'))
      await expect(page.getByTestId('block-permanent-cancel')).toHaveCount(0)
      const add = page.getByTestId('block-permanent-add')
      await expect(add).toHaveText(`Zapisz blok na stałe w szablonie „${NAME}” od ${tomorrow}`)
      await add.scrollIntoViewIfNeeded()
      await shot(page, 'panel-nowy-blok')
      const before = blocks().length
      await add.click()
      await expect.poll(() => blocks().find((b) => b.name === 'Czytanie'), { timeout: 15_000 }).toMatchObject({ startMin: 21 * H, since: addDays(today, 1) })
      await expect(add).toHaveCount(0, { timeout: 15_000 })
      await undoOf(page, `Zapisano blok na stałe w szablonie „${NAME}” od ${tomorrow}`).click()
      await expect.poll(() => blocks().length, { timeout: 15_000 }).toBe(before)
      await expect(add).toBeVisible({ timeout: 15_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('menu prawego przycisku (D1119): odwołanie na stałe zdejmuje blok z dnia i z szablonu, „po bloku” zostaje z godziną; „Cofnij” oddaje oba; „Tydzień” ma te same pozycje', async () => {
  const at = runDayAt()
  const { dataDir, today, dayFile, blocks, blockOf, idOf } = seed(at)
  const cancelled = () => Object.keys((JSON.parse(readFileSync(dayFile, 'utf8')) as { cancelled?: object }).cancelled ?? {})
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      const spacer = page.getByTestId(`block-${idOf('spacer')}`)
      const herbata = page.getByTestId(`block-${idOf('herbata')}`)
      await expect(spacer).toBeVisible({ timeout: 30_000 })
      await spacer.scrollIntoViewIfNeeded()
      await spacer.click({ button: 'right', position: { x: 10, y: 20 } })
      await expect(page.getByTestId('block-menu-permanent-hour')).toHaveCount(0)
      const cancel = page.getByTestId('block-menu-permanent-cancel')
      await expect(cancel).toHaveText(`Odwołaj na stałe w szablonie „${NAME}” od dziś`)
      await cancel.scrollIntoViewIfNeeded()
      await shot(page, 'menu-odwolaj')
      await cancel.click()
      await expect(spacer).toHaveCount(0, { timeout: 15_000 })
      await expect.poll(() => blockOf('spacer')?.until, { timeout: 15_000 }).toBe(today)
      expect(cancelled()).toEqual([idOf('spacer')])
      // „Herbata” was after it: it stays where it stood, on the day and in the template.
      await expect(herbata).toBeVisible()
      expect(blockOf('herbata')).toMatchObject({ startMin: 19 * H })
      const text = `Odwołano na stałe w szablonie „${NAME}” od dziś · 1 blok po nim z dawną godziną`
      await undoOf(page, text).click()
      await expect(spacer).toBeVisible({ timeout: 15_000 })
      await expect.poll(cancelled, { timeout: 15_000 }).toEqual([])
      expect(blockOf('spacer')).not.toHaveProperty('until')
      expect(blockOf('herbata')).toMatchObject({ startMin: null, anchor: 'spacer' })

      // „Tydzień”: the block of the day alone – the same words, the same save.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const mine = page.getByTestId(`week-block-${today}-mine`)
      await expect(mine).toBeVisible({ timeout: 30_000 })
      await mine.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await mine.click({ button: 'right' })
      const add = page.getByTestId('block-menu-permanent-add')
      await expect(add).toHaveText(`Zapisz blok na stałe w szablonie „${NAME}” od ${plDayMonth(addDays(today, 1))}`)
      await shot(page, 'tydzien-menu')
      await add.click()
      await expect.poll(() => blocks().find((b) => b.name === 'Czytanie')?.since, { timeout: 15_000 }).toBe(addDays(today, 1))
      // Kept already: the entry is off, with the reason.
      await mine.click({ button: 'right' })
      await expect(page.getByTestId('block-menu-permanent')).toHaveAttribute('aria-disabled', 'true')
      await expect(page.getByTestId('block-menu-permanent')).toContainText(`Ten blok jest już w szablonie „${NAME}”.`)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('seria w panelu (D1119): bez przycisków, z jednym zdaniem, gdzie zmienisz ją na stałe', async () => {
  const at = runDayAt()
  const { dataDir, today } = seed(at)
  mkdirSync(join(dataDir, 'series'), { recursive: true })
  writeFileSync(
    join(dataDir, 'series', 'ser1.json'),
    JSON.stringify({ schema: 1, id: 'ser1', root: 'ser1', start: today, until: null, count: null, archived: false, versions: { [today]: { rule: { kind: 'daily' }, special: 'happens', block: { name: 'Seria', categoryId: 'inne', startMin: 22 * H, durationMin: 45, fixed: false } } } })
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      const tile = page.locator('[data-axis] [data-testid^="block-"]').filter({ hasText: 'Seria' }).first()
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await openBlock(tile)
      await expect(page.getByTestId('block-permanent-why')).toHaveText('Blok serii zmieniasz na stałe w jego serii – przy zmianie wybierz „To i następne”.')
      await expect(page.locator('[data-testid^="block-permanent-"]')).toHaveCount(1)
      await page.getByTestId('block-permanent-why').scrollIntoViewIfNeeded()
      await shot(page, 'panel-seria')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
