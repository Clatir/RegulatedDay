// RD-pc19: 1.46.0-NS.1, NS.2 – „Pokaż na skali” from a tile's cost („Dziś”, „Tydzień”, „Szablony”), the source (subcategory) choice, Settings,
// „Rutyny” and ✎ of the block's panel (the form gets the numbers, the others save at once).
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'
import { pause, shot, SHOTS } from './helpers'

type Costs = { head: number; emotions: number; senses: number; body: number }
type SettingsEntry = { from: string; at: number | null; patch: { categories?: Record<string, { costs?: Partial<Costs>; variants?: unknown }> } }
const settingsOf = (dir: string): SettingsEntry[] => {
  try {
    return (JSON.parse(readFileSync(join(dir, paths.settings), 'utf8')) as { settings?: SettingsEntry[] }).settings ?? []
  } catch {
    return []
  }
}
const lastCosts = (dir: string, id: string) => [...settingsOf(dir)].reverse().find((s) => s.patch.categories?.[id]?.costs)

async function openScaleFromTile(page: Page, testId: string): Promise<void> {
  const label = page.getByTestId(testId)
  await expect(label).toBeVisible({ timeout: 20_000 })
  await label.scrollIntoViewIfNeeded()
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  await label.click()
  await expect(page.getByTestId('on-scale-open')).toHaveText('Pokaż na skali')
  await page.getByTestId('on-scale-open').click()
  await expect(page.getByTestId('on-scale')).toBeVisible()
}

test('1.46.0-NS.1 NS.2: „Pokaż na skali” – Dziś (źródło), Tydzień, Szablony, Ustawienia, Rutyny, ✎ podkategorii', async () => {
  test.setTimeout(400_000)
  const at = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc19-ns-'))
  const blocksOf = () => (JSON.parse(readFileSync(join(dataDir, paths.day(today)), 'utf8')) as { blocks: Array<{ id: string; costs?: Costs | null }> }).blocks
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'ne', categoryId: 'analiza', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user', name: 'Analiza A' },
      { id: 'n2', categoryId: 'analiza', startMin: 24 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Analiza B' },
      { id: 'n3', categoryId: 'analiza', startMin: 22 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Analiza własna', costs: { head: 5, emotions: 5, senses: 5, body: 0 } },
      { id: 'k1', categoryId: 'inne', startMin: 18 * 60, durationMin: 60, fixed: false, origin: 'user', name: 'Inne K' }
    ],
    { at }
  )
  mkdirSync(join(dataDir, 'routines'), { recursive: true })
  writeFileSync(join(dataDir, paths.record('routine', 'poranek')), JSON.stringify({ schema: 1, id: 'poranek', name: 'Poranek', archived: false, worse: [], normal: [{ id: 'a', name: 'Prysznic', min: 10 }, { id: 'b', name: 'Śniadanie', min: 20 }] }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  const soft: string[] = []
  const check = (ok: boolean, what: string) => {
    console.log(`${ok ? 'OK ' : 'ZLE'} ${what}`)
    if (!ok) soft.push(what)
  }
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('block-ne')).toBeVisible({ timeout: 30_000 })
      const dialog = page.getByTestId('on-scale')

      // NS.1 „Dziś”: the dialog, then the source (subcategory) – every block of it without its own cost; the block with its own cost stays.
      const tileBefore = { n2: await page.getByTestId('block-n2-cost').innerText(), n3: await page.getByTestId('block-n3-cost').innerText() }
      await openScaleFromTile(page, 'block-ne-cost')
      console.log('NS.1 tytuł:', await page.getByTestId('on-scale-title').innerText())
      check((await page.getByTestId('on-scale-title').innerText()).startsWith('Na skali: '), 'NS.1: okno „Na skali: <nazwa>”')
      const target = page.getByTestId('on-scale-target').locator('[role="slider"]')
      const was = Number(await target.getAttribute('aria-valuenow'))
      await expect(target).toBeFocused()
      await page.keyboard.press('ArrowRight')
      await expect(page.getByTestId('on-scale-choice')).toBeVisible()
      console.log('NS.1 wybór:', (await page.getByTestId('on-scale-choice').innerText()).replace(/\n/g, ' | '))
      await page.getByTestId('on-scale-choice-source').check()
      // A click beside the dialog with changes does not close it.
      await page.mouse.click(4, 4)
      await pause(400)
      check((await dialog.count()) === 1, 'NS.1: klik obok okna przy zmianach go nie zamyka')
      await dialog.screenshot({ path: join(SHOTS, '1.46.0-NS.1-01-okno-dzis-zrodlo.png') })
      await page.getByTestId('on-scale-save').click()
      await expect(dialog).toHaveCount(0)
      await expect.poll(() => lastCosts(dataDir, 'analiza')?.patch.categories?.analiza?.costs?.head, { timeout: 15_000 }).toBe(was + 1)
      console.log('NS.1 ustawienia analiza:', JSON.stringify(lastCosts(dataDir, 'analiza')))
      const n3 = blocksOf().find((b) => b.id === 'n3')!
      check(JSON.stringify(n3.costs) === JSON.stringify({ head: 5, emotions: 5, senses: 5, body: 0 }), 'NS.1: blok z własnym kosztem nietknięty przy zapisie podkategorii')
      check(blocksOf().find((b) => b.id === 'ne')!.costs == null && blocksOf().find((b) => b.id === 'n2')!.costs == null, 'NS.1: bloki bez własnego kosztu bez kosztu w pliku (idą za podkategorią)')
      const line = await page.getByTestId('group-line-today').innerText().catch(() => '-')
      console.log('NS.1 linia:', line.replace(/\n/g, ' '), '| kafle przed:', JSON.stringify(tileBefore), 'po:', await page.getByTestId('block-n2-cost').innerText(), await page.getByTestId('block-n3-cost').innerText())
      await shot(page, '1.46.0-NS.1-02-po-zapisie-zrodla')
      // „Cofnij”.
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => lastCosts(dataDir, 'analiza')?.patch.categories?.analiza?.costs?.head ?? null, { timeout: 15_000 }).not.toBe(was + 1)
      check(true, 'NS.1: „Cofnij” zapisu źródła')
      // Esc discards.
      await openScaleFromTile(page, 'block-ne-cost')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      check(lastCosts(dataDir, 'analiza')?.patch.categories?.analiza?.costs?.head !== was + 1, 'NS.1: Esc porzuca')

      // „Tydzień”.
      await page.getByTestId('nav-week').click()
      await openScaleFromTile(page, `week-block-${today}-ne-cost`)
      check((await page.getByTestId('on-scale-title').innerText()).startsWith('Na skali: '), 'NS.1: okno z kafelka „Tygodnia”')
      await dialog.screenshot({ path: join(SHOTS, '1.46.0-NS.1-03-okno-tydzien.png') })
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)

      // „Szablony”.
      await page.getByTestId('nav-templates').click()
      await page.getByText('Dzień zwykły', { exact: true }).first().click()
      const tplCost = page.getByTestId('template-timeline').locator('[data-testid^="block-"][data-testid$="-cost"]').first()
      await expect(tplCost).toBeVisible({ timeout: 15_000 })
      const tplId = await tplCost.getAttribute('data-testid')
      await openScaleFromTile(page, tplId!)
      check((await page.getByTestId('on-scale-title').innerText()).startsWith('Na skali: '), 'NS.1: okno z kafelka „Szablonów”')
      await dialog.screenshot({ path: join(SHOTS, '1.46.0-NS.1-04-okno-szablony.png') })
      await page.keyboard.press('Escape')

      // NS.2: Settings – a subcategory row and a variant row (also „jak podkategoria”).
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-categories').click()
      const catBtns = await page.getByTestId('category-on-scale').count()
      const sprawy = page.locator('[data-testid="category-row"][data-category="sprawy"]')
      await sprawy.scrollIntoViewIfNeeded()
      await sprawy.getByTestId('category-more').click()
      await pause(600)
      const varBtns = await page.getByTestId('variant-on-scale').count()
      await shot(page, '1.46.0-NS.2-00-ustawienia-warianty')
      console.log('NS.2 przyciski w Ustawieniach – podkategorie:', catBtns, 'warianty:', varBtns)
      check(catBtns > 0 && varBtns > 0, 'NS.2: przycisk przy podkategorii i przy wariancie')
      const vb = page.getByTestId('variant-on-scale').first()
      await vb.scrollIntoViewIfNeeded()
      await vb.click()
      await expect(dialog).toBeVisible()
      console.log('NS.2 okno wariantu:', await page.getByTestId('on-scale-title').innerText())
      await dialog.screenshot({ path: join(SHOTS, '1.46.0-NS.2-01-okno-wariant.png') })
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)

      // NS.2: „Rutyny” – the routine's cost.
      await page.getByTestId('nav-routines').click()
      await pause(1000)
      if ((await page.getByTestId('routine-item').count()) > 0) await page.getByTestId('routine-item').first().click()
      await pause(800)
      const rc = page.getByTestId('routine-cost').first()
      if ((await rc.count()) > 0) {
        await rc.scrollIntoViewIfNeeded()
        await rc.click()
        const has = await page.getByTestId('on-scale-open').count()
        console.log('NS.2 Rutyny – „Pokaż na skali” w okienku kosztu:', has)
        check(has > 0, 'NS.2: przycisk przy koszcie rutyny')
        if (has) {
          await page.getByTestId('on-scale-open').click()
          await expect(dialog).toBeVisible()
          await dialog.screenshot({ path: join(SHOTS, '1.46.0-NS.2-02-okno-rutyna.png') })
          await page.keyboard.press('Escape')
        }
      } else {
        console.log('NS.2 Rutyny: brak rutyny w danych domyślnych')
        await shot(page, '1.46.0-NS.2-02-rutyny')
      }

      // NS.2: the block's panel → ✎ of the subcategory → „Pokaż na skali”: its numbers back to the form, another event saved at once.
      await page.getByTestId('nav-today').click()
      await page.getByTestId('block-k1').scrollIntoViewIfNeeded()
      await page.getByTestId('block-k1').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.getByTestId('edit-category').click()
      const form = page.getByTestId('edit-category-window')
      await expect(form).toBeVisible()
      const head0 = Number(await page.getByTestId('new-cost-head').inputValue())
      await expect(page.getByTestId('new-cost-on-scale')).toBeVisible()
      await page.getByTestId('new-cost-on-scale').click()
      await expect(dialog).toBeVisible()
      console.log('NS.2 okno z formularza:', await page.getByTestId('on-scale-title').innerText())
      const t2 = page.getByTestId('on-scale-target').locator('[role="slider"]')
      await t2.focus()
      await page.keyboard.press('ArrowRight')
      const other = page.getByTestId('on-scale-list').locator('[data-axis="c:sesja"]')
      const otherWas = Number(await other.getAttribute('aria-valuenow'))
      await other.focus()
      await page.keyboard.press('ArrowRight')
      await dialog.screenshot({ path: join(SHOTS, '1.46.0-NS.2-03-okno-z-formularza.png') })
      await page.getByTestId('on-scale-save').click()
      await expect(dialog).toHaveCount(0)
      await expect(form).toBeVisible()
      const head1 = Number(await page.getByTestId('new-cost-head').inputValue())
      console.log('NS.2 formularz głowa:', head0, '→', head1)
      check(head1 === head0 + 1, 'NS.2: formularz dostaje liczby z okna')
      await expect.poll(() => lastCosts(dataDir, 'sesja')?.patch.categories?.sesja?.costs?.head ?? null, { timeout: 15_000 }).toBe(otherWas + 1)
      check(lastCosts(dataDir, 'inne') == null, 'NS.2: liczby edytowanej podkategorii nie zapisane przez okno (zapisze je formularz)')
      const toastText = await page.getByTestId('toast').allInnerTexts()
      console.log('NS.2 dymki po zapisie okna:', JSON.stringify(toastText), '| linia:', await page.getByTestId('group-line-today').innerText().catch(() => '-'))
      await shot(page, '1.46.0-NS.2-04-po-zapisie-okna')
      await page.getByTestId('new-thing-save').click()
      await expect(form).toHaveCount(0)
      await expect.poll(() => lastCosts(dataDir, 'inne')?.patch.categories?.inne?.costs?.head ?? null, { timeout: 15_000 }).toBe(head0 + 1)
      const s = settingsOf(dataDir)
      console.log('NS.2 ustawienia:', JSON.stringify(s.map((x) => [x.from, Object.keys(x.patch.categories ?? {}), JSON.stringify(x.patch.categories)])))
      check(lastCosts(dataDir, 'sesja')?.patch.categories?.sesja?.costs?.head === otherWas + 1, 'NS.2: zapis formularza nie przykrywa zapisu okna (sesja zostaje)')
      check(lastCosts(dataDir, 'inne')?.from === today, 'NS.2: podkategoria z formularza od dziś')
    })
    console.log('ZLE:', JSON.stringify(soft))
    console.log('errors:', errors)
    expect(soft).toEqual([])
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
