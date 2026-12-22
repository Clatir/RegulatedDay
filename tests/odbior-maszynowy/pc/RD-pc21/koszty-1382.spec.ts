// Machine acceptance RD-pc21 – 1.38.2-A.1 … A.7 (D656, D657, D662): the mark „zmieniony”, „Przywróć z szablonu”, „Przywróć długość z szablonu”,
// „Zapisz koszty na stałe w źródłach” and its „Cofnij”, two blocks of one source, „Długość domyślna”.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { templateBlockId } from '../../../../src/shared/engine/createDay'
import { rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SESSIONS, settingsOn } from '../../../../src/shared/model/settings'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { clockFrom, runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, settle, shot, tmp, write } from './helpers'

type Tpl = { name: string; versions: Record<string, { blocks: Array<Record<string, unknown>> }> }

/** Today's ordinary template with two blocks of its own cost (16:00 Analiza 60 min 4·0·1·0, 17:15 Nauka 30 min 2·2·0·0). */
function seedTemplate(dataDir: string): { name: string; from: string; file: string } {
  const file = join(dataDir, 'templates', 'zwykly.json')
  const t = JSON.parse(readFileSync(file, 'utf8')) as Tpl
  const from = Object.keys(t.versions).sort()[0]!
  t.versions[from]!.blocks.push(
    { id: 'tb1', categoryId: 'analiza', startMin: hm(16), durationMin: 60, fixed: false, origin: 'template', costs: { head: 4, emotions: 0, senses: 1, body: 0 } },
    { id: 'tb2', categoryId: 'nauka', startMin: hm(17, 15), durationMin: 30, fixed: false, origin: 'template', costs: { head: 2, emotions: 2, senses: 0, body: 0 } }
  )
  writeFileSync(file, JSON.stringify(t, null, 2))
  return { name: t.name, from, file }
}
const tplBlock = (file: string, from: string, id: string) => (JSON.parse(readFileSync(file, 'utf8')) as Tpl).versions[from]!.blocks.find((b) => b.id === id)!

async function rightClick(page: Page, testId: string) {
  await page.getByTestId(testId).click({ button: 'right', position: { x: 20, y: 8 } })
}
async function ctrlClick(page: Page, testId: string) {
  await page.getByTestId(testId).scrollIntoViewIfNeeded()
  await page.getByTestId(testId).click({ modifiers: ['Control'], position: { x: 20, y: 8 } })
}

test('1.38.2-A.1 znak „*” na kafelku z kosztem innym niż źródło (Dziś, Tydzień, 3 dni, długość szablonu, skończony, miniony)', async () => {
  const at = runDayAt()
  const dataDir = tmp('a1')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'u', categoryId: 'analiza', startMin: hm(18, 30), durationMin: 30, fixed: false, origin: 'user', name: 'Własny' },
      { id: 'f', categoryId: 'inne', startMin: hm(15), durationMin: 30, fixed: false, origin: 'user', name: 'Skończony', costs: { head: 9, emotions: 0, senses: 0, body: 0 } }
    ],
    { at }
  )
  const { name } = seedTemplate(dataDir)
  const tomorrow = addDays(today, 1)
  const yesterday = addDays(today, -1)
  write(dataDir, paths.day(tomorrow), {
    schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 12 * 60,
    blocks: [
      { id: 'w1', categoryId: 'analiza', startMin: hm(12, 30), durationMin: 60, fixed: false, origin: 'user', name: 'Jutro własny', costs: { head: 7, emotions: 0, senses: 0, body: 0 } },
      { id: 'w2', categoryId: 'analiza', startMin: hm(14), durationMin: 60, fixed: false, origin: 'user', name: 'Jutro zwykły' }
    ]
  })
  write(dataDir, paths.day(yesterday), {
    schema: 1, date: yesterday, dayType: 'zwykly', wakeMin: 7 * 60,
    blocks: [{ id: 'y1', categoryId: 'analiza', startMin: hm(10), durationMin: 60, fixed: false, origin: 'user', name: 'Wczoraj własny', costs: { head: 7, emotions: 0, senses: 0, body: 0 } }]
  })
  const tb1 = templateBlockId(today, 'zwykly', 'tb1')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      // „Dziś”: own block without own cost – no mark; „+” in the cost window – the mark with the words of the subcategory.
      const label = page.getByTestId('block-u-cost')
      const mark = page.getByTestId('block-u-cost-changed')
      await expect(label).toBeVisible({ timeout: 30_000 })
      await expect(mark).toHaveCount(0)
      await expect(page.getByTestId(`block-${tb1}-cost-changed`)).toHaveCount(0)
      await label.scrollIntoViewIfNeeded()
      await settle(page)
      await label.click()
      await page.getByTestId('cost-pop-head-plus').click()
      await expect(mark).toHaveText('*', { timeout: 15_000 })
      const title = (await mark.getAttribute('title')) ?? ''
      expect(title).toMatch(/^Zmieniony – koszt inny niż w podkategorii „Analiza” \(/)
      const color = await mark.evaluate((el) => getComputedStyle(el).color)
      const lamp = await mark.evaluate((el) => el.className)
      expect(lamp).toContain('text-lamp')
      test.info().annotations.push({ type: 'title', description: `${title} · kolor ${color}` })
      await shot(page, '1.38.2-A.1-1-dzis-znak-po-zmianie')
      // „Jak podkategoria” takes the mark away.
      await page.getByTestId('cost-pop-reset').click()
      await expect(mark).toHaveCount(0, { timeout: 15_000 })
      await page.keyboard.press('Escape')

      // A block of the template: its length changed in the panel – the mark with the words of the length.
      const tile = page.getByTestId(`block-${tb1}`)
      await tile.scrollIntoViewIfNeeded()
      await openBlock(tile)
      await page.getByTestId('block-duration').fill('1 h 30 min')
      await page.getByTestId('block-duration').press('Enter')
      const tmark = page.getByTestId(`block-${tb1}-cost-changed`)
      await expect(tmark).toHaveText('*', { timeout: 15_000 })
      expect((await tmark.getAttribute('title')) ?? '').toContain(`Zmieniony – długość inna niż w szablonie „${name}” (1 h)`)
      await shot(page, '1.38.2-A.1-2-dzis-dlugosc-szablonu')
      await page.keyboard.press('Escape')

      // A block over (begun and finished) with an own cost other than its subcategory's – no mark after it ends.
      const ftile = page.getByTestId('block-f')
      await ftile.scrollIntoViewIfNeeded()
      await openBlock(ftile)
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-finish')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('block-finish').click()
      await expect(ftile.getByTestId('block-finished')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('block-f-cost-changed')).toHaveCount(0)
      await page.keyboard.press('Escape')

      // „Tydzień”: tomorrow's block with an own cost – the mark; without – none; a cost changed in the week's window – the mark.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const w1 = page.getByTestId(`week-block-${tomorrow}-w1-cost-changed`)
      await expect(w1).toBeVisible({ timeout: 30_000 })
      expect((await w1.getAttribute('title')) ?? '').toMatch(/^Zmieniony – koszt inny niż w podkategorii „Analiza”/)
      await expect(page.getByTestId(`week-block-${tomorrow}-w2-cost-changed`)).toHaveCount(0)
      const w2 = page.getByTestId(`week-block-${tomorrow}-w2-cost`)
      await w2.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await settle(page)
      await page.getByTestId(`week-block-${tomorrow}-w2`).hover()
      await w2.click()
      await page.getByTestId('cost-pop-head-plus').click()
      await expect(page.getByTestId(`week-block-${tomorrow}-w2-cost-changed`)).toBeAttached({ timeout: 15_000 })
      await page.keyboard.press('Escape')
      await page.getByTestId(`week-block-${tomorrow}-w2`).hover()
      await shot(page, '1.38.2-A.1-3-tydzien-znaki')
      // Yesterday (the week before when today is a Monday): a day gone by – no mark.
      if (!(await page.getByTestId(`week-col-${yesterday}`).count())) await page.getByTestId('week-prev').click()
      await expect(page.getByTestId(`week-block-${yesterday}-y1`)).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId(`week-block-${yesterday}-y1-cost-changed`)).toHaveCount(0)
      await shot(page, '1.38.2-A.1-4-tydzien-wczoraj-bez-znaku')

      // „3 dni”: tomorrow's marks too.
      await page.getByTestId('week-mode-3days').click()
      for (let i = 0; i < 8 && !(await page.getByTestId(`week-col-${tomorrow}`).count()); i++) await page.getByTestId('three-next').click()
      await expect(page.getByTestId(`week-block-${tomorrow}-w1-cost-changed`)).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId(`week-block-${tomorrow}-w2-cost-changed`)).toBeAttached()
      await shot(page, '1.38.2-A.1-5-3dni-znaki')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-A.2 „Przywróć z szablonu” w okienku kosztu, „Cofnij” i Ctrl+Z; blok spoza szablonu – bez przycisku', async () => {
  const at = runDayAt()
  const dataDir = tmp('a2')
  const { today } = seedAwake(dataDir, [{ id: 'u', categoryId: 'analiza', startMin: hm(18, 30), durationMin: 30, fixed: false, origin: 'user', name: 'Własny' }], { at })
  const { name } = seedTemplate(dataDir)
  const id = templateBlockId(today, 'zwykly', 'tb1')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      const label = page.getByTestId(`block-${id}-cost`)
      const mark = page.getByTestId(`block-${id}-cost-changed`)
      await expect(label).toHaveText('4 · 0 · 1 · 0', { timeout: 30_000 })
      await label.scrollIntoViewIfNeeded()
      await settle(page)
      await label.click()
      await expect(page.getByTestId('cost-pop-restore')).toHaveCount(0)
      await page.getByTestId('cost-pop-head-plus').click()
      await expect(mark).toHaveText('*', { timeout: 15_000 })
      await expect(page.getByTestId('cost-pop-restore')).toHaveText(`Przywróć z szablonu „${name}” (4·0·1·0)`)
      await shot(page, '1.38.2-A.2-1-przycisk-przywroc')
      await page.getByTestId('cost-pop-restore').click()
      await expect(label).toHaveText('4 · 0 · 1 · 0', { timeout: 15_000 })
      await expect(mark).toHaveCount(0)
      const toast = page.getByRole('status').filter({ hasText: `Przywrócono koszt z szablonu „${name}”` })
      await expect(toast).toBeVisible()
      await expect(toast.getByTestId('toast-action')).toHaveText('Cofnij')
      await shot(page, '1.38.2-A.2-2-dymek-przywrocono')
      await toast.getByTestId('toast-action').click()
      await expect(label).toHaveText('*5 · 0 · 1 · 0', { timeout: 15_000 })
      // Again, „Cofnij” by Ctrl+Z this time (the window closed, the focus on the page).
      await expect(page.getByTestId('cost-pop-restore')).toBeVisible()
      await page.getByTestId('cost-pop-restore').click()
      await expect(label).toHaveText('4 · 0 · 1 · 0', { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await page.getByTestId('today').click({ position: { x: 5, y: 5 } }).catch(() => undefined)
      await page.keyboard.press('Control+z')
      await expect(label).toHaveText('*5 · 0 · 1 · 0', { timeout: 15_000 })
      // A block not of a template: no „Przywróć z szablonu”, „Jak podkategoria” instead.
      const ul = page.getByTestId('block-u-cost')
      await ul.scrollIntoViewIfNeeded()
      await settle(page)
      await ul.click()
      await page.getByTestId('cost-pop-head-plus').click()
      await expect(page.getByTestId('cost-pop-restore')).toHaveCount(0)
      await expect(page.getByTestId('cost-pop-reset')).toContainText('Jak podkategoria')
      await shot(page, '1.38.2-A.2-3-blok-wlasny-jak-podkategoria')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-A.3 „Przywróć długość z szablonu” w panelu bloku, „Cofnij”; bez zmiany – bez przycisku', async () => {
  const at = runDayAt()
  const dataDir = tmp('a3')
  const { today } = seedAwake(dataDir, [], { at })
  const { name } = seedTemplate(dataDir)
  const id = templateBlockId(today, 'zwykly', 'tb1')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const tile = page.getByTestId(`block-${id}`)
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.scrollIntoViewIfNeeded()
      await openBlock(tile)
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h')
      await expect(page.getByTestId('block-length-restore')).toHaveCount(0)
      await page.getByTestId('block-duration').fill('1 h 30 min')
      await page.getByTestId('block-duration').press('Enter')
      await expect.poll(() => blocksOf(dataDir, today).find((b) => b.id === id)?.durationMin, { timeout: 15_000 }).toBe(90)
      const restore = page.getByTestId('block-length-restore')
      await expect(restore).toHaveText(`Przywróć długość z szablonu „${name}” (1 h)`, { timeout: 15_000 })
      await shot(page, '1.38.2-A.3-1-przycisk')
      await restore.click()
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h', { timeout: 15_000 })
      await expect.poll(() => blocksOf(dataDir, today).find((b) => b.id === id)?.durationMin ?? 60, { timeout: 15_000 }).toBe(60)
      await expect(restore).toHaveCount(0)
      const toast = page.getByRole('status').filter({ hasText: `Przywrócono długość z szablonu „${name}”` })
      await expect(toast).toBeVisible()
      await shot(page, '1.38.2-A.3-2-dymek')
      await toast.getByTestId('toast-action').click()
      await expect.poll(() => blocksOf(dataDir, today).find((b) => b.id === id)?.durationMin, { timeout: 15_000 }).toBe(90)
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h 30 min', { timeout: 15_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-A.4 + A.5 „Zapisz koszty na stałe w źródłach” (Dziś i Tydzień), wyłączona bez zmian, „Cofnij” i Ctrl+Z', async () => {
  const at = runDayAt()
  const dataDir = tmp('a4')
  const base = rdFrom(undefined)
  const sameAnaliza = settingsOn(base.settings, '2026-01-01').categories.analiza!.costs
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'own', categoryId: 'analiza', startMin: hm(18, 30), durationMin: 30, fixed: false, origin: 'user', name: 'Własny', costs: { head: 6, emotions: 0, senses: 0, body: 0 } },
      { id: 'same', categoryId: 'analiza', startMin: hm(19, 15), durationMin: 30, fixed: false, origin: 'user', name: 'Bez zmiany', costs: sameAnaliza },
      { id: 'same2', categoryId: 'analiza', startMin: hm(20), durationMin: 30, fixed: false, origin: 'user', name: 'Bez zmiany 2' }
    ],
    { at }
  )
  const { name, from, file } = seedTemplate(dataDir)
  // Tomorrow an ordinary day without sessions: the template's blocks stand alone in the week's column.
  write(dataDir, paths.day(addDays(today, 1)), { schema: 1, date: addDays(today, 1), dayType: 'zwykly', wakeMin: 12 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((x) => [x.id, 'no'])) })
  const tb1 = templateBlockId(today, 'zwykly', 'tb1')
  const tb2 = templateBlockId(today, 'zwykly', 'tb2')
  const appNow = clockFrom(at)
  const yesterday = addDays(today, -1)
  const analiza = (date: string) => settingsOn(rdFrom(JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8'))).settings, date, appNow()).categories.analiza!.costs
  const before = analiza(today)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId(`block-${tb1}`)).toBeVisible({ timeout: 30_000 })
      // The costs of the two template blocks changed in the day („+” of the head).
      for (const id of [tb1, tb2]) {
        const label = page.getByTestId(`block-${id}-cost`)
        await label.scrollIntoViewIfNeeded()
        await settle(page)
        await label.click()
        await page.getByTestId('cost-pop-head-plus').click()
        await expect(page.getByTestId(`block-${id}-cost-changed`)).toBeVisible({ timeout: 15_000 })
        await page.keyboard.press('Escape')
      }
      // Only unchanged blocks selected – the entry off with the reason.
      await ctrlClick(page, 'block-same')
      await ctrlClick(page, 'block-same2')
      await rightClick(page, 'block-same2')
      const entry = page.getByTestId('block-menu-cost-sources')
      await expect(entry).toHaveAttribute('aria-disabled', 'true')
      const why = (await entry.getAttribute('aria-description')) ?? ''
      expect(why.length).toBeGreaterThan(5)
      test.info().annotations.push({ type: 'why-off', description: why })
      await shot(page, '1.38.2-A.4-1-pozycja-wylaczona')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      // tb1, tb2, own and one without change – the entry right under „Koszt…”.
      await ctrlClick(page, `block-${tb1}`)
      await ctrlClick(page, `block-${tb2}`)
      await ctrlClick(page, 'block-own')
      await ctrlClick(page, 'block-same')
      await rightClick(page, 'block-same')
      await expect(page.getByTestId('block-menu')).toHaveAttribute('aria-label', 'Zmień 4 bloki')
      const order = await page.getByTestId('block-menu').locator('[data-testid^="block-menu-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
      const iCost = order.indexOf('block-menu-cost')
      expect(order[iCost + 1]).toBe('block-menu-cost-sources')
      await shot(page, '1.38.2-A.4-2-menu')
      await page.getByTestId('block-menu-cost-sources').click()
      const line = page.getByTestId('group-line-today')
      await expect(line).toContainText(`Zapisano 3 koszty: 2 w szablonie „${name}”, 1 w podkategorii „Analiza” · pominięto 1: bez zmiany`, { timeout: 15_000 })
      await expect(page.getByTestId('group-line-today-undo')).toHaveText('Cofnij')
      await expect(page.getByTestId(`block-${tb1}-cost-changed`)).toHaveCount(0, { timeout: 15_000 })
      await expect(page.getByTestId(`block-${tb2}-cost-changed`)).toHaveCount(0)
      await expect(page.getByTestId('block-own-cost-changed')).toHaveCount(0)
      await shot(page, '1.38.2-A.4-3-linia-zapisano')
      // The sources: the template's blocks from today (5·0·1·0, 3·2·0·0), Analiza from today 6·0·0·0, yesterday as before.
      // costsFrom: the days until today keep the old cost (steps … until today), from today the new one.
      expect(tplBlock(file, from, 'tb1')).toMatchObject({ costs: { head: 5, emotions: 0, senses: 1, body: 0 }, costsFrom: { steps: [{ costs: { head: 4, emotions: 0, senses: 1, body: 0 }, until: today }] } })
      expect(tplBlock(file, from, 'tb2')).toMatchObject({ costs: { head: 3, emotions: 2, senses: 0, body: 0 }, costsFrom: { steps: [{ costs: { head: 2, emotions: 2, senses: 0, body: 0 }, until: today }] } })
      expect(analiza(today)).toEqual({ head: 6, emotions: 0, senses: 0, body: 0 })
      expect(analiza(yesterday)).toEqual(before)
      // „Tydzień”: tomorrow's template block with the new cost.
      const tomorrow = addDays(today, 1)
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const tmr = templateBlockId(tomorrow, 'zwykly', 'tb1')
      await expect(page.getByTestId(`week-block-${tomorrow}-${tmr}-cost`)).toContainText('5', { timeout: 30_000 })
      const tmrText = (await page.getByTestId(`week-block-${tomorrow}-${tmr}-cost`).textContent()) ?? ''
      test.info().annotations.push({ type: 'tomorrow-cost', description: tmrText })
      await shot(page, '1.38.2-A.4-4-tydzien-jutro-nowy-koszt')
      // A.5: „Cofnij” of the line – the sources as before, the marks back.
      await page.getByTestId('nav-today').click()
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => tplBlock(file, from, 'tb1').costs, { timeout: 15_000 }).toEqual({ head: 4, emotions: 0, senses: 1, body: 0 })
      expect(tplBlock(file, from, 'tb2').costs).toEqual({ head: 2, emotions: 2, senses: 0, body: 0 })
      await expect.poll(() => analiza(today), { timeout: 15_000 }).toEqual(before)
      await expect(page.getByTestId(`block-${tb1}-cost-changed`)).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('block-own-cost-changed')).toBeVisible()
      await shot(page, '1.38.2-A.5-1-po-cofnij')

      // A.4 in „Tydzień”: tomorrow's two template blocks changed there, selected, the entry – the line of the week.
      await page.getByTestId('nav-week').click()
      const tmr2 = templateBlockId(tomorrow, 'zwykly', 'tb2')
      for (const id of [tmr, tmr2]) {
        const label = page.getByTestId(`week-block-${tomorrow}-${id}-cost`)
        await label.evaluate((el) => el.scrollIntoView({ block: 'center' }))
        await settle(page)
        await page.getByTestId(`week-block-${tomorrow}-${id}`).hover()
        await label.click()
        await page.getByTestId('cost-pop-head-plus').click()
        await expect(page.getByTestId(`week-block-${tomorrow}-${id}-cost-changed`)).toBeAttached({ timeout: 15_000 })
        await page.keyboard.press('Escape')
      }
      await ctrlClick(page, `week-block-${tomorrow}-${tmr}`)
      await ctrlClick(page, `week-block-${tomorrow}-${tmr2}`)
      await rightClick(page, `week-block-${tomorrow}-${tmr2}`)
      await shot(page, '1.38.2-A.4-5a-tydzien-menu')
      test.info().annotations.push({ type: 'week-menu', description: (await page.getByTestId('block-menu').getAttribute('aria-label')) ?? '' })
      await expect(page.getByTestId('block-menu')).toHaveAttribute('aria-label', 'Zmień 2 bloki')
      await page.getByTestId('block-menu-cost-sources').click()
      const wline = page.getByTestId('group-line-week')
      await expect(wline).toContainText(`Zapisano 2 koszty: 2 w szablonie „${name}”`, { timeout: 15_000 })
      await shot(page, '1.38.2-A.4-5-tydzien-linia')
      expect(tplBlock(file, from, 'tb1')).toMatchObject({ costs: { head: 5, emotions: 0, senses: 1, body: 0 } })
      // Ctrl+Z – the same „Cofnij”.
      await page.getByTestId('week').click({ position: { x: 3, y: 3 } }).catch(() => undefined)
      await page.keyboard.press('Control+z')
      await expect.poll(() => tplBlock(file, from, 'tb1').costs, { timeout: 15_000 }).toEqual({ head: 4, emotions: 0, senses: 1, body: 0 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-A.6 dwa bloki jednego źródła z różnymi kosztami – pozycja wyłączona; z trzecim zapis tylko jego', async () => {
  const at = runDayAt()
  const dataDir = tmp('a6')
  const appNow = clockFrom(at)
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'a1', categoryId: 'analiza', startMin: hm(16), durationMin: 30, fixed: false, origin: 'user', name: 'A1', costs: { head: 4, emotions: 0, senses: 0, body: 0 } },
      { id: 'a2', categoryId: 'analiza', startMin: hm(16, 45), durationMin: 30, fixed: false, origin: 'user', name: 'A2', costs: { head: 6, emotions: 0, senses: 0, body: 0 } },
      { id: 'n1', categoryId: 'nauka', startMin: hm(17, 30), durationMin: 30, fixed: false, origin: 'user', name: 'N1', costs: { head: 1, emotions: 1, senses: 1, body: 1 } }
    ],
    { at }
  )
  const cats = () => settingsOn(rdFrom(JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8'))).settings, today, appNow()).categories
  const before = cats()
  const naukaName = rdFrom(undefined).categories.nauka!.name
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-a1')).toBeVisible({ timeout: 30_000 })
      await ctrlClick(page, 'block-a1')
      await ctrlClick(page, 'block-a2')
      await rightClick(page, 'block-a2')
      const entry = page.getByTestId('block-menu-cost-sources')
      await expect(entry).toHaveAttribute('aria-disabled', 'true')
      await expect(entry).toHaveAttribute('aria-description', 'Bloki jednego źródła mają różne koszty – zapisz je pojedynczo w okienku kosztu')
      await shot(page, '1.38.2-A.6-1-wylaczona-rozne-koszty')
      await page.keyboard.press('Escape')
      await ctrlClick(page, 'block-n1')
      await rightClick(page, 'block-n1')
      await expect(page.getByTestId('block-menu')).toHaveAttribute('aria-label', 'Zmień 3 bloki')
      await page.getByTestId('block-menu-cost-sources').click()
      await expect(page.getByTestId('group-line-today')).toContainText(`Zapisano 1 koszt: 1 w podkategorii „${naukaName}” · pominięto 2: różne koszty`, { timeout: 15_000 })
      await shot(page, '1.38.2-A.6-2-linia-zapisano-1')
      await expect.poll(() => cats().nauka!.costs, { timeout: 15_000 }).toEqual({ head: 1, emotions: 1, senses: 1, body: 1 })
      expect(cats().analiza!.costs).toEqual(before.analiza!.costs)
      await expect(page.getByRole('status').filter({ hasText: 'Bez zmian' })).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-A.7 „Długość domyślna” podkategorii – „od dziś”, nowy blok w „Dziś” i okienko „Tygodnia”; puste – brak; 2 min odrzucone', async () => {
  const at = runDayAt()
  const dataDir = tmp('a7')
  const appNow = clockFrom(at)
  const { today } = seedAwake(dataDir, [], { at })
  const analizaMin = () => settingsOn(rdFrom(JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8'))).settings, today, appNow()).categories.analiza!.defaultMin
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      const row = page.locator('[data-testid="category-row"][data-category="analiza"]')
      const field = row.getByTestId('category-default-length')
      await field.scrollIntoViewIfNeeded()
      await expect(row.getByTestId('field-default-length')).toContainText('od dziś')
      // 2 min – refused, nothing saved.
      await field.fill('2')
      await field.press('Enter')
      await expect(field).toHaveAttribute('aria-invalid', 'true', { timeout: 5_000 })
      await shot(page, '1.38.2-A.7-1-2-min-odrzucone')
      expect(analizaMin() ?? null).toBeNull()
      await field.fill('90')
      await field.press('Enter')
      await expect.poll(() => analizaMin(), { timeout: 15_000 }).toBe(90)
      await expect(field).toHaveValue('1 h 30 min')
      await shot(page, '1.38.2-A.7-2-pole-90-od-dzis')
      // „Dziś”: Ctrl+N – 1 h, „Analiza” – 1 h 30 min.
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('today')).toBeVisible()
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h')
      await page.getByTestId('block-category').selectOption('analiza')
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h 30 min', { timeout: 15_000 })
      await shot(page, '1.38.2-A.7-3-dzis-nowy-blok-analiza')
      await page.keyboard.press('Escape')
      // „Tydzień”: a click on an empty place of next week's Wednesday – the small window; „Analiza” – 1 h 30 min.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await page.getByTestId('week-next').click()
      const wed = addDays(today, 7 - ((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7) + 2)
      const col = page.getByTestId(`week-col-${wed}`)
      await expect(col).toBeVisible({ timeout: 30_000 })
      // A free hour of the column (no block within 1 h 30 min of it).
      const free = await page.evaluate((d) => {
        const col = document.querySelector(`[data-testid="week-col-${d}"]`)!.getBoundingClientRect()
        const blocks = [...document.querySelectorAll(`[data-testid^="week-block-${d}-"]`)].map((e) => { const r = e.getBoundingClientRect(); return [r.top - col.top, r.bottom - col.top] })
        for (const label of document.querySelectorAll('[data-testid^="week-hour-"]')) {
          const hour = Number(label.getAttribute('data-testid')!.slice('week-hour-'.length))
          const r = label.getBoundingClientRect()
          const y = r.top + r.height / 2 - col.top
          if (hour < 360 || y + 80 > col.height) continue
          if (blocks.some(([a, b]) => a! < y + 80 && b! > y - 8)) continue
          return hour
        }
        return null
      }, wed)
      expect(free).not.toBeNull()
      const label = page.getByTestId(`week-hour-${free}`)
      await label.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const lb = (await label.boundingBox())!
      const cb = (await col.boundingBox())!
      await page.mouse.click(cb.x + cb.width / 2, lb.y + lb.height / 2)
      await expect(page.getByTestId('week-new')).toBeVisible({ timeout: 15_000 })
      const before = await page.getByTestId('week-new-duration').inputValue()
      await page.getByTestId('week-new-category').selectOption('analiza')
      await expect(page.getByTestId('week-new-duration')).toHaveValue('1 h 30 min', { timeout: 15_000 })
      test.info().annotations.push({ type: 'week-before', description: before })
      await shot(page, '1.38.2-A.7-4-tydzien-okienko-analiza')
      await page.keyboard.press('Escape')
      // The field cleared – no default length again.
      await page.getByTestId('nav-settings').click()
      await field.scrollIntoViewIfNeeded()
      await field.fill('')
      await field.press('Enter')
      await expect.poll(() => analizaMin() ?? null, { timeout: 15_000 }).toBeNull()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
