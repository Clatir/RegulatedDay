/**
 * „Pokaż na skali” (1.46.0, D734, D735 p. 3) w aplikacji. Z okienka kosztu kafelka „Dziś”: przycisk otwiera okno „Na skali: <nazwa>” z blokiem na górze
 * i innymi wydarzeniami puli; zmiana liczby bloku i jednego innego wydarzenia klawiszami (→ o 1), wybór „Tylko ten blok” – jeden zapis: własny koszt bloku
 * w pliku dnia i koszt drugiej podkategorii w ustawieniach (od jutra), linia „Zapisano koszty 2 wydarzeń · Cofnij” na osi „Dziś” i jedno „Cofnij”. Z Ustawień: przycisk
 * w wierszu podkategorii, zmiana jej liczby, „Zapisz”, a „Anuluj” porzuca zmiany. Jak `cost-no-energy.spec.ts` biegnie o każdej godzinie poza 02:00–03:00.
 */
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { dataOpen, launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

type Costs = { head: number; emotions: number; senses: number; body: number }
/** The last dated entry of rd.json's settings that writes the subcategory's costs (none – undefined). */
function settingsCosts(dir: string, id: string): Costs | undefined {
  try {
    const rd = JSON.parse(readFileSync(join(dir, 'rd.json'), 'utf8')) as { settings?: Array<{ patch: { categories?: Record<string, { costs?: Costs }> } }> }
    return [...(rd.settings ?? [])].reverse().find((s) => s.patch.categories?.[id]?.costs)?.patch.categories?.[id]?.costs
  } catch {
    return undefined
  }
}

test('„Pokaż na skali” z okienka kosztu kafelka „Dziś”: blok i inne wydarzenie, „Tylko ten blok”, jeden zapis i „Cofnij”', async () => {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', hourCycle: 'h23' }).format(new Date()))
  test.skip(hour === 2, 'blok o 02:00 nocy po – w tej godzinie trwa')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-on-scale-'))
  const { dayFile } = seedAwake(dataDir, [{ id: 'ne', categoryId: 'analiza', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user', note: 'zostaje' }])
  const blockOf = () => (JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string; costs?: Costs | null; note?: string }> }).blocks.find((b) => b.id === 'ne')!
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      const label = page.getByTestId('block-ne-cost')
      await expect(label).toBeVisible({ timeout: 30_000 })
      await label.scrollIntoViewIfNeeded()
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
      await label.click()
      await expect(page.getByTestId('on-scale-open')).toHaveText('Pokaż na skali')
      await page.getByTestId('on-scale-open').click()

      // Okno: nazwa bloku, blok na górze (9 · 3 · 3 · 0 – liczba głowy na osi), inne wydarzenia pod nim, bez bloku i bez jego źródła.
      const dialog = page.getByTestId('on-scale')
      await expect(dialog).toBeVisible()
      await expect(page.getByTestId('cost-pop')).toHaveCount(0)
      await expect(page.getByTestId('on-scale-title')).toContainText('Na skali: ')
      const target = page.getByTestId('on-scale-target').locator('[role="slider"]')
      await expect(target).toHaveAttribute('aria-valuenow', '9')
      await expect(page.getByTestId('on-scale-target').locator('[data-target="true"]')).toBeVisible()
      await expect(page.getByTestId('on-scale-list').locator('[data-axis="c:analiza"]')).toHaveCount(0)
      const other = page.getByTestId('on-scale-list').locator('[data-axis="c:sesja"]')
      await expect(other).toHaveCount(1)
      const was = Number(await other.getAttribute('aria-valuenow'))
      await expect(page.getByTestId('on-scale-save')).toBeDisabled()

      // Blok (okno otwiera się na jego suwaku): → o 1; inne wydarzenie: fokus i → o 1. Pytanie o miejsce liczb bloku pojawia się dopiero teraz.
      await expect(target).toBeFocused()
      await page.keyboard.press('ArrowRight')
      await expect(target).toHaveAttribute('aria-valuenow', '10')
      await expect(page.getByTestId('on-scale-choice')).toBeVisible()
      await expect(page.getByTestId('on-scale-choice-source')).toBeChecked()
      await other.focus()
      await page.keyboard.press('ArrowRight')
      await expect(other).toHaveAttribute('aria-valuenow', String(was + 1))
      await expect(page.getByTestId('on-scale-save')).toHaveText('Zapisz 2 wydarzenia')
      await page.getByTestId('on-scale-choice-block').check()
      await page.getByTestId('on-scale-save').click()

      // Jeden zapis: własny koszt bloku (reszta bloku jak była), druga podkategoria w ustawieniach; „Analiza” bez zmiany.
      await expect(dialog).toHaveCount(0)
      await expect.poll(() => blockOf().costs?.head, { timeout: 15_000 }).toBe(10)
      expect(blockOf()).toMatchObject({ costs: { head: 10, emotions: 3, senses: 3, body: 0 }, note: 'zostaje' })
      await expect.poll(() => settingsCosts(dataDir, 'sesja')?.head, { timeout: 15_000 }).toBe(was + 1)
      expect(settingsCosts(dataDir, 'analiza')).toBeUndefined()
      await expect(page.getByTestId('group-line-today')).toContainText('Zapisano koszty 2 wydarzeń')

      // „Cofnij”: oba wracają.
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => settingsCosts(dataDir, 'sesja')?.head, { timeout: 15_000 }).toBe(was)
      await expect.poll(() => blockOf().costs ?? null, { timeout: 15_000 }).toBeNull()
      expect(blockOf().note).toBe('zostaje')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Pokaż na skali” w wierszu podkategorii w Ustawieniach: zmiana liczby i zapis; „Anuluj” i Esc porzucają', async () => {
  const { app, page, userData, errors } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await dataOpen(page)
      const dataDir = await app.evaluate(() => process.env.RD_DATA_DIR!)
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-categories').click()
      const row = page.locator('[data-testid="category-row"][data-category="analiza"]')
      await row.getByTestId('category-on-scale').click()
      const dialog = page.getByTestId('on-scale')
      await expect(dialog).toBeVisible()
      await expect(page.getByTestId('on-scale-title')).toContainText('Analiza')
      const target = page.getByTestId('on-scale-target').locator('[role="slider"]')
      await expect(target).toHaveAttribute('aria-valuenow', '9')

      // Anuluj porzuca zmianę.
      await page.keyboard.press('ArrowRight')
      await expect(page.getByTestId('on-scale-save')).toHaveText('Zapisz 1 wydarzenie')
      await page.getByTestId('on-scale-cancel').click()
      await expect(dialog).toHaveCount(0)
      expect(settingsCosts(dataDir, 'analiza')).toBeUndefined()

      // Tło okna z niezapisaną zmianą go nie zamyka (T3599); bez zmiany – zamyka.
      await row.getByTestId('category-on-scale').click()
      await page.mouse.click(4, 4)
      await expect(dialog).toHaveCount(0)
      await row.getByTestId('category-on-scale').click()
      await page.keyboard.press('ArrowRight')
      await page.mouse.click(4, 4)
      await expect(dialog).toBeVisible()
      await page.getByTestId('on-scale-cancel').click()
      await expect(dialog).toHaveCount(0)

      // Esc też; potem zmiana i „Zapisz” – pozycja jest celem, więc bez pytania o blok.
      await row.getByTestId('category-on-scale').click()
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await row.getByTestId('category-on-scale').click()
      await expect(page.getByTestId('on-scale-target').locator('[role="slider"]')).toHaveAttribute('aria-valuenow', '9')
      await page.keyboard.press('ArrowRight')
      await expect(page.getByTestId('on-scale-choice')).toHaveCount(0)
      await page.getByTestId('on-scale-save').click()
      await expect(dialog).toHaveCount(0)
      await expect.poll(() => settingsCosts(dataDir, 'analiza')?.head, { timeout: 15_000 }).toBe(10)
      await expect(page.getByTestId('group-line-settings')).toContainText('Zapisano koszty 1 wydarzenia')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
