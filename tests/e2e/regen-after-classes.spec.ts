/**
 * D1104: the morning after a stationary „zjazd” – the card „Zmień na regeneracyjny · Zostaw”; one click changes the day's type, „Cofnij” brings
 * the day back: a day not made yet (its file) and a day made (its events, taken back by the main process), here with a paused work block.
 */
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { DEFAULT_GENERAL, rdFrom } from '../../src/shared/model/rd'
import { DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords } from '../../src/shared/model/defaults'
import { addDays } from '../../src/shared/time/zone'
import { logicalDayOf } from '../../src/shared/time/day'
import { runDayAt } from '../helpers/testClock'
import { block, Scenario } from '../unit/engine/dsl'
import { launch, withMainLog } from './app'

/** A data folder with yesterday's stationary „zjazd” and today an ordinary day. */
function seeded(at: number, today: string) {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-regen-'))
  const records = firstComputerRecords(
    { settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} },
    at,
    'seed'
  )
  for (const r of records) {
    mkdirSync(dirname(join(dataDir, r.rel)), { recursive: true })
    writeFileSync(join(dataDir, r.rel), JSON.stringify(r.value, null, 2))
  }
  const day = (date: string, extra: Record<string, unknown>) => {
    mkdirSync(join(dataDir, 'days', date.slice(0, 4)), { recursive: true })
    writeFileSync(join(dataDir, 'days', date.slice(0, 4), `${date}.json`), JSON.stringify({ schema: 1, date, ...extra }))
  }
  day(addDays(today, -1), { dayType: 'zjazd-stacjonarny' })
  day(today, { dayType: 'zwykly' })
  return dataDir
}

test('dzień po zjeździe (D1104): „Zmień na regeneracyjny” zmienia typ dnia jednym kliknięciem, „Cofnij” go przywraca', async () => {
  const at = runDayAt(8 * 60)
  const today = logicalDayOf(at)
  const dataDir = seeded(at, today)
  const stored = () => JSON.parse(readFileSync(join(dataDir, 'days', today.slice(0, 4), `${today}.json`), 'utf8')).dayType as string
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      if (new Date(`${today}T12:00:00Z`).getUTCDay() === 1) await page.getByTestId('side-b-done').click()
      await page.getByTestId('goals-skip').click()
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      const card = page.getByTestId('ask-lighter')
      await expect(card).toContainText('Wczoraj był zjazd stacjonarny – może lżejszy dzień?', { timeout: 30_000 })
      await expect(card.getByRole('button')).toHaveText(['Zmień na regeneracyjny', 'Zostaw'])
      const type = page.getByTestId('day-type')
      await expect(type).toContainText(/zwyk/i)

      await card.getByTestId('ask-lighter-change').click()
      await expect(card).toHaveCount(0, { timeout: 30_000 })
      await expect(type).toContainText(/regeneracyjn/i)
      await expect.poll(stored, { timeout: 15_000 }).toBe('regeneracyjny')

      await page.getByRole('button', { name: 'Cofnij' }).last().click()
      await expect(type).toContainText(/zwyk/i, { timeout: 30_000 })
      await expect(card).toBeVisible()
      await expect.poll(stored, { timeout: 15_000 }).toBe('zwykly')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('dzień po zjeździe (D1104), dzień już założony ze wstrzymanym blokiem: zmiana zapisuje się w całości, „Cofnij” cofa jej zdarzenia', async () => {
  const at = runDayAt(8 * 60)
  const today = logicalDayOf(at)
  const dataDir = seeded(at, today)
  const made = new Scenario({ date: today, plan: [block({ id: 'p', cat: 'analiza', at: '07:00', min: 60, origin: 'user' }), block({ id: 'a', cat: 'analiza', at: '14:00', min: 120, origin: 'user' })] }, 'seed')
  made.start('p', '07:00').pause('p', '07:30')
  const log = join(dataDir, paths.log(today, 'seed'))
  mkdirSync(dirname(log), { recursive: true })
  writeFileSync(log, made.contextAt(at).events.map((e) => `${JSON.stringify(e)}\n`).join(''))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      if (new Date(`${today}T12:00:00Z`).getUTCDay() === 1) await page.getByTestId('side-b-done').click()
      await page.getByTestId('goals-skip').click()
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      const card = page.getByTestId('ask-lighter')
      await card.getByTestId('ask-lighter-change').click({ timeout: 30_000 })
      const type = page.getByTestId('day-type')
      await expect(type).toContainText(/regeneracyjn/i, { timeout: 30_000 })
      await page.getByRole('button', { name: 'Cofnij' }).last().click()
      await expect(page.getByText('Dzień przywrócony')).toBeVisible({ timeout: 30_000 })
      await expect(type).toContainText(/zwyk/i)
      await expect(card).toBeVisible()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
