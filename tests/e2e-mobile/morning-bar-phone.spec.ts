// D1109: telefon – „Zatwierdź” planu porannego bez rozwijania paska: zwinięta linia pyta „Jak się czujesz?”, pod nią od razu wiersz „Plan poranny czeka · Zatwierdź ·
// Otwórz” z listą tego, co zostaje bez zmian; jedno dotknięcie zapisuje cały poranek, „Cofnij” w tym samym miejscu go cofa. D1111: „Check-in przyjęty: jak zwykle · Zmień”.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { paths } from '../../src/shared/data/paths'
import { acceptedCheckinEvent, USUAL_ANSWERS } from '../../src/shared/engine/checkin'
import { derivedId } from '../../src/shared/model/ids'
import { block, Scenario } from '../unit/engine/dsl'
import type { MorningSeed } from '../e2e/morningSeed'
import { closeMorningPhones, kinds, logged, openMorning, reach, shot } from './morningPhone'
import { go } from './przegladPhone'

test.afterEach(closeMorningPhones)

/** 07:00: the wake 04:00, the reminder from 04:30 to 07:30. */
const MORNING = { hour: 7 * 60 }
const row = (page: Page) => page.getByTestId('bar-phone-row')
/** What pokes out of the screen's width in the head (nothing may), and what is cut in its own box. */
const outside = (page: Page) =>
  row(page).evaluate((el) => {
    const right = document.documentElement.clientWidth
    return [...el.querySelectorAll('button, span')].filter((x) => x.getBoundingClientRect().right > right + 0.5 || x.getBoundingClientRect().left < -0.5 || x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflow === 'hidden').map((x) => x.textContent)
  })

test('wiersz pod linią: „Zatwierdź” zapisuje cały poranek bez zmian, „Cofnij” go cofa (D1109)', async ({ page }) => {
  const { srv, seed } = await openMorning(page, { width: 390, height: 844 }, MORNING)
  await expect(page.getByTestId('bar-phone-text')).toHaveText('Jak się czujesz?')
  await expect(row(page)).toContainText('Plan poranny czeka', { timeout: 15_000 })
  await expect(row(page).getByRole('button')).toHaveText(['Zatwierdź', 'Otwórz'])
  await expect(row(page)).toContainText('Zapisze: check-in jak zwykle, wczoraj jak zapisano')
  await shot(page, 'tel-pasek-390')
  expect(await outside(page)).toEqual([])
  for (const id of ['bar-act-remind-approve', 'bar-act-remind-open']) expect(await reach(page, id)).toBeGreaterThanOrEqual(44)

  // A moment after the row came the axis slides and takes no touch (D1126).
  await expect(page.locator('html')).not.toHaveAttribute('data-row-fresh', /.*/)
  await row(page).getByRole('button', { name: /^Zatwierdź/ }).tap()
  await expect(row(page)).toContainText('Zapisano 4 odpowiedzi', { timeout: 15_000 })
  await expect(row(page).getByRole('button')).toHaveText(['Cofnij'])
  await shot(page, 'tel-pasek-390-po')
  await expect.poll(() => logged(srv, seed.today).filter((e) => e.k === 'energy.checkin').map((e) => e.answers), { timeout: 30_000 }).toEqual([USUAL_ANSWERS])
  await expect.poll(() => kinds(srv, seed.yesterday, 'ritual.close'), { timeout: 30_000 }).toEqual(['ritual.close'])
  expect(kinds(srv, seed.before, 'ritual.close')).toEqual([])
  expect(kinds(srv, seed.today, 'boundary.approve')).toEqual(['boundary.approve'])
})

test('„Cofnij” wiersza cofa cały poranek; „jak zwykle” w linii zostawia plan z „Zatwierdź” i „nie dziś” (D1109)', async ({ page }) => {
  const { srv, seed } = await openMorning(page, { width: 390, height: 844 }, MORNING)
  await expect(row(page).getByRole('button')).toHaveText(['Zatwierdź', 'Otwórz'], { timeout: 15_000 })
  await row(page).getByRole('button', { name: /^Zatwierdź/ }).click()
  await expect(row(page).getByRole('button')).toHaveText(['Cofnij'], { timeout: 15_000 })
  await row(page).getByRole('button', { name: 'Cofnij' }).click()
  await expect(page.getByTestId('bar-phone-text')).toHaveText('Jak się czujesz?', { timeout: 15_000 })
  await expect.poll(() => [...kinds(srv, seed.today, 'energy.checkin', 'boundary.approve', 'boundary.undo'), ...kinds(srv, seed.yesterday, 'ritual.close')], { timeout: 30_000 }).toEqual(['boundary.approve', 'boundary.undo'])
  // The check-in alone: its result with „Cofnij” first, then the plan with all its answers.
  await page.getByTestId('bar-phone-main').click()
  await expect(row(page)).toContainText('Check-in: jak zwykle', { timeout: 15_000 })
  await expect(row(page).getByRole('button')).toHaveText(['Zatwierdź', 'Otwórz', 'nie dziś'], { timeout: 20_000 })
  await expect(row(page)).not.toContainText('check-in jak zwykle')
})

test('320 px i tekst 130 %: nic uciętego, pole dotyku 44 pt (D1109)', async ({ page }) => {
  await openMorning(page, { width: 320, height: 640 }, MORNING)
  await expect(row(page).getByRole('button')).toHaveText(['Zatwierdź', 'Otwórz'], { timeout: 15_000 })
  await shot(page, 'tel-pasek-320')
  expect(await outside(page)).toEqual([])
  for (const id of ['bar-act-remind-approve', 'bar-act-remind-open']) expect(await reach(page, id)).toBeGreaterThanOrEqual(44)
  await page.setViewportSize({ width: 390, height: 844 })
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: '130 %' }).click()
  await expect.poll(() => page.evaluate(() => document.documentElement.clientWidth)).toBe(300)
  await go(page, 'today')
  await expect(row(page).getByRole('button')).toHaveText(['Zatwierdź', 'Otwórz'])
  await shot(page, 'tel-pasek-130')
  expect(await outside(page)).toEqual([])
})

/** „Raport” begun at 10:00 and the check-in accepted then, as the app logged them; the setting on. */
function accepted(dir: string, seed: MorningSeed): void {
  const rd = join(dir, paths.settings)
  const raw = JSON.parse(readFileSync(rd, 'utf8')) as Record<string, unknown>
  writeFileSync(rd, JSON.stringify({ ...raw, general: { ...(raw.general as object), checkinAuto: true } }))
  const s = new Scenario({ date: seed.today, plan: PLAN, wake: '04:00' }, 'seed')
  s.presence('09:30').start('raport', '10:00').write([{ ...acceptedCheckinEvent([], seed.today, s.at('10:00')), dom: 'energy' }], s.at('10:01'))
  const first = s.events[0]!
  const create = { id: derivedId(seed.today, 'day.create'), c: 'seed', n: 999, t: first.t - 1000, l: first.l - 1000, v: first.v, day: seed.today, dom: 'timer', k: 'day.create', snapshot: s.snapshot }
  const log = join(dir, paths.log(seed.today, 'seed'))
  mkdirSync(dirname(log), { recursive: true })
  writeFileSync(log, [create, ...s.events].map((e) => `${JSON.stringify(e)}\n`).join(''))
}
const PLAN = [block({ id: 'raport', cat: 'analiza', at: '10:00', min: 90, origin: 'user' }), block({ id: 'obiad', cat: 'posilek', at: '13:00', min: 30, origin: 'user' })]

test('przyjęty check-in: wiersz „Check-in przyjęty: jak zwykle · Zmień”, „Zmień” otwiera pytania na karcie (D1111)', async ({ page }) => {
  const { srv, seed } = await openMorning(page, { width: 390, height: 844 }, { hour: 10 * 60 + 2, sessions: false, days: false, due: false, blocks: PLAN.map((b) => ({ ...b })), prepare: accepted })
  await expect(row(page)).toContainText('Check-in przyjęty: jak zwykle', { timeout: 15_000 })
  await expect(row(page).getByRole('button')).toHaveText(['Zmień', '×'])
  await shot(page, 'tel-przyjety-390')
  expect(await outside(page)).toEqual([])
  await page.getByTestId('bar-act-checkinAuto-change').click()
  await expect(page.getByTestId('checkin-questions')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('checkin')).toContainText('Check-in przyjęty: jak zwykle')
  await page.getByTestId('checkin-0').getByRole('radio', { name: 'tak' }).click()
  await shot(page, 'tel-przyjety-390-zmien')
  await page.getByTestId('morning-approve').click()
  await expect.poll(() => logged(srv, seed.today).filter((e) => e.k === 'energy.checkin').length, { timeout: 30_000 }).toBe(1)
  await expect(page.getByTestId('bar-line-checkinAuto')).toHaveCount(0)
  await expect(page.getByTestId('morning-state')).not.toContainText('przyjęty')
})
