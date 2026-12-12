/**
 * „Regeneracja po bloku” (D386, D569, D708 p. 5, D711, D712 – before: bufory dekompresji): off by default; switched on in „Plan dnia” (the four
 * thresholds G · E · B · C beside it), the day after a costly block of 90 min is proposed a regeneration – „Regeneracja po „Spotkanie” (15 min) ·
 * Wstaw” (nothing laid by itself); „Wstaw” puts an ordinary block of Regeneracja in and pushes the block after it apart, its line's „Cofnij” takes
 * it back. „Regeneracja po bloku: zawsze” in a block's panel – the proposal after a cheap block. D710: „Odcinam się” – a grey hatched band over the
 * axis of „Dziś” („Odcięcie HH:MM–HH:MM”) and the lanes of G · E · B · C.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { derivedId } from '../../src/shared/model/ids'
import { DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { SATURDAY_ANALYSIS_BLOCK } from '../../src/shared/model/defaults'
import { templateBlockId } from '../../src/shared/engine/createDay'
import { addDays } from '../../src/shared/time/zone'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

const write = (dir: string, rel: string, value: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}
type FileBlock = { id: string; startMin: number; origin?: string; categoryId: string; regenAfter?: string }
/**
 * Tomorrow on a Saturday (a run on a Friday) is the template „Sobota”'s day: its block of „Analiza” (09:00, a head's cost 9 – above the threshold
 * of G) would be proposed first. Cancelled in the day's file – the day has only the test's blocks on any weekday (T4831).
 */
const noSaturdayAnalysis = (date: string) => [templateBlockId(date, 'sobota', SATURDAY_ANALYSIS_BLOCK)]
const fileOf = (dir: string, date: string) => JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')) as { blocks: FileBlock[] }

test('regeneracja po bloku: domyślnie wyłączona; włączona – progi G/E/B/C, propozycja „Regeneracja po … (15 min) · Wstaw”, „Wstaw” – blok Regeneracji i kolejny przesunięty; „Cofnij”', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-decompress-'))
  const { today } = seedAwake(dataDir, [])
  // Tomorrow, a weekend day (no sessions): a meeting 19:00–20:30 at an emotions' cost 18 for the whole block (≥ 9 – the threshold of E; 15 min),
  // a block of work at 20:30.
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), {
    schema: 1,
    date: tomorrow,
    dayType: 'weekend',
    wakeMin: 12 * 60,
    cancelled: noSaturdayAnalysis(tomorrow),
    blocks: [
      { id: 'meet', categoryId: 'inne', startMin: 19 * 60, durationMin: 90, fixed: false, costs: { head: 0, emotions: 18, senses: 0, body: 0 }, name: 'Spotkanie' },
      { id: 'x', categoryId: 'inne', startMin: 20 * 60 + 30, durationMin: 30, fixed: false, name: 'Po spotkaniu' }
    ]
  })
  const regenId = derivedId(tomorrow, 'dek', 'meet')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-x')).toContainText('20:30', { timeout: 30_000 })
      await expect(page.getByTestId('buffer-proposal')).toHaveCount(0)

      // Ustawienia → „Plan dnia” → „Proponuj regenerację po bloku” (from tomorrow); the four thresholds (D711).
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-plan').click()
      const plan = page.getByTestId('settings-plan')
      const toggle = plan.getByTestId('setting-decompress.on')
      await expect(toggle).toHaveAttribute('aria-checked', 'false')
      await expect(plan.getByTestId('field-decompress.minLengthMin')).toBeVisible()
      for (const [p, letter] of [['head', 'G'], ['emotions', 'E'], ['senses', 'B'], ['body', 'C']] as const) {
        await expect(plan.getByTestId(`field-decompress.minCosts.${p}`)).toContainText(`gdy koszt ${letter} ≥`)
      }
      await expect(plan.getByTestId('field-decompress.minCost')).toHaveCount(0)
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-checked', 'true')

      // „Dziś” keeps the day it showed (tomorrow). D708 p. 5: nothing lays itself – it is proposed.
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('block-x')).toBeVisible({ timeout: 30_000 })
      const proposal = page.getByTestId('buffer-proposal')
      await expect(proposal).toContainText('Regeneracja po „Spotkanie” (15 min)', { timeout: 30_000 })
      await expect(page.getByTestId(`block-${regenId}`)).toHaveCount(0)

      // „Wstaw” (D712): an ordinary block of Regeneracja in the day's file, the block after it pushed apart (D713: no transition after it).
      await page.getByTestId('buffer-proposal-insert').click()
      const regen = page.getByTestId(`block-${regenId}`)
      await expect(regen).toHaveCount(1, { timeout: 30_000 })
      await expect(regen).not.toHaveAttribute('data-decompress', 'true')
      await expect(page.getByTestId('block-x')).toContainText('20:45')
      await expect.poll(() => fileOf(dataDir, tomorrow).blocks.find((b) => b.id === regenId)?.categoryId, { timeout: 15_000 }).toBe('regeneracja')
      expect(fileOf(dataDir, tomorrow).blocks.find((b) => b.id === regenId)?.origin).toBe('user')
      await expect(proposal).toHaveCount(0)
      await expect(page.getByTestId('group-line-today')).toContainText('Wstawiono regenerację po „Spotkanie”')
      // Its „Cofnij”: the day as before – no regeneration, the block back at its hour, the proposal again.
      await page.getByTestId('group-line-today-undo').click()
      await expect(regen).toHaveCount(0, { timeout: 15_000 })
      await expect(page.getByTestId('block-x')).toContainText('20:30')
      await expect(proposal).toBeVisible({ timeout: 15_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Regeneracja po bloku: zawsze” w panelu bloku – propozycja po tanim bloku (D711)', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-regen-always-'))
  const { today } = seedAwake(dataDir, [], { decompress: { ...DEFAULT_SETTINGS.decompress, on: true } })
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), {
    schema: 1,
    date: tomorrow,
    dayType: 'weekend',
    wakeMin: 12 * 60,
    cancelled: noSaturdayAnalysis(tomorrow),
    blocks: [{ id: 'cheap', categoryId: 'inne', startMin: 19 * 60, durationMin: 60, fixed: false, costs: { head: 1, emotions: 0, senses: 0, body: 0 }, name: 'Tani' }]
  })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-cheap')).toBeVisible({ timeout: 30_000 })
      // „auto”: the cost 1 below every threshold – nothing proposed.
      await expect(page.getByTestId('buffer-proposal')).toHaveCount(0)
      await page.getByTestId('block-cheap').click()
      const sw = page.getByTestId('block-regen-after')
      await expect(sw.getByRole('radio', { name: 'auto' })).toHaveAttribute('aria-checked', 'true')
      await sw.getByRole('radio', { name: 'zawsze' }).click()
      await expect(sw.getByRole('radio', { name: 'zawsze' })).toHaveAttribute('aria-checked', 'true', { timeout: 15_000 })
      await expect(page.getByTestId('buffer-proposal')).toContainText('Regeneracja po „Tani” (5 min)', { timeout: 30_000 })
      await expect.poll(() => fileOf(dataDir, tomorrow).blocks.find((b) => b.id === 'cheap')?.regenAfter, { timeout: 15_000 }).toBe('always')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Odcinam się” (D710): szary kreskowany pas na osi „Dziś” z podpisem „Odcięcie HH:MM–HH:MM” i na pasach G/E/B/C', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cutoff-'))
  const { today } = seedAwake(dataDir, [])
  // An ended „Odcinam się” 40–10 min ago (the log of the day, as the timer writes it).
  const now = Date.now()
  const from = now - 40 * 60_000
  const to = now - 10 * 60_000
  const lines = [
    { id: 'seed-cut-0', c: 'seed', n: 0, t: from, l: from, v: 1, day: today, dom: 'timer', k: 'disconnect.start', at: from },
    { id: 'seed-cut-1', c: 'seed', n: 1, t: to, l: to, v: 1, day: today, dom: 'timer', k: 'disconnect.end', at: to }
  ]
  mkdirSync(join(dataDir, paths.logDir(today)), { recursive: true })
  writeFileSync(join(dataDir, paths.log(today, 'seed')), lines.map((x) => JSON.stringify(x)).join('\n') + '\n')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const band = page.getByTestId('cutoff-band')
      await expect(band).toHaveCount(1, { timeout: 30_000 })
      await expect(band.getByTestId('cutoff-caption')).toHaveText(/^Odcięcie \d\d:\d\d( \+1)?–\d\d:\d\d( \+1)?$/)
      // D1032: the lanes beside the axis – on in the settings.
      await page.evaluate(() => window.rd.setPrefs({ energyLanes: true }))
      await expect(page.getByTestId('energy-track').getByTestId('energy-cutoff')).toHaveCount(1)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
