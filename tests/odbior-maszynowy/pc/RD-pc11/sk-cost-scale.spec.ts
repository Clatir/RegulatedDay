// RD-pc11 SK1.1–SK1.3, SK2.1: „Przelicz koszty ×N” (D566, D567, D568 – range ±100, T2431 – own factor) walked in the built app.
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { templateJson } from '../../../../src/shared/model/defaults'
import { planBlock } from '../../../../src/shared/model/plan'
import { settingsOn } from '../../../../src/shared/model/settings'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { c, dayBlock, NOW, readJson, shot, TODAY, TOMORROW, tmp, write, type Costs } from './helpers'

type Change = { from: string; at: number | null; patch: { categories?: Record<string, { costs?: Costs; variants?: Array<{ id: string; costs?: Costs | null }> }> } }
const changes = (dir: string) => readJson<{ settings: Change[] }>(dir, paths.settings).settings
const rdText = (dir: string) => JSON.stringify(readJson(dir, paths.settings))
const FIRST = addDays(TODAY, -30)
const FUTURE = addDays(TODAY, 3)
const PAST = addDays(TODAY, -2)

function seed(prefix: string) {
  const dir = tmp(prefix)
  const own = (id: string, startMin: number, costs: Costs, name: string, fixed = false) => ({ id, categoryId: 'inne', startMin, durationMin: 60, fixed, costs, name })
  // Today: a passed fixed block (08:00, never started – its window gone: `windowPassed`), the block of now (11:30) to be started, an unbegun one at 15:00 – each with an own cost.
  seedAwake(dir, [own('passed', 8 * 60, c(4, 0, 0, 0), 'Minięty', true), own('run', 11 * 60 + 30, c(4, 0, 0, 0), 'Trwający'), own('later', 15 * 60, c(4, 0, 0, 0), 'Później')], { at: NOW })
  write(dir, paths.day(FUTURE), { schema: 1, date: FUTURE, dayType: 'zwykly', blocks: [own('fut', 10 * 60, c(60, 0, 0, 0), 'Przyszły')] })
  write(dir, paths.day(PAST), { schema: 1, date: PAST, dayType: 'zwykly', blocks: [own('old', 10 * 60, c(4, 0, 0, 0), 'Miniony')] })
  write(dir, paths.record('routine', 'r1'), { schema: 1, id: 'r1', name: 'Poranek', normal: [], worse: [], costs: c(2, 1, 0, 0) })
  const block = planBlock({ id: 'tb', categoryId: 'inne', durationMin: 30, startMin: 600, origin: 'template', costs: c(2, 0, 0, 0), name: 'Blok szablonu' })
  write(dir, paths.record('template', 't1'), templateJson({ id: 't1', name: 'Mój szablon', dayType: 'wolne', weekdays: [], archived: false, versions: [{ from: FIRST, blocks: [block], budgetMin: null, maxMin: null }] }))
  return dir
}

async function openSettingsCategories(page: Page) {
  await page.getByTestId('nav-settings').click()
  await page.getByTestId('toc-settings-categories').click()
  await expect(page.getByTestId('settings-categories')).toBeVisible()
}

test('SK1.1 okno „Przelicz koszty ×N” z Ustawień i Ctrl+K – domyślnie ×2, pule, zakres, podgląd „przed → po”, przycięte, ×1, Esc/Anuluj', async () => {
  const dir = seed('sk11')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await openSettingsCategories(page)
      const before = rdText(dir)
      await page.getByTestId('cost-scale-open').click()
      const dlg = page.getByTestId('cost-scale-dialog')
      await expect(dlg).toBeVisible()
      await expect(page.getByTestId('cost-scale-factor')).toHaveValue('2')
      for (const p of ['head', 'emotions', 'senses', 'body']) await expect(page.getByTestId(`cost-scale-pool-${p}`)).toBeChecked()
      for (const s of ['categories', 'variants', 'routines', 'blocks', 'templates']) await expect(page.getByTestId(`cost-scale-scope-${s}`)).toBeChecked()
      await expect(page.getByTestId('cost-scale-pools')).toContainText('G – głowa')
      await expect(page.getByTestId('cost-scale-count')).toContainText(/Zmieni się \d+ koszt/)
      const items = page.getByTestId('cost-scale-item')
      const n = await items.count()
      expect(n).toBeGreaterThan(3)
      // Every row: „a · b · c · d → e · f · g · h”, and never the same before and after.
      for (let i = 0; i < n; i++) {
        const t = (await items.nth(i).getByTestId('cost-scale-change').innerText()).trim()
        const m = t.match(/^(-?\d+|−\d+) · (-?\d+|−\d+) · (-?\d+|−\d+) · (-?\d+|−\d+) → (-?\d+|−\d+) · (-?\d+|−\d+) · (-?\d+|−\d+) · (-?\d+|−\d+)$/)
        expect(m, `wiersz podglądu: ${t}`).not.toBeNull()
        const [a, b] = t.split(' → ')
        expect(a).not.toBe(b)
      }
      // The count says how many: the same as the rows, and one clipped (60 × 2 = 120 → 100).
      await expect(page.getByTestId('cost-scale-count')).toContainText('przycięte do ±100: 1')
      const fut = items.filter({ hasText: 'Przyszły' })
      await expect(fut).toContainText('60 · 0 · 0 · 0 → 100 · 0 · 0 · 0')
      await expect(fut.getByTestId('cost-scale-clipped')).toHaveText('przycięte (G)')
      // The passed day and today's blocks are not in it (from tomorrow).
      await expect(items.filter({ hasText: 'Miniony' })).toHaveCount(0)
      await expect(items.filter({ hasText: 'Później' })).toHaveCount(0)
      await shot(page, 'SK1.1-1-domyslnie-x2')

      // ×1,5, without G and without „szablony”.
      await page.getByTestId('cost-scale-factor').selectOption('1.5')
      await page.getByTestId('cost-scale-pool-head').uncheck()
      await page.getByTestId('cost-scale-scope-templates').uncheck()
      await expect(items.filter({ hasText: 'Przyszły' })).toHaveCount(0)
      await expect(items.filter({ hasText: 'Blok szablonu' })).toHaveCount(0)
      await expect(items.filter({ hasText: 'Analiza' }).first()).toContainText('9 · 3 · 3 · 0 → 9 · 5 · 5 · 0')
      await shot(page, 'SK1.1-2-x1,5-bez-G')

      // ×1 – „Nic się nie zmienia.”, „Przelicz” off.
      await page.getByTestId('cost-scale-factor').selectOption('1')
      await expect(page.getByTestId('cost-scale-count')).toHaveText('Nic się nie zmienia.')
      await expect(items).toHaveCount(0)
      await expect(page.getByTestId('cost-scale-apply')).toBeDisabled()
      await shot(page, 'SK1.1-3-x1')
      // Esc – closed, nothing saved.
      await page.keyboard.press('Escape')
      await expect(dlg).toHaveCount(0)
      expect(rdText(dir)).toBe(before)

      // Ctrl+K „Przelicz koszty ×N” – the same window; „Anuluj” saves nothing.
      await page.getByTestId('nav-today').click()
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search')).toBeVisible()
      await page.getByTestId('search-input').fill('Przelicz koszty')
      await expect(page.getByTestId('search-hit').first()).toContainText('Przelicz koszty ×N')
      await page.keyboard.press('Enter')
      await expect(dlg).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('cost-scale-factor')).toHaveValue('2')
      await shot(page, 'SK1.1-4-ctrl-k')
      await page.getByTestId('cost-scale-cancel').click()
      await expect(dlg).toHaveCount(0)
      expect(rdText(dir)).toBe(before)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SK1.2 „Przelicz” od jutra (×1,5, tylko G) i od dziś (×2, bloki) – podkategoria, warianty, rutyna, szablon, dni; minione i zaczęte bez zmian', async () => {
  const dir = seed('sk12')
  const defaults = settingsOn([], TOMORROW)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // Start the block of now (11:30–12:30).
      await openBlock(page.getByTestId('block-run'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-finish')).toBeVisible({ timeout: 15_000 })
      await page.keyboard.press('Escape')

      await openSettingsCategories(page)
      await expect(page.getByTestId('settings-from').getByRole('radio', { name: 'od jutra' })).toHaveAttribute('aria-checked', 'true')
      const n0 = changes(dir).length
      await page.getByTestId('cost-scale-open').click()
      await page.getByTestId('cost-scale-factor').selectOption('1.5')
      for (const p of ['emotions', 'senses', 'body']) await page.getByTestId(`cost-scale-pool-${p}`).uncheck()
      await expect(page.getByTestId('cost-scale-dialog')).toContainText('od jutra')
      await shot(page, 'SK1.2-1-od-jutra-podglad')
      await page.getByTestId('cost-scale-apply').click()
      await expect(page.getByTestId('cost-scale-dialog')).toHaveCount(0)
      await expect(page.getByTestId('group-line-settings')).toContainText('×1,5')
      // ONE dated change of the settings from tomorrow: Analiza 9 → 14 (13,5 – half away from zero); variants with own cost ×1,5, „jak podkategoria” without.
      await expect.poll(() => changes(dir).length).toBe(n0 + 1)
      const ch = changes(dir).at(-1)!
      expect([ch.from, ch.at]).toEqual([TOMORROW, null])
      expect(ch.patch.categories?.analiza?.costs).toEqual(c(14, 3, 3, 0))
      for (const [id, cat] of Object.entries(ch.patch.categories ?? {})) {
        for (const v of cat.variants ?? []) {
          const was = defaults.categories[id]?.variants.find((x) => x.id === v.id)
          if (!was?.costs) expect(v.costs ?? null, `wariant „jak podkategoria” ${id}/${v.id}`).toBeNull()
        }
      }
      // Today's settings unchanged (a change from tomorrow).
      expect(changes(dir).filter((x) => x.from <= TODAY && x.patch.categories?.analiza?.costs?.head === 14)).toHaveLength(0)
      // The routine at once.
      expect(readJson<{ costs: Costs }>(dir, paths.record('routine', 'r1')).costs).toEqual(c(3, 1, 0, 0))
      // The template: a new version from tomorrow, the earlier one kept.
      const tv = readJson<{ versions: Record<string, { blocks: Array<{ costs: Costs }> }> }>(dir, paths.record('template', 't1')).versions
      expect(Object.keys(tv).sort()).toEqual([FIRST, TOMORROW])
      expect([tv[FIRST]!.blocks[0]!.costs, tv[TOMORROW]!.blocks[0]!.costs]).toEqual([c(2, 0, 0, 0), c(3, 0, 0, 0)])
      // The days: a future day ×1,5 (60 → 90); a past day and today's blocks – not.
      expect(dayBlock(dir, FUTURE, 'fut')?.costs).toEqual(c(90, 0, 0, 0))
      expect(dayBlock(dir, PAST, 'old')?.costs).toEqual(c(4, 0, 0, 0))
      for (const id of ['passed', 'run', 'later']) expect(dayBlock(dir, TODAY, id)?.costs).toEqual(c(4, 0, 0, 0))

      // „od dziś”: ×2, only blocks – today's unbegun block changes; the started and the passed one stay.
      await page.getByTestId('group-line-settings').waitFor()
      await page.getByTestId('settings-from').getByRole('radio', { name: 'od dziś' }).click()
      await page.getByTestId('cost-scale-open').click()
      for (const s of ['categories', 'variants', 'routines', 'templates']) await page.getByTestId(`cost-scale-scope-${s}`).uncheck()
      await expect(page.getByTestId('cost-scale-dialog')).toContainText('od dziś')
      const items = page.getByTestId('cost-scale-item')
      await expect(items.filter({ hasText: 'Później' })).toContainText('4 · 0 · 0 · 0 → 8 · 0 · 0 · 0')
      await expect(items.filter({ hasText: 'Trwający' })).toHaveCount(0)
      await expect(items.filter({ hasText: 'Minięty' })).toHaveCount(0)
      await expect(items.filter({ hasText: 'Miniony' })).toHaveCount(0)
      await shot(page, 'SK1.2-2-od-dzis-podglad')
      await page.getByTestId('cost-scale-apply').click()
      await expect(page.getByTestId('cost-scale-dialog')).toHaveCount(0)
      await expect.poll(() => dayBlock(dir, TODAY, 'later')?.costs).toEqual(c(8, 0, 0, 0))
      expect(dayBlock(dir, TODAY, 'run')?.costs).toEqual(c(4, 0, 0, 0))
      expect(dayBlock(dir, TODAY, 'passed')?.costs).toEqual(c(4, 0, 0, 0))
      expect(dayBlock(dir, PAST, 'old')?.costs).toEqual(c(4, 0, 0, 0))
      expect(dayBlock(dir, FUTURE, 'fut')?.costs).toEqual(c(100, 0, 0, 0))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SK1.3 linia „Przeliczono N kosztów ×2 · Cofnij”, Ctrl+Z, koszt zmieniony ręcznie w międzyczasie zostaje', async () => {
  const dir = seed('sk13')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await openSettingsCategories(page)
      const analiza = () => settingsOn(changes(dir) as never, TOMORROW).categories.analiza?.costs
      const routine = () => readJson<{ costs: Costs }>(dir, paths.record('routine', 'r1')).costs
      const apply = async () => {
        await page.getByTestId('cost-scale-open').click()
        await page.getByTestId('cost-scale-apply').click()
        await expect(page.getByTestId('cost-scale-dialog')).toHaveCount(0)
      }
      // 1) „Przelicz” ×2 → the line; its „Cofnij” puts all back.
      await apply()
      const line = page.getByTestId('group-line-settings')
      await expect(line).toContainText(/Przeliczono \d+ kosztów ×2/)
      await expect(line).toContainText('Cofnij')
      await shot(page, 'SK1.3-1-linia')
      await expect.poll(analiza).toEqual(c(18, 6, 6, 0))
      expect(routine()).toEqual(c(4, 2, 0, 0))
      expect(dayBlock(dir, FUTURE, 'fut')?.costs).toEqual(c(100, 0, 0, 0))
      await page.getByTestId('group-line-settings-undo').click()
      await expect(line).toHaveCount(0)
      await expect.poll(analiza).toEqual(c(9, 3, 3, 0))
      expect(routine()).toEqual(c(2, 1, 0, 0))
      expect(dayBlock(dir, FUTURE, 'fut')?.costs).toEqual(c(60, 0, 0, 0))

      // 2) Ctrl+Z instead of the click.
      await apply()
      await expect.poll(analiza).toEqual(c(18, 6, 6, 0))
      await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => undefined)
      await page.keyboard.press('Control+z')
      await expect.poll(analiza, { timeout: 15_000 }).toEqual(c(9, 3, 3, 0))
      await expect.poll(routine).toEqual(c(2, 1, 0, 0))

      // 3) Again, then Analiza's head by hand (from tomorrow) and „Cofnij”: Analiza stays at 25, the rest back; the toast says so.
      await apply()
      await expect.poll(analiza).toEqual(c(18, 6, 6, 0))
      const head = page.locator('[data-testid="category-row"][data-category="analiza"]').getByLabel('Analiza: głowa', { exact: true })
      await head.fill('25')
      await head.press('Tab')
      await expect.poll(analiza).toEqual(c(25, 6, 6, 0))
      await page.getByTestId('group-line-settings-undo').click()
      const toast = page.getByRole('status').filter({ hasText: 'w międzyczasie' })
      await expect(toast).toContainText('Cofnięto · 1 koszt zmieniony w międzyczasie – został')
      await shot(page, 'SK1.3-2-cofnij-zostal')
      await expect.poll(() => analiza()?.head).toBe(25)
      await expect.poll(routine).toEqual(c(2, 1, 0, 0))
      expect(dayBlock(dir, FUTURE, 'fut')?.costs).toEqual(c(60, 0, 0, 0))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SK2.1 własny mnożnik – „1,3”, „1.3”, złe wartości, powrót do listy, „Przelicz” ×1,3', async () => {
  const dir = seed('sk21')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await openSettingsCategories(page)
      await page.getByTestId('cost-scale-open').click()
      const custom = page.getByTestId('cost-scale-custom')
      const items = page.getByTestId('cost-scale-item')
      await expect(custom).toHaveCount(0)
      await page.getByTestId('cost-scale-factor').selectOption('custom')
      await expect(custom).toHaveValue('2')
      for (const v of ['1,3', '1.3']) {
        await custom.fill(v)
        await expect(custom).not.toHaveAttribute('aria-invalid', 'true')
        // 3 → 4 (3,9), 9 → 12 (11,7), 2 → 3 (2,6), 60 → 78.
        await expect(items.filter({ hasText: 'Analiza' }).first()).toContainText('9 · 3 · 3 · 0 → 12 · 4 · 4 · 0')
        await expect(items.filter({ hasText: 'Przyszły' })).toContainText('60 · 0 · 0 · 0 → 78 · 0 · 0 · 0')
        await expect(items.filter({ hasText: 'Poranek' })).toContainText('2 · 1 · 0 · 0 → 3 · 1 · 0 · 0')
      }
      await custom.fill('1,3')
      await shot(page, 'SK2.1-1-1,3')
      for (const v of ['0', 'abc', '1,,3']) {
        await custom.fill(v)
        await expect(custom).toHaveAttribute('aria-invalid', 'true')
        await expect(custom).toHaveClass(/border-rose/)
        await expect(page.getByTestId('cost-scale-custom-error')).toHaveText('Podaj liczbę większą od 0, np. 1,3.')
        await expect(page.getByTestId('cost-scale-count')).toHaveText('Podaj mnożnik, żeby zobaczyć podgląd.')
        await expect(items).toHaveCount(0)
        await expect(page.getByTestId('cost-scale-apply')).toBeDisabled()
      }
      await shot(page, 'SK2.1-2-zla-wartosc')
      // Back to the list hides the field.
      await page.getByTestId('cost-scale-factor').selectOption('2')
      await expect(custom).toHaveCount(0)
      await expect(items.filter({ hasText: 'Analiza' }).first()).toContainText('9 · 3 · 3 · 0 → 18 · 6 · 6 · 0')
      await page.getByTestId('cost-scale-factor').selectOption('custom')
      await custom.fill('1,3')
      await expect(items.filter({ hasText: 'Analiza' }).first()).toContainText('→ 12 · 4 · 4 · 0')
      await page.getByTestId('cost-scale-apply').click()
      await expect(page.getByTestId('cost-scale-dialog')).toHaveCount(0)
      await expect(page.getByTestId('group-line-settings')).toContainText(/Przeliczono \d+ kosztów? ×1,3/)
      await shot(page, 'SK2.1-3-linia-x1,3')
      await expect.poll(() => changes(dir).at(-1)?.patch.categories?.analiza?.costs).toEqual(c(12, 4, 4, 0))
      expect(readJson<{ costs: Costs }>(dir, paths.record('routine', 'r1')).costs).toEqual(c(3, 1, 0, 0))
      expect(dayBlock(dir, FUTURE, 'fut')?.costs).toEqual(c(78, 0, 0, 0))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
