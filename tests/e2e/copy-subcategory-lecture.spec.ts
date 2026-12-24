/**
 * D1105: „Skopiuj podkategorię” and „Skopiuj wykład” – a copy with everything of the one copied but the name; a new lecture takes the
 * semester's dates of the one before.
 */
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { DEFAULT_GENERAL, rdFrom } from '../../src/shared/model/rd'
import { DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords } from '../../src/shared/model/defaults'
import { launch, withMainLog } from './app'

function seed(dir: string): void {
  const records = firstComputerRecords(
    { settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} },
    Date.now(),
    'seed'
  )
  for (const r of records) {
    mkdirSync(dirname(join(dir, r.rel)), { recursive: true })
    writeFileSync(join(dir, r.rel), JSON.stringify(r.value, null, 2))
  }
}

const lectureFiles = (dir: string) => {
  try {
    return readdirSync(join(dir, 'schedule')).map((f) => JSON.parse(readFileSync(join(dir, 'schedule', f), 'utf8')) as Record<string, unknown>)
  } catch {
    return []
  }
}

test('„Skopiuj podkategorię” i „Skopiuj wykład” (D1105): wszystko oprócz nazwy; nowy wykład z datami semestru poprzedniego', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-copy-'))
  seed(dataDir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()

      // A subcategory with a variant of its own; the copy has both, its name selected to type over.
      const regen = page.locator('[data-testid="category-row"][data-category="regeneracja"]')
      await regen.getByTestId('category-more').click()
      await regen.getByTestId('variant-new').fill('Kąpiel')
      await regen.getByTestId('variant-add').click()
      await expect(regen.locator('input[value="Kąpiel"]')).toHaveCount(1)
      const rows = page.getByTestId('category-row')
      const before = await rows.count()
      // All fields of the open row but the name (opening the copy closes this one).
      const values = (r: typeof regen) => r.locator('input').evaluateAll((list) => list.slice(1).map((i) => (i as HTMLInputElement).value))
      const source = await values(regen)
      await regen.getByTestId('category-copy').click()
      await expect(rows).toHaveCount(before + 1)
      const focused = page.locator('input[aria-label="Nazwa podkategorii"]:focus')
      await expect(focused).toHaveValue('Kopia: Regeneracja')
      const copy = page.locator('[data-testid="category-row"]').filter({ has: page.locator('input[aria-label="Nazwa podkategorii"]:focus') })
      const id = await copy.getAttribute('data-category')
      await page.keyboard.type('Sauna')
      await page.keyboard.press('Tab')
      const row = page.locator(`[data-testid="category-row"][data-category="${id}"]`)
      await expect(row.locator('input[aria-label="Nazwa podkategorii"]')).toHaveValue('Sauna')
      await expect(row.locator('input[value="Kąpiel"]')).toHaveCount(1)
      await expect.poll(() => values(row)).toEqual(source)

      // Lectures: the second takes the semester of the first, the copy everything of it but the name.
      const lectures = page.getByTestId('settings-lectures')
      await lectures.scrollIntoViewIfNeeded()
      await lectures.getByTestId('lecture-new').click()
      const all = lectures.getByTestId('lecture-row')
      await expect(all).toHaveCount(1)
      await all.getByLabel('Nazwa wykładu').fill('Statystyka')
      await all.getByLabel('Nazwa wykładu').press('Tab')
      await all.getByLabel('Od', { exact: true }).fill('01.10.2098')
      await all.getByLabel('Od', { exact: true }).press('Enter')
      await all.getByLabel('Do', { exact: true }).fill('31.01.2099')
      await all.getByLabel('Do', { exact: true }).press('Enter')
      await expect.poll(() => lectureFiles(dataDir).map((l) => [l.name, l.from, l.to]), { timeout: 15_000 }).toEqual([['Statystyka', '2098-10-01', '2099-01-31']])
      await lectures.getByTestId('lecture-new').click()
      await expect(all).toHaveCount(2)
      await expect.poll(() => lectureFiles(dataDir).filter((l) => l.name === '').map((l) => [l.from, l.to]), { timeout: 15_000 }).toEqual([['2098-10-01', '2099-01-31']])

      const first = all.filter({ has: page.locator('input[value="Statystyka"]') })
      await first.getByLabel('Godzina', { exact: true }).fill('10:15')
      await first.getByLabel('Godzina', { exact: true }).press('Enter')
      await first.getByTestId('lecture-copy').click()
      await expect(all).toHaveCount(3)
      await expect(page.locator('input[aria-label="Nazwa wykładu"]:focus')).toHaveValue('')
      const without = (l: Record<string, unknown>) => Object.fromEntries(Object.entries(l).filter(([k]) => k !== 'id' && k !== 'name' && k !== 'updatedAt' && k !== 'updatedBy'))
      await expect
        .poll(() => {
          const files = lectureFiles(dataDir)
          const source = files.find((l) => l.name === 'Statystyka')
          return source ? files.filter((l) => l.name === '' && l.startMin === source.startMin).map(without) : []
        }, { timeout: 15_000 })
        .toEqual([without(lectureFiles(dataDir).find((l) => l.name === 'Statystyka')!)])
    })
  } finally {
    await app.close()
  }
})
