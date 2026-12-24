/**
 * D1104: the morning after a stationary „zjazd” – the card „Zmień na regeneracyjny · Zostaw”; one click changes the day's type, „Cofnij” brings
 * the day back: a day not made yet (its file) and a day made (its events, taken back by the main process), here with a paused work block and an
 * accepted request (its record goes back to the queue and is planned again).
 */
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { DEFAULT_GENERAL, rdFrom } from '../../src/shared/model/rd'
import { DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords } from '../../src/shared/model/defaults'
import { derivedId } from '../../src/shared/model/ids'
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

test('dzień po zjeździe (D1104, D1108): zaznaczone „zmień na regeneracyjny” i „Zatwierdź” zmieniają typ dnia, „Cofnij” go przywraca', async () => {
  const at = runDayAt(8 * 60)
  const today = logicalDayOf(at)
  const dataDir = seeded(at, today)
  const stored = () => JSON.parse(readFileSync(join(dataDir, 'days', today.slice(0, 4), `${today}.json`), 'utf8')).dayType as string
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      const card = page.getByTestId('ask-lighter')
      await expect(card).toContainText('Wczoraj był zjazd stacjonarny – może lżejszy dzień?', { timeout: 30_000 })
      await expect(card.getByRole('button')).toHaveText(['zostaw', 'zmień na regeneracyjny'])
      // „Bez zmian” is chosen beforehand: nothing changes the day without a click.
      await expect(card.getByTestId('ask-lighter-keep')).toHaveAttribute('aria-pressed', 'true')
      const type = page.getByTestId('day-type')
      await expect(type).toContainText(/zwyk/i)

      await card.getByTestId('ask-lighter-change').click()
      await expect(page.getByTestId('morning-words')).toContainText('dzień regeneracyjny')
      expect(stored()).toBe('zwykly')
      await page.getByTestId('morning-approve').click()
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

test('dzień po zjeździe (D1104), dzień już założony ze wstrzymanym blokiem i przyjętą prośbą: zmiana zapisuje się w całości, „Cofnij” cofa jej zdarzenia i oddaje prośbę', async () => {
  const at = runDayAt(8 * 60)
  const today = logicalDayOf(at)
  const dataDir = seeded(at, today)
  const plan = [block({ id: 'p', cat: 'analiza', at: '07:00', min: 60, origin: 'user' }), block({ id: 'a', cat: 'analiza', at: '14:00', min: 120, origin: 'user' }), { ...block({ id: 'q', cat: 'inne', at: '18:00', min: 30, origin: 'user' }), requests: ['r1'] }]
  writeFileSync(join(dataDir, paths.day(today)), JSON.stringify({ schema: 1, date: today, dayType: 'zwykly', blocks: plan }))
  const made = new Scenario({ date: today, plan }, 'seed')
  made.start('p', '07:00').pause('p', '07:30')
  const log = join(dataDir, paths.log(today, 'seed'))
  mkdirSync(dirname(log), { recursive: true })
  // The day made (`day.create`), as the leader writes it – without it the day is not made yet and the change only writes its file.
  const first = made.events[0]!
  const create = { id: derivedId(today, 'day.create'), c: 'seed', n: made.events.length, t: first.t - 60_000, l: first.l - 60_000, v: first.v, day: today, dom: 'timer', k: 'day.create', snapshot: made.snapshot }
  writeFileSync(log, [create, ...made.events].map((e) => `${JSON.stringify(e)}\n`).join(''))
  const record = join(dataDir, paths.record('request', 'r1'))
  mkdirSync(dirname(record), { recursive: true })
  writeFileSync(record, JSON.stringify({ schema: 1, id: 'r1', kind: 'request', person: null, note: 'zakupy', estimateMin: 30, createdAt: at - 60_000, state: 'planned', list: 'inbox', day: today, block: 'q' }))
  /** The kinds of the events of the day in the folder, of every computer. */
  const kinds = () => readdirSync(dirname(log)).flatMap((f) => readFileSync(join(dirname(log), f), 'utf8').split('\n').filter(Boolean).map((l) => (JSON.parse(l) as { k: string }).k))
  const request = () => {
    const r = JSON.parse(readFileSync(record, 'utf8')) as Record<string, unknown>
    return [r.state, r.day ?? null, r.block ?? null]
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      const card = page.getByTestId('ask-lighter')
      await card.getByTestId('ask-lighter-change').click({ timeout: 30_000 })
      await page.getByTestId('morning-approve').click()
      const type = page.getByTestId('day-type')
      await expect(type).toContainText(/regeneracyjn/i, { timeout: 30_000 })
      await expect.poll(request, { timeout: 15_000 }).toEqual(['queued', null, null])
      expect(kinds()).toContain('day.snapshot')
      await page.getByRole('button', { name: 'Cofnij' }).last().click()
      await expect(page.getByText('Dzień przywrócony')).toBeVisible({ timeout: 30_000 })
      await expect.poll(request, { timeout: 15_000 }).toEqual(['planned', today, 'q'])
      expect(kinds()).toContain('undo')
      await expect(type).toContainText(/zwyk/i)
      await expect(card).toBeVisible()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
