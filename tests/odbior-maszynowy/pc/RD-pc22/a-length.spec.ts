// Machine acceptance RD-pc22 – 1.38.2-A.8 … A.10 (D662, D663): the length a change of subcategory gives, „Zapisz długość na stałe w podkategorii /
// wariancie / rutynie” with „Cofnij”.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { templateBlockId } from '../../../../src/shared/engine/createDay'
import { rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SETTINGS, settingsOn } from '../../../../src/shared/model/settings'
import { clockFrom, runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, settle, shot, tmp } from './helpers'

type Tpl = { name: string; versions: Record<string, { blocks: Array<Record<string, unknown>> }> }

const catsNow = (dataDir: string, today: string, now: number) => settingsOn(rdFrom(JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8'))).settings, today, now).categories

async function openPanel(page: Page, id: string) {
  const tile = page.getByTestId(`block-${id}`)
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await settle(page)
  await tile.click({ position: { x: 20, y: 10 } })
  await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
}

test('1.38.2-A.8 zmiana podkategorii: 1 h → Analiza (90) – 1 h 30 min; 45 min, blok z szablonu i zmiana grupowa – długość zostaje', async () => {
  const at = runDayAt(10 * 60)
  const dataDir = tmp('a8')
  const cats = { ...DEFAULT_SETTINGS.categories, analiza: { ...DEFAULT_SETTINGS.categories.analiza!, defaultMin: 90 } }
  const own = (id: string, startMin: number, durationMin: number, name: string) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user', name })
  const { today } = seedAwake(dataDir, [own('h1', hm(12), 60, 'Godzina'), own('m45', hm(13, 30), 45, 'Ręczne 45'), own('g1', hm(17), 60, 'Grupa 1'), own('g2', hm(18, 30), 60, 'Grupa 2')], { at, categories: cats })
  const file = join(dataDir, 'templates', 'zwykly.json')
  const t = JSON.parse(readFileSync(file, 'utf8')) as Tpl
  const from = Object.keys(t.versions).sort()[0]!
  t.versions[from]!.blocks.push({ id: 'tb1', categoryId: 'inne', startMin: hm(15), durationMin: 60, fixed: false, origin: 'template' })
  writeFileSync(file, JSON.stringify(t, null, 2))
  const tb1 = templateBlockId(today, 'zwykly', 'tb1')
  const len = (id: string) => blocksOf(dataDir, today).find((b) => b.id === id)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-h1')).toBeVisible({ timeout: 30_000 })
      // Own block of 1 h (the 60 min a new block gets) → „Analiza”: 1 h 30 min.
      await openPanel(page, 'h1')
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h')
      await page.getByTestId('block-category').selectOption('analiza')
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h 30 min', { timeout: 15_000 })
      await expect.poll(() => [len('h1')?.categoryId, len('h1')?.durationMin], { timeout: 15_000 }).toEqual(['analiza', 90])
      await shot(page, '1.38.2-A.8-1-godzina-na-analize-90')
      await page.keyboard.press('Escape')
      // A length set by hand (45 min) stays.
      await openPanel(page, 'm45')
      await page.getByTestId('block-category').selectOption('analiza')
      await expect.poll(() => len('m45')?.categoryId, { timeout: 15_000 }).toBe('analiza')
      await expect(page.getByTestId('block-duration')).toHaveValue('45 min')
      expect(len('m45')?.durationMin).toBe(45)
      await page.keyboard.press('Escape')
      // A block of the day's template (1 h) stays at 1 h.
      await openPanel(page, tb1)
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h')
      await page.getByTestId('block-category').selectOption('analiza')
      await expect.poll(() => len(tb1)?.categoryId, { timeout: 15_000 }).toBe('analiza')
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h')
      expect(len(tb1)?.durationMin).toBe(60)
      await shot(page, '1.38.2-A.8-2-szablon-zostaje-1h')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      // A group change (right button → „Podkategoria”): no length changes.
      for (const id of ['g1', 'g2']) {
        await page.getByTestId(`block-${id}`).evaluate((el) => el.scrollIntoView({ block: 'center' }))
        await settle(page)
        await page.getByTestId(`block-${id}`).click({ modifiers: ['Control'], position: { x: 20, y: 10 } })
      }
      await expect(page.getByTestId('axis-selection')).toContainText('Zaznaczone: 2')
      await page.getByTestId('block-g2').click({ button: 'right', position: { x: 20, y: 10 } })
      await page.getByTestId('block-menu-category').click()
      const groups = page.locator('[data-testid^="block-menu-group-"]:not([data-testid$="-menu"])')
      const n = await groups.count()
      for (let i = 0; i < n && !(await page.getByTestId('block-menu-category-analiza').isVisible()); i++) {
        await groups.nth(i).hover()
        await groups.nth(i).click().catch(() => undefined)
      }
      await page.getByTestId('block-menu-category-analiza').click()
      await expect.poll(() => ['g1', 'g2'].map((id) => [len(id)?.categoryId, len(id)?.durationMin]), { timeout: 15_000 }).toEqual([
        ['analiza', 60],
        ['analiza', 60]
      ])
      await shot(page, '1.38.2-A.8-3-grupowo-dlugosc-zostaje')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-A.9 „Zapisz długość na stałe w podkategorii / wariancie”: dymek z „Cofnij”, przycisk znika, Kategorie 45 min, nowy blok 45 min; seria i blok wariantu dnia bez przycisku', async () => {
  const at = runDayAt(10 * 60)
  const appNow = clockFrom(at)
  const dataDir = tmp('a9')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'k', categoryId: 'analiza', startMin: hm(12), durationMin: 60, fixed: false, origin: 'user', name: 'Własny' },
      { id: 'v', categoryId: 'nauka', variantId: 'sluchanie', startMin: hm(14), durationMin: 60, fixed: false, origin: 'user', name: 'Słuchanie' },
      { id: 'bv', categoryId: 'analiza', startMin: hm(16), durationMin: 40, fixed: false, origin: 'user', name: 'Skrócony wariantem', byVariant: true }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-k')).toBeVisible({ timeout: 30_000 })
      // Subcategory.
      await openPanel(page, 'k')
      const button = page.getByTestId('block-length-source')
      await page.getByTestId('block-duration').fill('45')
      await page.getByTestId('block-duration').press('Enter')
      await expect(button).toHaveText('Zapisz długość na stałe w podkategorii „Analiza”', { timeout: 15_000 })
      await shot(page, '1.38.2-A.9-1-przycisk-podkategoria')
      await button.click()
      const toast = page.getByRole('status').filter({ hasText: 'Zapisano długość 45 min na stałe w podkategorii „Analiza” od dziś' })
      await expect(toast).toBeVisible({ timeout: 15_000 })
      await expect(toast.getByTestId('toast-action')).toHaveText('Cofnij')
      await expect.poll(() => catsNow(dataDir, today, appNow()).analiza!.defaultMin, { timeout: 15_000 }).toBe(45)
      await expect(button).toHaveCount(0, { timeout: 15_000 })
      await shot(page, '1.38.2-A.9-2-dymek-podkategoria')
      // „Cofnij”: no default length again (there was none), the button is back.
      await toast.getByTestId('toast-action').click()
      await expect.poll(() => catsNow(dataDir, today, appNow()).analiza!.defaultMin ?? null, { timeout: 15_000 }).toBeNull()
      await expect(button).toHaveText('Zapisz długość na stałe w podkategorii „Analiza”', { timeout: 15_000 })
      // Saved again – for the Settings and a new block.
      await button.click()
      await expect.poll(() => catsNow(dataDir, today, appNow()).analiza!.defaultMin, { timeout: 15_000 }).toBe(45)
      await page.keyboard.press('Escape')
      // Settings → Categories: 45 min.
      await page.getByTestId('nav-settings').click()
      const row = page.locator('[data-testid="category-row"][data-category="analiza"]')
      await expect(row.getByTestId('category-default-length')).toHaveValue('45 min', { timeout: 15_000 })
      await row.scrollIntoViewIfNeeded()
      await shot(page, '1.38.2-A.9-3-kategorie-45')
      // A new block of this subcategory: 45 min.
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('today')).toBeVisible()
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('block-category').selectOption('analiza')
      await expect(page.getByTestId('block-duration')).toHaveValue('45 min', { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')

      // Variant.
      await openPanel(page, 'v')
      await page.getByTestId('block-duration').fill('45')
      await page.getByTestId('block-duration').press('Enter')
      await expect(button).toHaveText('Zapisz długość na stałe w wariancie „Nauka — słuchanie”', { timeout: 15_000 })
      await button.click()
      const vt = page.getByRole('status').filter({ hasText: 'Zapisano długość 45 min na stałe w wariancie „Nauka — słuchanie” od dziś' })
      await expect(vt).toBeVisible({ timeout: 15_000 })
      const variantMin = () => catsNow(dataDir, today, appNow()).nauka!.variants.find((x) => x.id === 'sluchanie')!.defaultMin ?? null
      await expect.poll(variantMin, { timeout: 15_000 }).toBe(45)
      await expect(button).toHaveCount(0, { timeout: 15_000 })
      await shot(page, '1.38.2-A.9-4-dymek-wariant')
      await vt.getByTestId('toast-action').click()
      await expect.poll(variantMin, { timeout: 15_000 }).toBeNull()
      await page.keyboard.press('Escape')

      // A block whose length the day's variant set (byVariant): no button.
      await openPanel(page, 'bv')
      await expect(page.getByTestId('block-duration')).toHaveValue('40 min')
      await expect(button).toHaveCount(0)
      await shot(page, '1.38.2-A.9-5-wariant-dnia-bez-przycisku')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-A.10 „Zapisz długość na stałe w rutynie”: 10+20 → 45 = 15+30, „Cofnij” 10+20; 1 min przy 2 krokach – odmowa', async () => {
  const at = runDayAt(10 * 60)
  const dataDir = tmp('a10')
  seedAwake(dataDir, [{ id: 'rut', categoryId: 'rutyny', startMin: hm(12), durationMin: 30, fixed: false, origin: 'user', routine: 'poranek' }], { at })
  mkdirSync(join(dataDir, 'routines'), { recursive: true })
  const file = join(dataDir, 'routines', 'poranek.json')
  writeFileSync(file, JSON.stringify({ schema: 1, id: 'poranek', name: 'Poranek', archived: false, normal: [{ id: 'a', name: 'Prysznic', min: 10 }, { id: 'b', name: 'Śniadanie', min: 20 }], worse: [] }))
  const steps = () => (JSON.parse(readFileSync(file, 'utf8')) as { normal: Array<{ id: string; name: string; min: number }> }).normal.map((s) => `${s.id}:${s.name}:${s.min}`)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-rut')).toBeVisible({ timeout: 30_000 })
      await openPanel(page, 'rut')
      await page.getByTestId('block-duration').fill('45')
      await page.getByTestId('block-duration').press('Enter')
      const button = page.getByTestId('block-length-source')
      await expect(button).toHaveText('Zapisz długość na stałe w rutynie „Poranek”', { timeout: 15_000 })
      await button.click()
      await expect.poll(steps, { timeout: 15_000 }).toEqual(['a:Prysznic:15', 'b:Śniadanie:30'])
      const toast = page.getByRole('status').filter({ hasText: 'Zapisano długość 45 min na stałe w rutynie „Poranek”' })
      await expect(toast).toBeVisible()
      await shot(page, '1.38.2-A.10-1-rutyna-15-30')
      await page.keyboard.press('Escape')
      // „Rutyny”: the steps 15 + 30 min.
      await page.getByTestId('nav-routines').click()
      const item = page.getByText('45 min', { exact: true }).first()
      await expect(item).toBeVisible({ timeout: 15_000 })
      await item.click()
      await settle(page)
      const body = await page.locator('main').innerText().catch(async () => page.locator('body').innerText())
      test.info().annotations.push({ type: 'Rutyny', description: body.replace(/\n+/g, ' | ').slice(0, 600) })
      await shot(page, '1.38.2-A.10-2-rutyny-po-zapisie')
      await toast.getByTestId('toast-action').click().catch(async () => {
        await page.getByTestId('nav-today').click()
        await page.keyboard.press('Control+z')
      })
      await expect.poll(steps, { timeout: 15_000 }).toEqual(['a:Prysznic:10', 'b:Śniadanie:20'])
      // 1 min with 2 steps: refused, the steps as they were.
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('block-rut')).toBeVisible({ timeout: 15_000 })
      await openPanel(page, 'rut')
      await page.getByTestId('block-duration').fill('1')
      await page.getByTestId('block-duration').press('Enter')
      await expect(button).toHaveText('Zapisz długość na stałe w rutynie „Poranek”', { timeout: 15_000 })
      await button.click()
      const refused = page.getByText('Nie zapisano: rutyna ma 2 kroki – najkrócej 2 min.')
      await expect(refused).toBeVisible({ timeout: 15_000 })
      await shot(page, '1.38.2-A.10-3-odmowa-1-min')
      expect(steps()).toEqual(['a:Prysznic:10', 'b:Śniadanie:20'])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
