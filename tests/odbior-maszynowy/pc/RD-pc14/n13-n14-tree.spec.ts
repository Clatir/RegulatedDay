// RD-pc14: N13.1–N13.4, N14.1–N14.3 – zaznaczanie w drzewie „Kategorie” i linia „Uzupełnij ciało”.
import { expect, test, type Page } from '@playwright/test'
import { launch, logicalToday, withMainLog } from '../../../e2e/app'
import { seedTree, shot, tmp } from './helpers'

const SIX = [
  ['analiza', 'Analiza'],
  ['journaling', 'Journaling'],
  ['sesja', 'Sesja tradingowa'],
  ['nauka', 'Nauka (NotebookLM)'],
  ['ogladanie', 'Oglądanie wykładu'],
  ['projekty', 'Projekty']
] as const
const POOLS = ['głowa', 'emocje', 'bodźce', 'ciało'] as const

const row = (page: Page, id: string) => page.locator(`[data-testid="category-row"][data-category="${id}"]`)
const pool = (page: Page, id: string, name: string, p: string) => row(page, id).getByLabel(`${name}: ${p}`, { exact: true })
async function poolsOf(page: Page): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {}
  for (const [id, name] of SIX) out[id] = await Promise.all(POOLS.map((p) => pool(page, id, name, p).inputValue()))
  return out
}
const frame = { position: { x: 3, y: 3 } }

test('N13.1 + N13.2 – Ctrl+klik 6 podkategorii, „Zmień 6” → „Koszt…” → ciało 2 od jutra; inne pule bez zmian; „od dziś” stare; „Cofnij”', async () => {
  const dataDir = tmp('n13')
  seedTree(dataDir, logicalToday())
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      const from = page.getByTestId('settings-from')
      await expect(from.getByRole('radio', { name: 'od jutra' })).toBeChecked()
      const before = await poolsOf(page)
      for (const [id] of SIX) expect(before[id]![3]).toBe('0')
      await row(page, SIX[0][0]).click(frame)
      for (const [id] of SIX.slice(1)) await row(page, id).click({ ...frame, modifiers: ['Control'] })
      await expect(page.locator('[data-tree-item][data-selected="true"]')).toHaveCount(6)
      await page.getByTestId('tree-selection-menu').scrollIntoViewIfNeeded()
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      await expect(page.getByTestId('tree-selection-menu')).toHaveText('Zmień 6 ▾')
      await page.getByTestId('tree-selection-menu').click()
      await page.getByTestId('tree-menu-cost').click()
      await expect(page.getByTestId('tree-cost')).toBeVisible()
      await page.getByTestId('tree-cost-body-plus').click()
      await page.getByTestId('tree-cost-body-plus').click()
      await expect(page.getByTestId('tree-cost-body-value')).toHaveValue('2')
      await page.getByTestId('tree-cost-apply').click()
      const line = page.getByTestId('group-line-settings')
      await expect(line).toContainText('Zmieniono 6 podkategorii')
      await expect(page.getByTestId('group-line-settings-undo')).toHaveText('Cofnij')
      const after = await poolsOf(page)
      for (const [id] of SIX) expect(after[id]).toEqual([...before[id]!.slice(0, 3), '2'])
      await line.scrollIntoViewIfNeeded()
      await shot(page, 'N13.1-1-linia-od-jutra')
      await from.getByRole('radio', { name: 'od dziś' }).click()
      const today = await poolsOf(page)
      expect(today).toEqual(before)
      await shot(page, 'N13.1-2-od-dzis-stare')
      await from.getByRole('radio', { name: 'od jutra' }).click()
      await expect(pool(page, 'analiza', 'Analiza', 'ciało')).toHaveValue('2')
      // N13.2
      await page.getByTestId('group-line-settings-undo').click()
      for (const [id, name] of SIX) await expect(pool(page, id, name, 'ciało')).toHaveValue('0')
      expect(await poolsOf(page)).toEqual(before)
      await shot(page, 'N13.2-1-po-cofnij')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N13.3 – 2 podkategorie i wariant → prawy przycisk → „Przenieś do kategorii ▸” → inna kategoria; linia o pominiętym wariancie', async () => {
  const dataDir = tmp('n13-3')
  seedTree(dataDir, logicalToday())
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      // The variant „Nauka — słuchanie” of the subcategory „Nauka (NotebookLM)” – its row shows when the subcategory is open.
      await row(page, 'nauka').getByTestId('category-more').click()
      const variant = row(page, 'nauka').locator('[data-testid="variant-row"][data-variant="sluchanie"]')
      await expect(variant).toBeVisible()
      const groupOf = (id: string) => page.locator(`[data-testid="group-row"]`).filter({ has: page.locator(`[data-testid="category-row"][data-category="${id}"]`) }).getAttribute('data-group')
      const homeAnaliza = await groupOf('analiza')
      const homeJournal = await groupOf('journaling')
      await row(page, 'analiza').click(frame)
      await row(page, 'journaling').click({ ...frame, modifiers: ['Control'] })
      await variant.click({ position: { x: 3, y: 3 }, modifiers: ['Control'] })
      await expect(page.locator('[data-tree-item][data-selected="true"]')).toHaveCount(3)
      // A menu closes on any scroll: the row in view first, one frame for the scroll event (T2884).
      await row(page, 'analiza').scrollIntoViewIfNeeded()
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      await row(page, 'analiza').click({ ...frame, button: 'right' })
      const menu = page.getByTestId('tree-menu')
      await expect(menu).toBeVisible()
      await expect(menu).toContainText('Zmień 2 podkategorie i 1 wariant')
      await page.getByTestId('tree-menu-move').click()
      await expect(page.getByTestId('tree-menu-move-g-wolne')).toBeVisible()
      await shot(page, 'N13.3-1-menu-przenies')
      await page.getByTestId('tree-menu-move-g-wolne').click()
      const line = page.getByTestId('group-line-settings')
      await expect(line).toContainText('Przeniesiono 2 podkategorie · pominięto 1: warianty zostają przy swojej podkategorii')
      const wolne = page.locator('[data-testid="group-row"][data-group="g-wolne"]')
      await expect(wolne.locator('[data-testid="category-row"][data-category="analiza"]')).toHaveCount(1)
      await expect(wolne.locator('[data-testid="category-row"][data-category="journaling"]')).toHaveCount(1)
      // The variant stays with its subcategory, which stays where it was.
      await expect(page.locator('[data-testid="category-row"][data-category="nauka"] [data-testid="variant-row"][data-variant="sluchanie"]')).toHaveCount(1)
      await expect(wolne.locator('[data-testid="category-row"][data-category="nauka"]')).toHaveCount(0)
      expect([homeAnaliza, homeJournal]).not.toContain('g-wolne')
      await line.scrollIntoViewIfNeeded()
      await shot(page, 'N13.3-2-po-przeniesieniu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N13.4 – Shift+klik od pierwszej do piątej podkategorii zaznacza 5 w kolejności drzewa; Esc – żadna', async () => {
  const dataDir = tmp('n13-4')
  seedTree(dataDir, logicalToday())
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      const rows = page.locator('[data-testid="category-row"][data-tree-item]')
      await expect(rows.first()).toBeVisible()
      const keys = await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-tree-item')!))
      await rows.nth(0).click(frame)
      await rows.nth(4).click({ ...frame, modifiers: ['Shift'] })
      const selected = await page.locator('[data-tree-item][data-selected="true"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-tree-item')))
      expect(selected).toEqual(keys.slice(0, 5))
      await expect(page.getByTestId('tree-selection')).toContainText('Zaznaczone: 5')
      await shot(page, 'N13.4-1-zaznaczone-5')
      await page.keyboard.press('Escape')
      await expect(page.locator('[data-tree-item][data-selected="true"]')).toHaveCount(0)
      await shot(page, 'N13.4-2-po-esc')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N14.1 + N14.2 + N14.3 – linia „3 podkategorie mają ciało 0 · Uzupełnij · ×”, zapis 1/2/3, „×” na zawsze (też na drugim komputerze)', async () => {
  const dataDir = tmp('n14')
  seedTree(dataDir, logicalToday())
  const first = await launch({ env: { RD_DATA_DIR: dataDir } })
  const { page } = first
  try {
    await withMainLog(first.userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      await expect(page.getByTestId('body-fill-line')).toHaveCount(0)
      const praca = page.locator('[data-testid="group-row"][data-group="g-praca"]')
      const names = ['Alfa', 'Beta', 'Gamma']
      for (const name of names) {
        await praca.getByTestId('subcategory-new').fill(name)
        await praca.getByTestId('subcategory-add').click()
        await expect(page.getByLabel(`${name}: ciało`, { exact: true })).toHaveValue('0')
      }
      const lineEl = page.getByTestId('body-fill-line')
      await expect(page.getByTestId('body-fill-text')).toHaveText('3 podkategorie mają ciało 0')
      await expect(page.getByTestId('body-fill-open')).toHaveText('Uzupełnij')
      await expect(page.getByTestId('body-fill-hide')).toHaveText('×')
      await lineEl.scrollIntoViewIfNeeded()
      await shot(page, 'N14.1-1-linia')
      // Other pools of the 3 new ones before the fill.
      const others = async () => Promise.all(names.flatMap((n) => ['głowa', 'emocje', 'bodźce'].map((p) => page.getByLabel(`${n}: ${p}`, { exact: true }).inputValue())))
      const othersBefore = await others()
      // N14.2
      await page.getByTestId('body-fill-open').click()
      await expect(page.getByTestId('body-fill')).toBeVisible()
      for (const i of [0, 1, 2]) await page.getByTestId(`body-fill-value-${i}`).fill(String(i + 1))
      await shot(page, 'N14.2-1-okno')
      await page.getByTestId('body-fill-apply').click()
      await expect(page.getByTestId('group-line-settings')).toContainText('Uzupełniono ciało: 3 podkategorie')
      await expect(page.getByTestId('group-line-settings-undo')).toHaveText('Cofnij')
      await expect(lineEl).toHaveCount(0)
      for (const [i, n] of names.entries()) await expect(page.getByLabel(`${n}: ciało`, { exact: true })).toHaveValue(String(i + 1))
      expect(await others()).toEqual(othersBefore)
      await page.getByTestId('group-line-settings').scrollIntoViewIfNeeded()
      await shot(page, 'N14.2-2-po-zapisie')
      // N14.3: back to the gaps, then „×”, then a new subcategory.
      await page.getByTestId('group-line-settings-undo').click()
      await expect(page.getByTestId('body-fill-text')).toHaveText('3 podkategorie mają ciało 0')
      await page.getByTestId('body-fill-hide').click()
      await expect(lineEl).toHaveCount(0)
      await praca.getByTestId('subcategory-new').fill('Delta')
      await praca.getByTestId('subcategory-add').click()
      await expect(page.getByLabel('Delta: ciało', { exact: true })).toHaveValue('0')
      await expect(lineEl).toHaveCount(0)
      await shot(page, 'N14.3-1-po-x-i-nowej')
    })
  } finally {
    await first.app.close()
  }
  // „Drugi komputer”: another folder of app data (another computer id) on the same data folder.
  const second = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(second.userData, async () => {
      const p = second.page
      await p.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(p.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await p.getByTestId('nav-settings').click()
      await expect(p.getByLabel('Delta: ciało', { exact: true })).toHaveValue('0')
      await expect(p.getByLabel('Alfa: ciało', { exact: true })).toHaveValue('0')
      await expect(p.getByTestId('body-fill-line')).toHaveCount(0)
      const praca = p.locator('[data-testid="group-row"][data-group="g-praca"]')
      await praca.getByTestId('subcategory-new').fill('Epsilon')
      await praca.getByTestId('subcategory-add').click()
      await expect(p.getByLabel('Epsilon: ciało', { exact: true })).toHaveValue('0')
      await expect(p.getByTestId('body-fill-line')).toHaveCount(0)
      await shot(p, 'N14.3-2-drugi-komputer')
    })
    expect(second.errors).toEqual([])
  } finally {
    await second.app.close()
  }
})
