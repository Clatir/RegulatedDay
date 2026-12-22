// Machine acceptance RD-pc23 – 1.38.1-A.1 … A.11 (D640, D649): „Zapisz na stałe w <źródło>” in the window of a tile's cost (template, subcategory,
// variant, routine), its „Cofnij” / Ctrl+Z, the days before untouched, the window's wrapping, the length to the template, no button on a series.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { templateBlockId } from '../../../../src/shared/engine/createDay'
import { newSeries, seriesBlockId } from '../../../../src/shared/engine/series'
import { plDayMonth } from '../../../../src/shared/format'
import { rdFrom } from '../../../../src/shared/model/rd'
import { seriesJson } from '../../../../src/shared/model/series'
import { DEFAULT_SETTINGS, settingsOn } from '../../../../src/shared/model/settings'
import { addDays } from '../../../../src/shared/time/zone'
import { clockFrom, runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake, seedPlainDay } from '../../../e2e/seedAwake'
import { hm, settle, shot, tmp } from './helpers'

const NAME = 'Dzień zwykły z bardzo długą nazwą szablonu na próbę ramki'
const c4 = (h: number, e: number, s: number, b: number) => ({ head: h, emotions: e, senses: s, body: b })
type TplFile = { name: string; versions: Record<string, { blocks: Array<Record<string, unknown>> }> }

/** The ordinary template with one block of its own cost (`tb`) at `startMin`; returns its file, its version and a reader of the block. */
function seedTemplateBlock(dataDir: string, startMin: number, extra: Record<string, unknown> = { costs: c4(4, 0, 1, 0) }, name = NAME) {
  const file = join(dataDir, 'templates', 'zwykly.json')
  const seeded = JSON.parse(readFileSync(file, 'utf8')) as TplFile
  const from = Object.keys(seeded.versions).sort()[0]!
  seeded.name = name
  seeded.versions[from]!.blocks.push({ id: 'tb', categoryId: 'analiza', startMin, durationMin: 60, fixed: false, origin: 'template', ...extra })
  writeFileSync(file, JSON.stringify(seeded, null, 2))
  const read = () => JSON.parse(readFileSync(file, 'utf8')) as TplFile
  const blockOf = () => read().versions[from]!.blocks.find((b) => b.id === 'tb')!
  return { file, from, versions: Object.keys(seeded.versions), read, blockOf }
}

async function openCost(page: Page, testId: string) {
  await page.getByTestId(testId).scrollIntoViewIfNeeded()
  await settle(page)
  await page.getByTestId(testId).click()
  await expect(page.getByTestId('cost-pop')).toBeVisible()
}

/** The cost text of a template block's tile on `date` in the open „Tydzień”. */
async function weekCost(page: Page, date: string, id: string): Promise<string> {
  const label = page.getByTestId(`week-block-${date}-${id}-cost`)
  await expect(label).toHaveCount(1, { timeout: 30_000 })
  // The week's tiles write it tight („5·0·1·0”): compared without spaces.
  return ((await label.textContent()) ?? '').replace(/\s+/g, '')
}

test('1.38.1-A.1 A.2 A.5 A.7 A.11 „Dziś”: „Zapisz na stałe w szablonie” – dymek, od dziś (jutro nowy, wczoraj stary), bez nowej wersji; Ctrl+Z; „Jak podkategoria”; zawijanie; seria bez przycisku', async () => {
  const at = runDayAt()
  const dataDir = tmp('a1')
  const analiza = { ...DEFAULT_SETTINGS.categories.analiza!, costs: c4(-100, -100, -100, -100) }
  const { today } = seedAwake(dataDir, [{ id: 'own', categoryId: 'inne', startMin: hm(22), durationMin: 60, fixed: false, origin: 'user', costs: c4(4, 0, 1, 0) }], { categories: { ...DEFAULT_SETTINGS.categories, analiza }, at })
  const tomorrow = addDays(today, 1)
  const yesterday = addDays(today, -1)
  seedPlainDay(dataDir, tomorrow, hm(12))
  seedPlainDay(dataDir, yesterday, hm(4))
  // A daily series from yesterday at 23:00 (its occurrence today – A.11).
  const sBlock = { categoryId: 'nauka', variantId: null, startMin: hm(23), durationMin: 30, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: null, routine: null }
  mkdirSync(join(dataDir, 'series'), { recursive: true })
  writeFileSync(join(dataDir, 'series', 'sr1.json'), JSON.stringify(seriesJson(newSeries('sr1', sBlock as never, yesterday, { kind: 'daily' }, 'ask', { until: null, count: null }))))
  const tpl = seedTemplateBlock(dataDir, 26 * 60)
  const id = templateBlockId(today, 'zwykly', 'tb')
  const idTomorrow = templateBlockId(tomorrow, 'zwykly', 'tb')
  const idYesterday = templateBlockId(yesterday, 'zwykly', 'tb')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId(`block-${id}-cost`)).toHaveText('4 · 0 · 1 · 0', { timeout: 30_000 })
      // A.1 „Nie przechodzi”: the template's button at an own block – it gets the subcategory's.
      await openCost(page, 'block-own-cost')
      await expect(page.getByTestId('cost-pop-source')).toHaveAttribute('data-source', 'category')
      await expect(page.getByTestId('cost-pop-source')).not.toContainText('szablonie')
      await page.keyboard.press('Escape')
      // A.11: an occurrence of the series – no „Zapisz na stałe…”.
      const sid = seriesBlockId(today, 'sr1')
      await expect(page.getByTestId(`block-${sid}-cost`)).toBeVisible({ timeout: 15_000 })
      await openCost(page, `block-${sid}-cost`)
      await expect(page.getByTestId('cost-pop-source')).toHaveCount(0)
      await shot(page, '1.38.1-A.11-1-seria-bez-przycisku')
      await page.keyboard.press('Escape')

      // A.1 / A.7: the template block's window – both buttons wrapped inside the frame.
      await openCost(page, `block-${id}-cost`)
      await expect(page.getByTestId('cost-pop-reset')).toHaveText('Jak podkategoria (−100·−100·−100·−100)')
      await expect(page.getByTestId('cost-pop-source')).toHaveText(`Zapisz na stałe w szablonie „${NAME}”`)
      await expect(page.getByTestId('cost-pop-source')).toBeDisabled()
      const fits = await page.evaluate(() => {
        const pop = document.querySelector('[data-testid="cost-pop"]')!.getBoundingClientRect()
        return ['cost-pop-reset', 'cost-pop-source'].map((t) => {
          const el = document.querySelector<HTMLElement>(`[data-testid="${t}"]`)!
          const r = el.getBoundingClientRect()
          return { t, inside: r.left >= pop.left - 0.5 && r.right <= pop.right + 0.5 && r.bottom <= pop.bottom + 0.5, whole: el.scrollWidth <= el.clientWidth + 1, lines: Math.round(r.height / parseFloat(getComputedStyle(el).lineHeight || '16')) }
        })
      })
      test.info().annotations.push({ type: 'A.7', description: JSON.stringify(fits) })
      for (const f of fits) expect([f.inside, f.whole]).toEqual([true, true])
      await page.getByTestId('cost-pop').screenshot({ path: 'test-results/odbior-maszynowy/RD-pc23/1.38.1-A.7-1-okienko-zawiniete.png' })
      await page.getByTestId('cost-pop-head-plus').click()
      await expect(page.getByTestId('cost-pop-source')).toBeEnabled({ timeout: 15_000 })
      await page.getByTestId('cost-pop-source').click()
      await expect.poll(tpl.blockOf, { timeout: 15_000 }).toMatchObject({ costs: c4(5, 0, 1, 0), costsFrom: { steps: [{ until: today, costs: c4(4, 0, 1, 0) }], after: c4(5, 0, 1, 0) } })
      expect(Object.keys(tpl.read().versions)).toEqual(tpl.versions)
      await expect(page.getByTestId('cost-pop-source')).toBeDisabled({ timeout: 15_000 })
      const toast = page.getByRole('status').filter({ hasText: `Zapisano koszt na stałe w szablonie „${NAME}” od dziś` })
      await expect(toast).toHaveCount(1)
      await expect(toast.getByTestId('toast-action')).toHaveText('Cofnij')
      await shot(page, '1.38.1-A.1-1-dymek-przycisk-wylaczony')
      await page.keyboard.press('Escape')
      // Tomorrow in „Tydzień” – the new cost; yesterday in „Dziś” – the old one.
      await page.getByTestId('nav-week').click()
      await expect.poll(() => weekCost(page, tomorrow, idTomorrow), { timeout: 30_000 }).toContain('5·0·1·0')
      await shot(page, '1.38.1-A.1-2-tydzien-jutro-nowy-koszt')
      await page.getByTestId('nav-today').click()
      await page.getByTestId('day-prev').click()
      await expect(page.getByTestId(`block-${idYesterday}-cost`)).toHaveText(/4 · 0 · 1 · 0/, { timeout: 30_000 })
      await shot(page, '1.38.1-A.1-3-wczoraj-stary-koszt')
      await page.getByTestId('day-today').click()
      await expect(page.getByTestId(`block-${id}-cost`)).toBeVisible({ timeout: 30_000 })

      // A.2: Ctrl+Z – the template's file as before; tomorrow the old cost again.
      await page.getByTestId('day-title').click()
      await page.keyboard.press('Control+z')
      await expect.poll(tpl.blockOf, { timeout: 15_000 }).toMatchObject({ costs: c4(4, 0, 1, 0) })
      expect(tpl.blockOf()).not.toHaveProperty('costsFrom')
      await page.getByTestId('nav-week').click()
      await expect.poll(() => weekCost(page, tomorrow, idTomorrow), { timeout: 30_000 }).toContain('4·0·1·0')
      await shot(page, '1.38.1-A.2-1-po-ctrl-z-jutro-dawny')
      await page.getByTestId('nav-today').click()

      // A.5: „Jak podkategoria”, then „Zapisz na stałe w szablonie” – the template's block without its own cost (from today).
      await expect(page.getByTestId(`block-${id}-cost`)).toBeVisible({ timeout: 30_000 })
      await openCost(page, `block-${id}-cost`)
      await page.getByTestId('cost-pop-reset').click()
      await expect(page.getByTestId('cost-pop-source')).toBeEnabled({ timeout: 15_000 })
      await page.getByTestId('cost-pop-source').click()
      await expect.poll(() => (tpl.blockOf().costs ?? null) as unknown, { timeout: 15_000 }).toBeNull()
      test.info().annotations.push({ type: 'A.5 blok szablonu', description: JSON.stringify(tpl.blockOf()) })
      expect(tpl.blockOf()).toMatchObject({ costsFrom: { steps: [{ until: today, costs: c4(4, 0, 1, 0) }], after: null } })
      await page.keyboard.press('Escape')
      await expect(page.getByTestId(`block-${id}-cost`)).toHaveText(/−100/, { timeout: 15_000 })
      await shot(page, '1.38.1-A.5-1-jak-podkategoria-zapisane')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-A.3 „Tydzień”: blok szablonu za 3 dni – „Zapisz na stałe w szablonie” od DD.MM, dni wcześniejsze bez zmian, notka w „Szablonach” znika po zmianie kosztu tam', async () => {
  const at = runDayAt()
  const dataDir = tmp('a3')
  const { today } = seedAwake(dataDir, [], { at })
  const days = [1, 2, 3].map((n) => addDays(today, n))
  for (const d of days) seedPlainDay(dataDir, d, hm(4))
  const tpl = seedTemplateBlock(dataDir, hm(14), { costs: c4(4, 0, 1, 0) }, 'Zwykły')
  const target = days[2]!
  const ids = days.map((d) => templateBlockId(d, 'zwykly', 'tb'))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      // The week shown must hold the day in 3 days (a Friday or later – the next week).
      await expect(page.getByTestId(`week-day-${today}`)).toBeVisible({ timeout: 30_000 })
      if ((await page.getByTestId(`week-day-${target}`).count()) === 0) await page.keyboard.press('PageDown')
      await expect(page.getByTestId(`week-day-${target}`)).toBeVisible({ timeout: 30_000 })
      expect(await weekCost(page, target, ids[2]!)).toContain('4·0·1·0')
      await page.getByTestId(`week-block-${target}-${ids[2]}-cost`).scrollIntoViewIfNeeded()
      await settle(page)
      await page.getByTestId(`week-block-${target}-${ids[2]}-cost`).click()
      await expect(page.getByTestId('cost-pop')).toBeVisible()
      await page.getByTestId('cost-pop-head-plus').click()
      await page.getByTestId('cost-pop-head-plus').click()
      await expect(page.getByTestId('cost-pop-source')).toBeEnabled({ timeout: 15_000 })
      await expect(page.getByTestId('cost-pop-source')).toHaveText('Zapisz na stałe w szablonie „Zwykły”')
      await page.getByTestId('cost-pop-source').click()
      const toast = page.getByRole('status').filter({ hasText: `Zapisano koszt na stałe w szablonie „Zwykły” od ${plDayMonth(target)}` })
      await expect(toast).toHaveCount(1, { timeout: 15_000 })
      await expect.poll(tpl.blockOf, { timeout: 15_000 }).toMatchObject({ costs: c4(6, 0, 1, 0), costsFrom: { steps: [{ until: target, costs: c4(4, 0, 1, 0) }] } })
      expect(Object.keys(tpl.read().versions)).toEqual(tpl.versions)
      await page.keyboard.press('Escape')
      await shot(page, '1.38.1-A.3-1-tydzien-dymek-od-dnia')
      // The days before the target – the old cost; the target – the new one.
      for (const [i, d] of days.entries()) {
        if ((await page.getByTestId(`week-block-${d}-${ids[i]}-cost`).count()) === 0) continue
        expect(await weekCost(page, d, ids[i]!)).toContain(i === 2 ? '6·0·1·0' : '4·0·1·0')
      }
      // „Szablony”: the note on the block.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      const timeline = page.getByTestId('template-timeline')
      const tile = timeline.locator('[data-cost-of="tile:tb"]')
      await expect(tile).toHaveCount(1, { timeout: 15_000 })
      await tile.scrollIntoViewIfNeeded()
      await timeline.getByTestId('block-tb').click({ position: { x: 10, y: 10 } })
      const note = page.getByTestId('template-cost-before')
      const before = plDayMonth(addDays(target, -1))
      await expect(note).toHaveText(`Koszt bloku – do ${before}: 4 · 0 · 1 · 0; od ${plDayMonth(target)}: 6 · 0 · 1 · 0.`, { timeout: 15_000 })
      await shot(page, '1.38.1-A.3-2-szablony-notka')
      // A change of the cost in „Szablony” – the same number again (− then +) – takes the note away.
      await tile.click()
      await expect(page.getByTestId('cost-pop')).toBeVisible()
      await page.getByTestId('cost-pop-head-minus').click()
      await page.getByTestId('cost-pop-head-plus').click()
      await page.keyboard.press('Escape')
      await expect(note).toHaveCount(0, { timeout: 15_000 })
      test.info().annotations.push({ type: 'A.3 po zmianie w Szablonach', description: JSON.stringify(Object.fromEntries(Object.entries(tpl.read().versions).map(([k, v]) => [k, v.blocks.find((b) => b.id === 'tb')]))) })
      await shot(page, '1.38.1-A.3-3-szablony-bez-notki')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-A.4 drugie „Zapisz na stałe w szablonie” następnego dnia: dni od pierwszego do wczoraj z pierwszym kosztem, od dziś nowy', async () => {
  const at = runDayAt()
  const dataDir = tmp('a4')
  const { today } = seedAwake(dataDir, [], { at })
  const next = addDays(today, 1)
  seedPlainDay(dataDir, next, hm(4))
  seedPlainDay(dataDir, addDays(today, 2), hm(4))
  seedPlainDay(dataDir, addDays(today, -1), hm(4))
  const tpl = seedTemplateBlock(dataDir, 26 * 60, { costs: c4(4, 0, 1, 0) }, 'Zwykły')
  const run = async (when: number, date: string, plus: number) => {
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: when })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
        const id = templateBlockId(date, 'zwykly', 'tb')
        await expect(page.getByTestId(`block-${id}-cost`)).toBeVisible({ timeout: 30_000 })
        await openCost(page, `block-${id}-cost`)
        for (let i = 0; i < plus; i++) await page.getByTestId('cost-pop-head-plus').click()
        await expect(page.getByTestId('cost-pop-source')).toBeEnabled({ timeout: 15_000 })
        await page.getByTestId('cost-pop-source').click()
        await expect(page.getByRole('status').filter({ hasText: 'Zapisano koszt na stałe w szablonie „Zwykły” od dziś' })).toHaveCount(1, { timeout: 15_000 })
        await page.keyboard.press('Escape')
        await shot(page, `1.38.1-A.4-${date === today ? '1-pierwszy' : '2-drugi'}-zapis`)
        if (date === next) {
          // The day of the first click (yesterday now) – its cost; the day before it – the old; tomorrow – the new.
          await page.getByTestId('day-prev').click()
          await expect(page.getByTestId(`block-${templateBlockId(today, 'zwykly', 'tb')}-cost`)).toHaveText(/5 · 0 · 1 · 0/, { timeout: 30_000 })
          await shot(page, '1.38.1-A.4-3-wczoraj-pierwszy-koszt')
          await page.getByTestId('day-prev').click()
          await expect(page.getByTestId(`block-${templateBlockId(addDays(today, -1), 'zwykly', 'tb')}-cost`)).toHaveText(/4 · 0 · 1 · 0/, { timeout: 30_000 })
          await page.getByTestId('day-today').click()
          await page.getByTestId('day-next').click()
          await expect(page.getByTestId(`block-${templateBlockId(addDays(today, 2), 'zwykly', 'tb')}-cost`)).toHaveText(/7 · 0 · 1 · 0/, { timeout: 30_000 })
        }
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
  await run(at, today, 1)
  expect(tpl.blockOf()).toMatchObject({ costs: c4(5, 0, 1, 0), costsFrom: { steps: [{ until: today, costs: c4(4, 0, 1, 0) }] } })
  await run(at + 24 * 3600_000, next, 2)
  test.info().annotations.push({ type: 'A.4 blok', description: JSON.stringify(tpl.blockOf()) })
  expect(tpl.blockOf()).toMatchObject({ costs: c4(7, 0, 1, 0), costsFrom: { steps: [{ until: today, costs: c4(4, 0, 1, 0) }, { until: next, costs: c4(5, 0, 1, 0) }], after: c4(7, 0, 1, 0) } })
  expect(Object.keys(tpl.read().versions)).toEqual(tpl.versions)
})

test('1.38.1-A.8 „Zapisz na stałe w podkategorii” i „… w wariancie”: od dziś, inne bloki podkategorii z nowym kosztem, wczoraj bez zmian, „Cofnij”', async () => {
  const at = runDayAt()
  const dataDir = tmp('a8')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'own', categoryId: 'inne', startMin: hm(22), durationMin: 60, fixed: false, origin: 'user', costs: c4(4, 0, 1, 0) },
      { id: 'own2', categoryId: 'inne', startMin: hm(20), durationMin: 60, fixed: false, origin: 'user' },
      { id: 'var', categoryId: 'regeneracja', variantId: 'spacer', startMin: hm(24), durationMin: 30, fixed: false, origin: 'user', costs: c4(-4, -4, -4, 0) }
    ],
    { at }
  )
  const appNow = clockFrom(at)
  const rd = () => rdFrom(JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8')))
  const catOn = (date: string) => settingsOn(rd().settings, date, appNow()).categories
  const yesterday = addDays(today, -1)
  const inneName = rdFrom(undefined).categories.inne!.name
  const before = catOn(today).inne!.costs
  const spacerBefore = catOn(today).regeneracja!.variants.find((v) => v.id === 'spacer')!.costs
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('block-own2-cost')).toHaveText('3 · 3 · 3 · 3', { timeout: 30_000 })
      await openCost(page, 'block-own-cost')
      await expect(page.getByTestId('cost-pop-source')).toHaveText(`Zapisz na stałe w podkategorii „${inneName}”`)
      await page.getByTestId('cost-pop-source').click()
      const toast = page.getByRole('status').filter({ hasText: `Zapisano na stałe w podkategorii „${inneName}” od dziś` })
      await expect(toast).toHaveCount(1, { timeout: 15_000 })
      await expect(toast.getByTestId('toast-action')).toHaveText('Cofnij')
      await expect.poll(() => catOn(today).inne!.costs, { timeout: 15_000 }).toEqual(c4(4, 0, 1, 0))
      expect(catOn(yesterday).inne!.costs).toEqual(before)
      await page.keyboard.press('Escape')
      // Another block of the subcategory – with it from now.
      await expect(page.getByTestId('block-own2-cost')).toHaveText('4 · 0 · 1 · 0', { timeout: 15_000 })
      await shot(page, '1.38.1-A.8-1-podkategoria-dymek-inne-bloki')
      // Ustawienia → Kategorie – the new cost from today.
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-categories').click()
      await settle(page)
      await shot(page, '1.38.1-A.8-2-ustawienia-kategorie')
      await page.getByTestId('nav-today').click()
      // Yesterday's block of the subcategory (a copy of own2's kind) keeps its cost: the settings of yesterday unchanged (above).
      // „Cofnij”.
      await expect(page.getByTestId('block-own2-cost')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-title').click()
      await page.keyboard.press('Control+z')
      await expect.poll(() => catOn(today).inne!.costs, { timeout: 15_000 }).toEqual(before)
      await expect(page.getByTestId('block-own2-cost')).toHaveText('3 · 3 · 3 · 3', { timeout: 15_000 })

      // The block of a variant: „… w wariancie”, never the subcategory.
      await openCost(page, 'block-var-cost')
      await expect(page.getByTestId('cost-pop-source')).toHaveAttribute('data-source', 'variant')
      const label = (await page.getByTestId('cost-pop-source').textContent()) ?? ''
      test.info().annotations.push({ type: 'A.8 wariant', description: label })
      expect(label).toMatch(/^Zapisz na stałe w wariancie „/)
      await page.getByTestId('cost-pop-source').click()
      const vt = page.getByRole('status').filter({ hasText: /Zapisano na stałe w wariancie „.+” od dziś/ })
      await expect(vt).toHaveCount(1, { timeout: 15_000 })
      await expect.poll(() => catOn(today).regeneracja!.variants.find((v) => v.id === 'spacer')!.costs, { timeout: 15_000 }).toEqual(c4(-4, -4, -4, 0))
      expect(catOn(today).regeneracja!.costs).toEqual(catOn(yesterday).regeneracja!.costs)
      expect(catOn(yesterday).regeneracja!.variants.find((v) => v.id === 'spacer')!.costs).toEqual(spacerBefore)
      await shot(page, '1.38.1-A.8-3-wariant-dymek')
      await vt.getByTestId('toast-action').click()
      await expect.poll(() => catOn(today).regeneracja!.variants.find((v) => v.id === 'spacer')!.costs, { timeout: 15_000 }).toEqual(spacerBefore)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-A.9 „Zapisz na stałe w rutynie”: nowy koszt w pliku rutyny i w „Rutynach”, zaczęty blok liczy go, wczoraj bez zmian, „Cofnij”', async () => {
  const at = runDayAt()
  const dataDir = tmp('a9')
  seedAwake(dataDir, [{ id: 'rut', categoryId: 'rutyny', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user', routine: 'poranek' }], { at })
  mkdirSync(join(dataDir, 'routines'), { recursive: true })
  const file = join(dataDir, 'routines', 'poranek.json')
  writeFileSync(file, JSON.stringify({ schema: 1, id: 'poranek', name: 'Poranek', archived: false, normal: [{ id: 'a', name: 'Prysznic', min: 10 }], worse: [], costs: c4(4, 0, 1, 0) }))
  const costs = () => (JSON.parse(readFileSync(file, 'utf8')) as { costs?: unknown }).costs
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('block-rut-cost')).toHaveText('4 · 0 · 1 · 0', { timeout: 30_000 })
      await openCost(page, 'block-rut-cost')
      await page.getByTestId('cost-pop-head-plus').click()
      await expect(page.getByTestId('cost-pop-source')).toHaveText('Zapisz na stałe w rutynie „Poranek”', { timeout: 15_000 })
      await expect(page.getByTestId('cost-pop-source')).toBeEnabled()
      await page.getByTestId('cost-pop-source').click()
      await expect.poll(costs, { timeout: 15_000 }).toEqual(c4(5, 0, 1, 0))
      const toast = page.getByRole('status').filter({ hasText: 'Zapisano na stałe w rutynie „Poranek”' })
      await expect(toast).toHaveCount(1)
      await shot(page, '1.38.1-A.9-1-rutyna-dymek')
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-routines').click()
      await page.getByTestId('routine-item').click()
      await expect(page.getByTestId('routine-cost')).toHaveText('5 · 0 · 1 · 0')
      await shot(page, '1.38.1-A.9-2-rutyny-nowy-koszt')
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('block-rut-cost')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-title').click()
      await page.keyboard.press('Control+z')
      await expect.poll(costs, { timeout: 15_000 }).toEqual(c4(4, 0, 1, 0))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-A.10 „Zapisz długość na stałe w szablonie”: przycisk dopiero po zmianie, liczba wpisana bez Enter, dymek, jutro nowa długość, wczoraj stara, notka w „Szablonach”, „Cofnij”', async () => {
  const at = runDayAt()
  const dataDir = tmp('a10')
  const { today } = seedAwake(dataDir, [], { at })
  const tomorrow = addDays(today, 1)
  const yesterday = addDays(today, -1)
  seedPlainDay(dataDir, tomorrow, hm(12))
  seedPlainDay(dataDir, yesterday, hm(4))
  const after2 = addDays(today, 2)
  seedPlainDay(dataDir, after2, hm(4))
  const tpl = seedTemplateBlock(dataDir, 26 * 60, {}, 'Zwykły')
  const id = templateBlockId(today, 'zwykly', 'tb')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId(`block-${id}`)).toBeVisible({ timeout: 30_000 })
      await page.getByTestId(`block-${id}`).click({ position: { x: 20, y: 16 } })
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(page.getByTestId('block-length-source')).toHaveCount(0)
      await page.getByTestId('block-duration').fill('45')
      await page.getByTestId('block-duration').press('Enter')
      await expect(page.getByTestId('block-length-source')).toHaveText('Zapisz długość na stałe w szablonie „Zwykły”', { timeout: 15_000 })
      await page.getByTestId('block-duration').fill('30')
      await page.getByTestId('block-length-source').click()
      await expect.poll(tpl.blockOf, { timeout: 15_000 }).toMatchObject({ durationMin: 30, durationFrom: { steps: [{ until: today, durationMin: 60 }], after: 30 } })
      expect(Object.keys(tpl.read().versions)).toEqual(tpl.versions)
      await expect(page.getByTestId('block-length-source')).toHaveCount(0, { timeout: 15_000 })
      const toast = page.getByRole('status').filter({ hasText: 'Zapisano długość na stałe w szablonie „Zwykły” od dziś' })
      await expect(toast).toHaveCount(1)
      await shot(page, '1.38.1-A.10-1-dymek-dlugosc')
      await page.keyboard.press('Escape')
      // Tomorrow in „Tydzień” – 30 min; yesterday – 60 min.
      await page.getByTestId('nav-week').click()
      const tTile = page.getByTestId(`week-block-${tomorrow}-${templateBlockId(tomorrow, 'zwykly', 'tb')}`)
      await expect(tTile).toBeVisible({ timeout: 30_000 })
      const span = (t: string) => {
        const m = /(\d\d):(\d\d)(?: \+1)?–(\d\d):(\d\d)/.exec(t)!
        return (Number(m[3]) * 60 + Number(m[4]) - Number(m[1]) * 60 - Number(m[2]) + 1440) % 1440
      }
      const tTitle = (await tTile.getAttribute('title')) ?? ''
      test.info().annotations.push({ type: 'A.10 jutro', description: tTitle })
      expect(span(tTitle)).toBe(30)
      await shot(page, '1.38.1-A.10-3-tydzien-jutro-30-min')
      await page.getByTestId('nav-today').click()
      await page.getByTestId('day-prev').click()
      const yTile = page.getByTestId(`block-${templateBlockId(yesterday, 'zwykly', 'tb')}`)
      await expect(yTile).toBeVisible({ timeout: 30_000 })
      const yText = (await yTile.textContent()) ?? ''
      test.info().annotations.push({ type: 'A.10 wczoraj', description: yText })
      expect(span(yText.replace(/^.*?(\d\d:\d\d(?: \+1)?–\d\d:\d\d)/s, '$1'))).toBe(60)
      await page.getByTestId('day-today').click()
      // „Szablony”: the note of the length.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      const timeline = page.getByTestId('template-timeline')
      await timeline.getByTestId('block-tb').scrollIntoViewIfNeeded()
      await openBlock(timeline.getByTestId('block-tb'))
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      await shot(page, '1.38.1-A.10-2-szablony-notka-dlugosci')
      // „od dziś”: the note of „Szablony” (shown from „Zmiany od” = tomorrow) – recorded, checked at the end.
      await page.waitForTimeout(1500)
      const noteToday = await page.getByTestId('template-length-before').count()
      test.info().annotations.push({ type: 'A.10 notka po zapisie od dziś', description: noteToday ? ((await page.getByTestId('template-length-before').textContent()) ?? '') : 'brak notki' })
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId(`block-${id}`)).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-title').click()
      await page.keyboard.press('Control+z')
      await expect.poll(tpl.blockOf, { timeout: 15_000 }).toMatchObject({ durationMin: 60 })
      expect(tpl.blockOf()).not.toHaveProperty('durationFrom')
      // The same from a day ahead (day after tomorrow, opened in „Dziś”): „od DD.MM” and the note in „Szablony”.
      await page.getByTestId('day-next').click()
      await page.getByTestId('day-next').click()
      const id2 = templateBlockId(after2, 'zwykly', 'tb')
      await expect(page.getByTestId(`block-${id2}`)).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId(`block-${id2}`))
      await page.getByTestId('block-duration').fill('45')
      await page.getByTestId('block-duration').press('Enter')
      await expect(page.getByTestId('block-length-source')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('block-length-source').click()
      await expect(page.getByRole('status').filter({ hasText: `Zapisano długość na stałe w szablonie „Zwykły” od ${plDayMonth(after2)}` })).toHaveCount(1, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      await timeline.getByTestId('block-tb').scrollIntoViewIfNeeded()
      await openBlock(timeline.getByTestId('block-tb'))
      await expect(page.getByTestId('template-length-before')).toHaveText(`Długość bloku – do ${plDayMonth(addDays(after2, -1))}: 1 h; od ${plDayMonth(after2)}: 45 min.`, { timeout: 15_000 })
      await shot(page, '1.38.1-A.10-4-szablony-notka-od-pojutrza')
      expect(noteToday, 'notka „Długość bloku – do …” w „Szablonach” po zapisie „od dziś”').toBe(1)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-A.6 „Przelicz koszty ×2” na szablonie z progiem: oba koszty ×2, „Cofnij” wraca do obu; „Zapisz na stałe w szablonie” po przeliczeniu – „Cofnij” przeliczenia zostawia blok z komunikatem', async () => {
  const at = runDayAt()
  const dataDir = tmp('a6')
  const { today } = seedAwake(dataDir, [], { at })
  const step = addDays(today, 3)
  const tpl = seedTemplateBlock(dataDir, 26 * 60, { costs: c4(6, 0, 2, 0), costsFrom: { steps: [{ until: step, costs: c4(4, 0, 2, 0) }], after: c4(6, 0, 2, 0) } }, 'Zwykły')
  const all = () => Object.fromEntries(Object.entries(tpl.read().versions).map(([k, v]) => [k, v.blocks.find((b) => b.id === 'tb')]))
  const id = templateBlockId(today, 'zwykly', 'tb')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId(`block-${id}-cost`)).toBeVisible({ timeout: 30_000 })
      const scale = async () => {
        await page.getByTestId('nav-settings').click()
        await page.getByTestId('toc-settings-categories').click()
        await page.getByTestId('cost-scale-open').click()
        await expect(page.getByTestId('cost-scale-dialog')).toBeVisible()
        await expect(page.getByTestId('cost-scale-count')).toContainText('Zmieni się', { timeout: 15_000 })
        const tplItems = await page.getByTestId('cost-scale-item').filter({ hasText: 'szablon' }).allTextContents()
        test.info().annotations.push({ type: 'A.6 podgląd szablonu', description: tplItems.join(' | ') })
        await page.getByTestId('cost-scale-dialog').screenshot({ path: 'test-results/odbior-maszynowy/RD-pc23/1.38.1-A.6-1-podglad.png' })
        await page.getByTestId('cost-scale-apply').click()
        await expect(page.getByTestId('cost-scale-dialog')).toHaveCount(0)
        await expect(page.getByTestId('group-line-settings')).toContainText('Przeliczono', { timeout: 15_000 })
      }
      await scale()
      test.info().annotations.push({ type: 'A.6 po przeliczeniu', description: JSON.stringify(all()) })
      const blocks = Object.values(all())
      // Both costs ×2 – the one after the threshold and the one before it – and the threshold stays.
      expect(blocks.some((b) => JSON.stringify(b?.costs) === JSON.stringify(c4(12, 0, 4, 0)))).toBe(true)
      expect(blocks.some((b) => JSON.stringify((b?.costsFrom as { steps?: unknown[] } | undefined)?.steps) === JSON.stringify([{ until: step, costs: c4(8, 0, 4, 0) }]))).toBe(true)
      await shot(page, '1.38.1-A.6-2-po-przeliczeniu')
      await page.getByTestId('group-line-settings-undo').click()
      // Every version's block back to both costs of before (the threshold too).
      const back = (b: Record<string, unknown> | undefined) => JSON.stringify([b?.costs, (b?.costsFrom as { steps?: unknown } | undefined)?.steps])
      const orig = JSON.stringify([c4(6, 0, 2, 0), [{ until: step, costs: c4(4, 0, 2, 0) }]])
      await expect.poll(() => Object.values(all()).every((b) => back(b) === orig), { timeout: 15_000 }).toBe(true)
      test.info().annotations.push({ type: 'A.6 po Cofnij przeliczenia', description: JSON.stringify(all()) })
      // The second round as in the point: the change „od dziś” – the version in force today scaled in place.
      await page.getByTestId('settings-from-mode').getByText('od dziś', { exact: true }).click()

      // Again ×2, then „Zapisz na stałe w szablonie” of today's block, then „Cofnij” of the scaling.
      await scale()
      const scaled = JSON.stringify(all())
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId(`block-${id}-cost`)).toBeVisible({ timeout: 30_000 })
      await openCost(page, `block-${id}-cost`)
      await page.getByTestId('cost-pop-head-plus').click()
      await expect(page.getByTestId('cost-pop-source')).toBeEnabled({ timeout: 15_000 })
      await page.getByTestId('cost-pop-source').click()
      await expect(page.getByRole('status').filter({ hasText: 'Zapisano koszt na stałe w szablonie „Zwykły” od dziś' })).toHaveCount(1, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      const clicked = JSON.stringify(all())
      test.info().annotations.push({ type: 'A.6 po kliknięciu', description: clicked })
      expect(clicked).not.toBe(scaled)
      await page.getByTestId('nav-settings').click()
      const line = page.getByTestId('group-line-settings')
      const lineThere = await line.isVisible({ timeout: 5000 }).catch(() => false)
      test.info().annotations.push({ type: 'A.6 linia po powrocie', description: lineThere ? ((await line.textContent()) ?? '') : 'brak linii' })
      if (lineThere) {
        await page.getByTestId('group-line-settings-undo').click()
      } else {
        throw new Error('Brak „Cofnij” przeliczenia po powrocie do Ustawień')
      }
      let said = ''
      for (let i = 0; i < 40 && !/Cofnięto/.test(said); i++) {
        said = await page.locator('body').innerText()
        if (/Cofnięto/.test(said)) await shot(page, '1.38.1-A.6-3-cofnij-po-kliknieciu')
        else await page.waitForTimeout(100)
      }
      const msg = /Cofnięto[^\n]*/.exec(said)?.[0] ?? 'brak komunikatu „Cofnięto…”'
      await page.waitForTimeout(1000)
      const afterUndo = JSON.stringify(all())
      const rdNow = JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8'))
      const analiza = settingsOn(rdFrom(rdNow).settings, today, clockFrom(at)()).categories.analiza!.costs
      test.info().annotations.push({ type: 'A.6 po Cofnij', description: `${afterUndo} || komunikat: ${msg} || analiza dziś: ${JSON.stringify(analiza)}` })
      if (!/Cofnięto/.test(said)) await shot(page, '1.38.1-A.6-3-cofnij-po-kliknieciu')
      expect(afterUndo).toBe(clicked)
      expect(analiza).toEqual(c4(9, 3, 3, 0))
      expect(msg).toMatch(/zmienion\w* w międzyczasie/)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-A.1 (sesja) okienko kosztu bloku sesji – bez „Zapisz na stałe w szablonie”', async () => {
  const at = runDayAt(hm(9))
  const dataDir = tmp('a1s')
  const { today, dayFile } = seedAwake(dataDir, [], { at })
  const raw = JSON.parse(readFileSync(dayFile, 'utf8'))
  raw.sessions = Object.fromEntries(Object.keys(raw.sessions).map((k) => [k, 'yes']))
  writeFileSync(dayFile, JSON.stringify(raw, null, 2))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      const tile = page.locator('[data-testid^="block-"][data-supposed], [data-testid^="block-"]').filter({ hasText: 'Sesja NY' }).first()
      await expect(tile).toBeVisible({ timeout: 30_000 })
      const tid = (await tile.getAttribute('data-testid'))!
      await openCost(page, `${tid}-cost`)
      const src = page.getByTestId('cost-pop-source')
      const txt = (await src.count()) ? `${await src.getAttribute('data-source')} · ${await src.textContent()}` : 'brak przycisku'
      test.info().annotations.push({ type: 'A.1 sesja', description: `${today} ${tid}: ${txt}` })
      await shot(page, '1.38.1-A.1-4-sesja-okienko')
      expect(txt).not.toContain('szablonie')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
