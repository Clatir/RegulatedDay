/**
 * Konfigurator kosztów (D722–D733, 1.45.0): w „Kategoriach” w Ustawieniach – okno na całą stronę, krok 1 „Wzorce” (skala ze złą liczbą,
 * wzorce puli), lista puli (klik na osi, przeciągnięcie kropki, strzałki, następne wydarzenie, filtr i szukanie), „Przerwij – szkic zostaje”
 * i „Wznów konfigurator”, pytanie przy nowym przebiegu nad szkicem, polecenie Ctrl K, podsumowanie (odznaczenie wiersza), jeden zapis i
 * „Cofnij”. Domyślne kategorie: `c:sesja`, `c:analiza` (9 · 3 · 3 · 0), `c:journaling` i `c:inne` w grupie „Praca”.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { posOf } from '../../src/renderer/features/costWizard/axis'
import { DEFAULT_SCALE } from '../../src/shared/engine/costWizard'
import { dataOpen, launch, withMainLog } from './app'

/** The point of the axis of a row where `value` stands (the middle of its height). */
async function axisPoint(axis: Locator, value: number): Promise<{ x: number; y: number }> {
  const b = (await axis.boundingBox())!
  return { x: b.x + posOf(value, DEFAULT_SCALE) * b.width, y: b.y + b.height / 2 }
}

async function clickAxis(page: Page, key: string, value: number): Promise<void> {
  const p = await axisPoint(page.getByTestId(`axis-${key}`), value)
  await page.mouse.click(p.x, p.y)
}

const row = (page: Page, key: string) => page.locator(`[data-testid="cost-row"][data-key="${key}"]`)

test('konfigurator kosztów: wzorce, lista z suwakami, szkic, podsumowanie, zapis i „Cofnij”', async () => {
  const { app, page, userData, errors } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await dataOpen(page)
      const dataDir = await app.evaluate(() => process.env.RD_DATA_DIR!)
      const analizaCosts = () => {
        try {
          const rd = JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8')) as { settings?: Array<{ patch: { categories?: { analiza?: { costs?: Record<string, number> } } } }> }
          return rd.settings?.at(-1)?.patch.categories?.analiza?.costs
        } catch {
          return undefined
        }
      }
      const draftSaved = () => {
        try {
          return (JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8')) as { costWizard?: { draft?: unknown } }).costWizard?.draft != null
        } catch {
          return false
        }
      }

      // Z Ustawień: przycisk „Konfigurator kosztów” obok „Przelicz koszty ×N…”; okno zajmuje stronę.
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-categories').click()
      await expect(page.getByTestId('cost-wizard-resume')).toHaveCount(0)
      await page.getByTestId('cost-wizard-open').click()
      await expect(page.getByTestId('cost-wizard')).toBeVisible()
      await expect(page.getByTestId('settings')).toHaveCount(0)
      await expect(page.getByTestId('cost-wizard')).toContainText('Ustawienia')
      await expect(page.getByTestId('cost-wizard-step')).toContainText('krok 1 z 6 · Wzorce')

      // Krok 1: zła liczba skali – czerwona ramka, „Dalej” nieaktywne; poprawiona – wraca.
      await page.getByTestId('cost-wizard-scale-2').fill('2')
      await expect(page.getByTestId('cost-wizard-scale-2')).toHaveAttribute('aria-invalid', 'true')
      await expect(page.getByTestId('cost-wizard-scale-error')).toBeVisible()
      await expect(page.getByTestId('cost-wizard-next')).toBeDisabled()
      await page.getByTestId('cost-wizard-scale-2').fill('10')
      await expect(page.getByTestId('cost-wizard-scale-2')).not.toHaveAttribute('aria-invalid', 'true')
      await expect(page.getByTestId('cost-wizard-next')).toBeEnabled()
      await expect(page.getByTestId('cost-wizard-regen-line')).toContainText('normalnie −10')

      // Wzorce głowy: lekki – „Inne obowiązki”, ciężki – „Analiza” (bardzo ciężko), regeneruje – „Leżenie, drzemka”.
      await page.getByTestId('cost-wizard-item-head-light').selectOption('c:inne')
      await page.getByTestId('cost-wizard-item-head-heavy').selectOption('c:analiza')
      await expect(page.getByTestId('cost-wizard-number-head-heavy')).toHaveText('25')
      await page.getByTestId('cost-wizard-item-head-regen').selectOption('v:regeneracja/drzemka')
      await page.getByTestId('cost-wizard-word-head-regen').selectOption('-4')
      await expect(page.getByTestId('cost-wizard-number-head-regen')).toHaveText('−15')

      // Krok 2 „Głowa”: wzorce są na liście (◆, „wzorzec”), tablica kresek, licznik zakładki.
      await page.getByTestId('cost-wizard-next').click()
      await expect(page.getByTestId('cost-wizard-step')).toContainText('krok 2 z 6 · Głowa')
      await expect(row(page, 'c:analiza').getByTestId('cost-value')).toHaveText('25')
      await expect(row(page, 'c:analiza').getByTestId('cost-state')).toContainText('wzorzec')
      await expect(row(page, 'c:sesja').getByTestId('cost-state')).toContainText('nieustawione')
      await expect(row(page, 'c:sesja').getByTestId('axis-tick').first()).toBeVisible()
      await expect(page.getByTestId('cost-wizard-tab-head')).toContainText(/Głowa · \d+\/\d+/)

      // Klik na osi ustawia liczbę (przyciąganie do słowa „ciężko” = 15), strzałki ±1, ↓ – następne wydarzenie.
      await clickAxis(page, 'c:sesja', 15)
      await expect(row(page, 'c:sesja').getByTestId('cost-value')).toHaveText('15')
      await expect(row(page, 'c:sesja').getByTestId('cost-state')).toContainText('ciężko')
      await expect(page.getByTestId('axis-c:sesja')).toBeFocused()
      await page.keyboard.press('ArrowRight')
      await expect(row(page, 'c:sesja').getByTestId('cost-value')).toHaveText('16')
      await page.keyboard.press('ArrowLeft')
      await page.keyboard.press('ArrowLeft')
      await expect(row(page, 'c:sesja').getByTestId('cost-value')).toHaveText('14')
      const keys = await page.getByTestId('cost-row').evaluateAll((els) => els.map((e) => e.getAttribute('data-key')!))
      const next = keys[keys.indexOf('c:sesja') + 1]!
      await page.keyboard.press('ArrowDown')
      await expect(page.locator('[data-testid^="axis-"]:focus')).toHaveAttribute('data-axis', next)
      await page.keyboard.press('ArrowUp')
      await expect(page.getByTestId('axis-c:sesja')).toBeFocused()

      // Delete (T3530) zdejmuje liczbę tej puli – wiersz wraca do „nieustawione”; ustawiona od nowa: 13 z osi i ↑ o 1.
      await page.keyboard.press('Delete')
      await expect(row(page, 'c:sesja').getByTestId('cost-value')).toHaveText('—')
      await expect(row(page, 'c:sesja').getByTestId('cost-state')).toContainText('nieustawione')
      await clickAxis(page, 'c:sesja', 13)
      await expect(row(page, 'c:sesja').getByTestId('cost-value')).toHaveText('13')
      await page.keyboard.press('ArrowRight')
      await expect(row(page, 'c:sesja').getByTestId('cost-value')).toHaveText('14')

      // Przeciągnięcie kropki: wartość na bieżąco w trakcie, zapis po puszczeniu.
      const from = await axisPoint(page.getByTestId('axis-c:journaling'), 6)
      const to = await axisPoint(page.getByTestId('axis-c:journaling'), 10)
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move((from.x + to.x) / 2, to.y, { steps: 4 })
      await page.mouse.move(to.x, to.y, { steps: 4 })
      await expect(row(page, 'c:journaling').getByTestId('cost-value')).toHaveText('10')
      await page.mouse.up()
      await expect(row(page, 'c:journaling').getByTestId('cost-value')).toHaveText('10')
      await expect(row(page, 'c:journaling').getByTestId('cost-state')).toContainText('normalnie')

      // Filtr „nieustawione” chowa ustawione; szukanie zostawia pasujące.
      await page.getByTestId('cost-wizard-filter').getByRole('radio', { name: 'nieustawione' }).click()
      await expect(row(page, 'c:sesja')).toHaveCount(0)
      await expect(row(page, 'c:inne')).toHaveCount(0)
      await expect(row(page, 'c:nauka')).toHaveCount(1)
      await page.getByTestId('cost-wizard-filter').getByRole('radio', { name: 'wszystkie' }).click()
      await page.getByTestId('cost-wizard-search').fill('analiz')
      await expect(page.getByTestId('cost-row')).toHaveCount(1)
      await expect(row(page, 'c:analiza')).toHaveCount(1)
      await page.getByTestId('cost-wizard-search').fill('')

      // „Przerwij – szkic zostaje”: szkic w pliku, w Ustawieniach „Wznów konfigurator (szkic z D.MM)”.
      await page.getByTestId('cost-wizard-pause').click()
      await expect(page.getByTestId('cost-wizard')).toHaveCount(0)
      await expect(page.getByTestId('settings')).toBeVisible()
      await expect.poll(draftSaved, { timeout: 15_000 }).toBe(true)
      await expect(page.getByTestId('cost-wizard-resume')).toContainText(/Wznów konfigurator \(szkic z \d{1,2}\.\d{2}\)/)

      // „Konfigurator kosztów” przy szkicu pyta; „Anuluj” zostawia go.
      await page.getByTestId('cost-wizard-open').click()
      await expect(page.getByTestId('cost-wizard-ask')).toContainText('przepadnie')
      await page.getByTestId('cost-wizard-ask-cancel').click()
      await expect(page.getByTestId('cost-wizard-ask')).toHaveCount(0)
      await expect(page.getByTestId('cost-wizard-resume')).toBeVisible()

      // Esc zamyka okno jak „Przerwij”; Ctrl K „Konfigurator kosztów” wznawia szkic na kroku, na którym go zostawiono.
      await page.getByTestId('cost-wizard-resume').click()
      await expect(page.getByTestId('cost-wizard-step')).toContainText('krok 2 z 6 · Głowa')
      await expect(row(page, 'c:sesja').getByTestId('cost-value')).toHaveText('14')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('cost-wizard')).toHaveCount(0)
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('konfigurator')
      await expect(page.getByTestId('search-hit').first()).toContainText('Konfigurator kosztów')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('cost-wizard-step')).toContainText('krok 2 z 6 · Głowa')
      await expect(row(page, 'c:sesja').getByTestId('cost-value')).toHaveText('14')

      // Dalej przez pule do podsumowania; odznaczony wiersz jest przekreślony i nie zapisuje się.
      await page.getByTestId('cost-wizard-next').click()
      await expect(page.getByTestId('cost-wizard-step')).toContainText('krok 3 z 6 · Emocje')
      await page.getByTestId('cost-wizard-back').click()
      await expect(page.getByTestId('cost-wizard-step')).toContainText('Głowa')
      await page.getByTestId('cost-wizard-tab-body').click()
      await expect(page.getByTestId('cost-wizard-step')).toContainText('krok 5 z 6 · Ciało')
      await expect(page.getByTestId('cost-wizard-next')).toContainText('Dalej: Podsumowanie')
      await page.getByTestId('cost-wizard-next').click()
      await expect(page.getByTestId('cost-wizard-step')).toContainText('krok 6 z 6 · Podsumowanie')
      const summary = (key: string) => page.locator(`[data-testid="summary-row"][data-key="${key}"]`)
      await expect(summary('c:analiza')).toContainText('9 → 25')
      await expect(summary('c:sesja')).toContainText('18 → 14')
      await expect(page.getByTestId('summary-total')).toContainText('razem')
      const save = page.getByTestId('cost-wizard-save')
      await expect(save).toContainText(/^Zapisz \d+ wydarzeń|^Zapisz \d+ wydarzenia|^Zapisz 1 wydarzenie/)
      const before = (await save.textContent())!
      await summary('c:journaling').getByTestId('summary-tick').uncheck()
      await expect(summary('c:journaling')).toHaveAttribute('data-off', 'true')
      await expect(save).not.toHaveText(before)

      // Drabinka głowy: od najlżejszego do najcięższego (regeneracja pierwsza).
      await page.getByTestId('cost-wizard-ladder').click()
      const order = await page.getByTestId('summary-row').evaluateAll((els) => els.map((e) => e.getAttribute('data-key')))
      expect(order.indexOf('c:analiza')).toBeGreaterThan(order.indexOf('c:sesja'))
      await page.getByTestId('cost-wizard-ladder').click()

      // Jeden zapis: okno się zamyka, koszty „Analizy” z pierwszą liczbą 25, odznaczone „Journaling” bez zmiany; „Cofnij” je przywraca.
      await save.click()
      await expect(page.getByTestId('cost-wizard')).toHaveCount(0)
      await expect(page.getByTestId('cost-wizard-resume')).toHaveCount(0)
      await expect(page.getByTestId('group-line-settings')).toContainText('Zapisano koszty')
      await expect.poll(analizaCosts, { timeout: 15_000 }).toMatchObject({ head: 25 })
      // Zapis kosztów zdjął szkic z pliku i nic go tam nie przywraca.
      expect(draftSaved()).toBe(false)
      await page.getByTestId('group-line-settings-undo').click()
      await expect.poll(analizaCosts, { timeout: 15_000 }).toEqual({ head: 9, emotions: 3, senses: 3, body: 0 })

      // Następny przebieg (D730, T3531): wzorce jak ostatnio, miejsca z ostatniego zapisu tylko jako znaki na osi – klik w znak ustawia liczbę.
      await page.getByTestId('cost-wizard-open').click()
      await expect(page.getByTestId('cost-wizard-hint')).toContainText('wzorce jak ostatnio')
      await page.getByTestId('cost-wizard-next').click()
      await expect(row(page, 'c:analiza').getByTestId('cost-value')).toHaveText('25')
      await expect(row(page, 'c:sesja').getByTestId('cost-value')).toHaveText('—')
      const mark = row(page, 'c:sesja').getByTestId('axis-hint')
      await expect(mark).toHaveAttribute('title', 'ostatnio 14')
      await mark.click()
      await expect(row(page, 'c:sesja').getByTestId('cost-value')).toHaveText('14')
      await expect(row(page, 'c:sesja').getByTestId('axis-hint')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
