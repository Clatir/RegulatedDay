/**
 * Wyszukiwarka Ctrl K (SNT6, D387): the palette opens over any screen, two words from a note of a day gone by find that
 * block, Enter opens „Dziś” on that day with the block's panel and its note; Esc closes; a phrase with nothing explains
 * itself; the command „Jutro” only moves to tomorrow's plan. Independent of the day of the week it runs on (T528).
 */
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { DEFAULT_GENERAL, rdFrom } from '../../src/shared/model/rd'
import { DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords } from '../../src/shared/model/defaults'
import { plDate } from '../../src/shared/format'
import { addDays } from '../../src/shared/time/zone'
import { launch, logicalToday, withMainLog } from './app'

/** A folder like the wizard's, with a block of its own and a note on a day a month back (a day with no log). */
function seed(dir: string, past: string): void {
  const records = firstComputerRecords(
    { settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} },
    Date.now(),
    'seed'
  )
  for (const r of records) {
    mkdirSync(dirname(join(dir, r.rel)), { recursive: true })
    writeFileSync(join(dir, r.rel), JSON.stringify(r.value, null, 2))
  }
  mkdirSync(join(dir, 'days', past.slice(0, 4)), { recursive: true })
  writeFileSync(
    join(dir, 'days', past.slice(0, 4), `${past}.json`),
    JSON.stringify({ schema: 1, date: past, blocks: [{ id: 'n1', categoryId: 'analiza', startMin: 10 * 60, durationMin: 60, fixed: false, note: 'Rozmowa z Żółwiem: numer telefonu Kowalski 600 100 200' }] })
  )
}

test('Ctrl K: dwa słowa z notatki minionego dnia, Enter otwiera ten dzień z panelem bloku; Esc zamyka; pusty wynik tłumaczy; „Jutro” tylko nawigacja', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-search-'))
  const today = logicalToday()
  const past = addDays(today, -30)
  seed(dataDir, past)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // Over another screen: the shortcut works anywhere in the window.
      await page.getByTestId('nav-calendar').click()
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search')).toBeVisible()
      await expect(page.getByTestId('search-input')).toBeFocused()
      // Nothing typed: the commands (above them only the actions that stand now – the waiting morning's „Zatwierdź plan”, D1081, D1108).
      await expect(page.locator('[data-testid="search-hit"][data-kind="command"]').first()).toContainText('Nowy blok')
      // Esc closes it, the screen stays.
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('search')).toHaveCount(0)
      await expect(page.getByTestId('page-calendar')).toBeVisible()

      // Two words of a note, without diacritics and in another order than in the note.
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('kowalski zolw')
      const hit = page.locator('[data-testid="search-hit"][data-kind="block"]')
      await expect(hit).toHaveCount(1, { timeout: 30_000 })
      await expect(hit).toContainText(plDate(past))
      await expect(hit.locator('mark').first()).toBeVisible()
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('search')).toHaveCount(0)
      await expect(page.getByTestId('page-today')).toBeVisible()
      await expect(page.getByTestId('day-title')).toContainText(plDate(past))
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(page.getByTestId('block-note')).toContainText('Kowalski 600 100 200')

      // A phrase nobody has: the empty state says how the search looks.
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('kowlaski')
      await expect(page.getByTestId('search-empty')).toContainText('bez literówek')
      await page.keyboard.press('Escape')

      // The command „Jutro” goes to tomorrow's plan, nothing else.
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('jutro')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('day-title')).toContainText(plDate(addDays(today, 1)))
      await expect(page.getByTestId('day-title')).not.toContainText('Dziś')

      // UX14: a field of the settings by its label – Enter opens the settings with the field in view and marked.
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('rezerwa')
      await expect(page.locator('[data-testid="search-hit"][data-kind="setting"]').first()).toContainText('Rezerwa energii')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('page-settings')).toBeVisible()
      await expect(page.getByTestId('field-reserve')).toHaveAttribute('data-found', '')
      await expect(page.getByTestId('field-reserve')).toBeInViewport()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('pojęcia i skróty (UX15): Ctrl K znajduje „twardy koniec” i otwiera „Jak to działa” na nim; F1 i „Skróty” w menu otwierają listę skrótów, Esc zamyka', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-help-'))
  seed(dataDir, addDays(logicalToday(), -30))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('twardy koniec')
      const hit = page.locator('[data-testid="search-hit"][data-kind="help"]').first()
      await expect(hit).toContainText('Twardy koniec projektów')
      // UX15.2: Enter, not a click – the selection starts on the concept, though „Powiadomienia Windows” (keys only) stands above it.
      await expect(hit).toHaveAttribute('aria-selected', 'true')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('help-concepts')).toBeVisible()
      await expect(page.getByTestId('concept-hardEnd')).toHaveAttribute('data-current', 'true')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('help-concepts')).toHaveCount(0)

      await page.keyboard.press('F1')
      await expect(page.getByTestId('help-shortcuts')).toBeVisible()
      await expect(page.getByTestId('shortcuts')).toContainText('Ctrl+przeciągnięcie')
      await page.keyboard.press('F1')
      await expect(page.getByTestId('help-shortcuts')).toHaveCount(0)
      await page.getByTestId('nav-shortcuts').click()
      await expect(page.getByTestId('help-shortcuts')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('help-shortcuts')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
