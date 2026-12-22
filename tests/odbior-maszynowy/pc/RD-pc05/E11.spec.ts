// RD-pc05 · E11.1–E11.3: the import of zjazdy from a (made-up) PDF in the app – days gone and today grey, one day left out, +5 min,
// „Zapisz”, „Cofnij”; the same file again replaces the import (no doubled classes); „Typ z tygodnia” takes the import away; the day of a
// stationary zjazd: the classes fixed, the template's classes gone, the commute ends at the first class, the meal stays.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords, SETUP_FROM, templateJson } from '../../../../src/shared/model/defaults'
import { planBlock, type Template } from '../../../../src/shared/model/plan'
import { paths } from '../../../../src/shared/data/paths'
import { addDays, weekday } from '../../../../src/shared/time/zone'
import { date as dateCells, header, pdfOf, row, type Cell } from '../../../fixtures/zjazdy-pdf'
import { launch, logicalToday, withMainLog, DAY_NUMBER } from '../../../e2e/app'
import { shot } from './shot'

const NAMES = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela']
const plDate = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`

const STATIONARY: Template = {
  id: 'zjazd-st',
  name: 'Zjazd stacjonarny',
  dayType: 'zjazd-stacjonarny',
  weekdays: [],
  archived: false,
  versions: [
    {
      from: SETUP_FROM,
      budgetMin: null,
      maxMin: null,
      blocks: [
        planBlock({ id: 'tam', categoryId: 'dojazd', variantId: 'dojazd', startMin: 7 * 60, durationMin: 60, fixed: true, origin: 'template' }),
        planBlock({ id: 'zaj', categoryId: 'dojazd', variantId: 'zajecia', startMin: 8 * 60, durationMin: 480, fixed: true, origin: 'template' }),
        planBlock({ id: 'obiad', categoryId: 'posilek', anchor: 'zaj', durationMin: 30, origin: 'template' }),
        planBlock({ id: 'powrot', categoryId: 'dojazd', variantId: 'dojazd', startMin: 16 * 60, durationMin: 60, fixed: true, origin: 'template' })
      ]
    }
  ]
}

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
  writeFileSync(join(dir, paths.record('template', STATIONARY.id)), JSON.stringify(templateJson(STATIONARY)))
}

/** A day gone (s0), today, and two days to come: a Saturday in the building (s1) and its Sunday on TEAMS (s2). */
function schedule(s0: string, today: string, s1: string): Uint8Array {
  const s2 = addDays(s1, 1)
  const day = (d: string, y: number, rows: Cell[][]): Cell[] => [...dateCells(y, `${plDate(d)} (${NAMES[weekday(d) - 1]})`), ...header(y - 16), ...rows.flat()]
  const page: Cell[] = [
    ...day(s0, 570, [row(538, '8:00-9:30', '19H', 'wykład', 'Historia', 'dr Jan Testowy')]),
    ...day(today, 505, [row(473, '10:00-11:30', 'TEAMS', 'wykład', 'Logika', 'dr Jan Testowy')]),
    ...day(s1, 440, [row(408, '9:45-11:15', '19H', 'ćwiczenia', 'Ekonomia', 'dr Jan Testowy'), row(392, '11:30-13:00', '19H', 'wykład', 'Statystyka', 'dr Jan Testowy')]),
    ...day(s2, 360, [row(328, '8:00-9:30', 'TEAMS', 'wykład', 'Prawo gospodarcze', 'dr Piotr Fikcyjny')])
  ]
  return pdfOf([page])
}

const dayFile = (dir: string, d: string) => join(dir, 'days', d.slice(0, 4), `${d}.json`)
type B = { id: string; name?: string; startMin: number; durationMin: number; origin?: string; fixed?: boolean }
const readDay = (dir: string, d: string): { dayType?: string; blocks?: B[] } | null => {
  try {
    return JSON.parse(readFileSync(dayFile(dir, d), 'utf8')) as { dayType?: string; blocks?: B[] }
  } catch {
    return null
  }
}
const zjazdBlocks = (dir: string, d: string) => (readDay(dir, d)?.blocks ?? []).filter((b) => b.origin === 'zjazd')

async function showMonthOf(page: Page, date: string): Promise<void> {
  const cell = page.getByTestId(`day-${date}`)
  for (let i = 0; i < 3 && (await cell.count()) === 0; i++) await page.getByTestId('month-next').click()
  for (let i = 0; i < 6 && (await cell.count()) === 0; i++) await page.getByTestId('month-prev').click()
  await expect(cell).toBeVisible()
}

test('E11.1–E11.3 import zjazdów: podgląd, zapis, „Cofnij”, ponowny import, „Typ z tygodnia”, plan dnia zjazdu', async () => {
  test.setTimeout(300_000)
  const today = logicalToday()
  let s0 = addDays(today, -1)
  while (weekday(s0) !== 6) s0 = addDays(s0, -1)
  let s1 = addDays(today, 2)
  while (weekday(s1) !== 6) s1 = addDays(s1, 1)
  const s2 = addDays(s1, 1)
  const work = mkdtempSync(join(tmpdir(), 'rd-pc05-e11-'))
  const pdf = join(work, 'harmonogram.pdf')
  writeFileSync(pdf, schedule(s0, today, s1))
  const dataDir = join(work, 'data')
  seed(dataDir)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir, RD_E2E_PDF: pdf } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
      await page.getByTestId('nav-calendar').click()
      await page.getByTestId('calendar-zjazdy').click()
      await expect(page.getByTestId('zjazdy-preview')).toBeVisible()
      // E11.1: every day of the PDF; the day gone and today grey with their reason, without „wczytaj”.
      for (const d of [s0, today, s1, s2]) await expect(page.getByTestId(`zjazdy-day-${d}`)).toBeVisible()
      for (const d of [s0, today]) {
        await expect(page.getByTestId(`zjazdy-blocked-${d}`)).toBeVisible()
        await expect(page.getByTestId(`zjazdy-load-${d}`)).toHaveCount(0)
      }
      console.log('powód minionego:', await page.getByTestId(`zjazdy-blocked-${s0}`).textContent(), '| dziś:', await page.getByTestId(`zjazdy-blocked-${today}`).textContent())
      await expect(page.getByTestId(`zjazdy-kind-${s1}`).getByRole('radio', { name: 'stacjonarny' })).toHaveAttribute('aria-checked', 'true')
      await expect(page.getByTestId(`zjazdy-kind-${s2}`).getByRole('radio', { name: 'zdalny' })).toHaveAttribute('aria-checked', 'true')
      await expect(page.getByTestId(`zjazdy-row-${s1}`).first()).toContainText('ćwiczenia')
      // Nothing written before „Zapisz”.
      expect(zjazdBlocks(dataDir, s1)).toHaveLength(0)
      await shot(page, 'E11.1-01-podglad-miniony-i-dzis-szare')
      // One day left out, one row +5 min.
      await page.getByTestId(`zjazdy-load-${s2}`).click()
      await page.getByTestId(`zjazdy-end-plus-${s1}-0`).click()
      await expect(page.getByTestId(`zjazdy-hours-${s1}-0`)).toHaveText('09:45–11:20')
      await expect(page.getByTestId('zjazdy-save')).toHaveText(/Zapisz \(1 (dzień|dni)\)/)
      await page.getByTestId('zjazdy-save').click()
      const toast = page.getByRole('status').filter({ hasText: /Zapisano 1 (dzień|dni) zjazdów/ })
      await expect(toast).toBeVisible()
      await expect(toast.getByTestId('toast-action')).toHaveText('Cofnij')
      await expect(page.getByTestId('ask-analysis')).toHaveCount(0)
      await expect.poll(() => zjazdBlocks(dataDir, s1).map((b) => [b.name, b.startMin, b.durationMin, b.fixed])).toEqual([
        ['Ekonomia · ćwiczenia', 585, 95, true],
        ['Statystyka · wykład', 690, 90, true]
      ])
      expect(zjazdBlocks(dataDir, s2)).toHaveLength(0)
      expect(readDay(dataDir, s0)).toBeNull()
      await showMonthOf(page, s1)
      await expect(page.getByTestId(`day-${s1}`)).toContainText('zjazd stacjonarny')
      await expect(page.getByTestId(`day-${s2}`)).not.toContainText('zjazd')
      await shot(page, 'E11.1-02-kalendarz-po-zapisie')

      // E11.2: „Cofnij” of the toast – the days as before.
      await toast.getByTestId('toast-action').click()
      await expect(page.getByText('Cofnięto import zjazdów')).toBeVisible()
      await expect.poll(() => zjazdBlocks(dataDir, s1).length).toBe(0)
      await expect(page.getByTestId(`day-${s1}`)).not.toContainText('zjazd')
      // Import again (both days), then the same file a second time: „zastąpi” / no doubled classes.
      await page.getByTestId('calendar-zjazdy').click()
      await expect(page.getByTestId('zjazdy-preview')).toBeVisible()
      await page.getByTestId('zjazdy-save').click()
      await expect(page.getByText(/Zapisano 2 dni zjazdów/)).toBeVisible()
      await expect.poll(() => zjazdBlocks(dataDir, s1).length).toBe(2)
      await page.getByTestId('calendar-zjazdy').click()
      await expect(page.getByTestId('zjazdy-preview')).toBeVisible()
      await shot(page, 'E11.2-01-ponowny-import-podglad')
      const replaceNote = await page.getByTestId(`zjazdy-day-${s1}`).textContent()
      console.log('ponowny import, dzień s1:', replaceNote)
      await page.getByTestId('zjazdy-save').click()
      const second = page.getByRole('status').last()
      await expect(second).toBeVisible()
      console.log('komunikat ponownego importu:', await second.textContent())
      await expect(second).toContainText(/bez zmian|Zapisano/)
      await expect.poll(() => zjazdBlocks(dataDir, s1).length).toBe(2)
      expect(zjazdBlocks(dataDir, s2)).toHaveLength(1)
      await shot(page, 'E11.2-02-ponowny-import-komunikat')

      // E11.3: the plan of the stationary day.
      await showMonthOf(page, s1)
      await page.getByTestId(`day-${s1}`).click()
      await expect(page.getByTestId('day-today')).toBeVisible()
      const eko = page.locator('[data-block-title="Ekonomia · ćwiczenia"]')
      await expect(eko).toBeVisible({ timeout: 20_000 })
      await expect(eko).not.toHaveAttribute('data-movable', 'true')
      await expect(page.locator('[data-block-title="Statystyka · wykład"]')).toBeVisible()
      const titles = await page.locator('[data-block-title]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-block-title')} | ${e.querySelector('[data-tile-hours]')?.textContent ?? ''}`))
      console.log('plan dnia zjazdu:', JSON.stringify(titles))
      expect(titles.some((t) => t.startsWith('Zajęcia |'))).toBe(false)
      expect(titles.filter((t) => t.startsWith('Dojazd |')).map((t) => t.slice(0, 20))).toEqual(['Dojazd | 08:45–09:45', 'Dojazd | 13:00–14:00'])
      expect(titles.some((t) => t.startsWith('Posiłek'))).toBe(true)
      await eko.scrollIntoViewIfNeeded()
      await shot(page, 'E11.3-01-plan-dnia-zjazdu')

      // E11.2: „Typ z tygodnia” on the day of the import – an ordinary day without the PDF's classes.
      await page.getByTestId('nav-calendar').click()
      await showMonthOf(page, s1)
      await page.getByTestId(`day-${s1}`).click({ modifiers: ['Control'], position: DAY_NUMBER })
      await page.getByTestId('calendar-type-default').click()
      await expect.poll(() => zjazdBlocks(dataDir, s1).length).toBe(0)
      await expect.poll(() => readDay(dataDir, s1)?.dayType ?? null).toBeNull()
      await expect(page.getByTestId(`day-${s1}`)).not.toContainText('zjazd')
      await page.getByTestId(`day-${s1}`).click()
      await expect(page.getByTestId('day-today')).toBeVisible()
      const after = await page.locator('[data-block-title]').evaluateAll((els) => els.map((e) => e.getAttribute('data-block-title')))
      console.log('po „Typ z tygodnia”:', JSON.stringify(after))
      expect(after.some((t) => t?.includes('Ekonomia') || t === 'Dojazd')).toBe(false)
      await shot(page, 'E11.2-03-typ-z-tygodnia')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
