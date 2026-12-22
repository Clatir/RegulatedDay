/**
 * RD-pc13 – N2.3 (short night from another computer, „nie” kept across screens), N4.1–N4.3 („Gorszy dzień” in the morning plan).
 * The app's clock at 15:00 of the logical day of the run (ZT1).
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { defaultTemplates, firstComputerRecords } from '../../../../src/shared/model/defaults'
import { RULES_VERSION } from '../../../../src/shared/model/events'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { logicalDayOf, placeLogical } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { hm, readJson, shot, tmp, write } from './helpers'

const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))

/** A data folder with the default settings (ordinary day: bedtime 22:00) and today's file as given. */
function seed(dir: string, at: number, blocks: unknown[], settings = DEFAULT_SETTINGS): string {
  const today = logicalDayOf(at)
  const records = firstComputerRecords(
    { settings, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} },
    at,
    'seed'
  )
  for (const r of records) write(dir, r.rel, r.value)
  write(dir, paths.day(today), { schema: 1, date: today, dayType: 'zwykly', sessions: NO_SESSIONS, blocks })
  return today
}

/** The check-ins of today's logs (every computer): the answers of each. */
function checkins(dir: string, day: string): Array<Record<string, number[]>> {
  const d = join(dir, 'log', day.slice(0, 4), day)
  let names: string[] = []
  try {
    names = readdirSync(d).filter((n) => n.endsWith('.jsonl'))
  } catch {
    return []
  }
  return names.flatMap((n) =>
    readFileSync(join(d, n), 'utf8')
      .split('\n')
      .filter((l) => l.includes('"k":"energy.checkin"'))
      .map((l) => (JSON.parse(l) as { answers: Record<string, number[]> }).answers)
  )
}

/** The steps of the morning plan before the check-in (Side B on a Monday, the goals). */
async function toCheckin(page: Page) {
  await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
  const sideB = page.getByTestId('side-b-done')
  // Side B (a Monday) or the check-in – whichever the plan shows first; never read before either is drawn.
  await expect(sideB.or(page.getByTestId('goals-skip')).or(page.getByTestId('checkin')).first()).toBeVisible({ timeout: 30_000 })
  if (await sideB.isVisible().catch(() => false)) await sideB.click()
  const goals = page.getByTestId('goals-skip')
  await goals.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined)
  if (await goals.isVisible().catch(() => false)) await goals.click()
}

const answer = (page: Page, i: number, label: string) => page.getByTestId(`checkin-${i}`).getByRole('radio', { name: label })

test('N2.3 drugi komputer do 01:40: dopisek na pierwszym, „tak” → „nie”, inny ekran i powrót – „nie” zostaje, przed „Zapisz” bez check-inu, zapisuje się „nie”', async () => {
  const at = runDayAt()
  const dataDir = tmp('n2-3')
  const today = seed(dataDir, at, [])
  const yesterday = addDays(today, -1)
  write(dataDir, paths.day(yesterday), { schema: 1, date: yesterday, dayType: 'zwykly', blocks: [] })
  // Another computer („seed”) typed until 01:40 last night (observed 21:00–02:00).
  const t = (min: number) => placeLogical(yesterday, min)
  const lines: string[] = []
  let n = 0
  const ev = (k: string, ts: number, extra: Record<string, unknown>) => lines.push(JSON.stringify({ id: `seed-${n}`, c: 'seed', n: n++, t: ts, l: ts, v: RULES_VERSION, day: yesterday, dom: 'meta', k, ...extra }))
  ev('observe.from', t(21 * 60), { at: t(21 * 60), why: 'start' })
  for (let m = 21 * 60 + 5; m < 26 * 60; m += 5) ev('observe.alive', t(m), { at: t(m) })
  for (const kind of ['input', 'use']) ev('gap.open', t(25 * 60 + 42), { gap: `seed-${kind}`, kind, from: t(25 * 60 + 40), lastOutside: t(25 * 60 + 40) })
  ev('observe.to', t(26 * 60), { at: t(26 * 60), why: 'quit' })
  mkdirSync(join(dataDir, 'log', yesterday.slice(0, 4), yesterday), { recursive: true })
  writeFileSync(join(dataDir, 'log', yesterday.slice(0, 4), yesterday, 'seed.jsonl'), `${lines.join('\n')}\n`)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 950 }).catch(() => undefined)
      await toCheckin(page)
      try {
        await expect(page.getByTestId('checkin-short-night')).toHaveText(/^Wczoraj przy komputerze do 01:40 \(pora snu (22|21):00\)$/, { timeout: 30_000 })
      } catch (e) {
        await page.getByTestId('morning-plan').scrollIntoViewIfNeeded().catch(() => undefined)
        await shot(page, 'N2.3-x-brak-dopisku')
        test.info().annotations.push({ type: 'plan-poranny', description: ((await page.getByTestId('morning-plan').textContent().catch(() => '')) ?? '').slice(0, 600) })
        throw e
      }
      await expect(answer(page, 1, 'tak')).toHaveAttribute('aria-checked', 'true')
      await page.getByTestId('checkin').scrollIntoViewIfNeeded()
      await shot(page, 'N2.3-1-dopisek-i-tak')
      await answer(page, 1, 'nie').click()
      await expect(answer(page, 1, 'nie')).toHaveAttribute('aria-checked', 'true')
      // Another screen and back.
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('week')).toBeVisible()
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('checkin')).toBeVisible({ timeout: 15_000 })
      await expect(answer(page, 1, 'nie')).toHaveAttribute('aria-checked', 'true')
      await expect(answer(page, 1, 'tak')).toHaveAttribute('aria-checked', 'false')
      expect(checkins(dataDir, today)).toEqual([])
      await page.getByTestId('checkin').scrollIntoViewIfNeeded()
      await shot(page, 'N2.3-2-po-powrocie-nie')
      await page.getByTestId('checkin-save').click()
      await expect.poll(() => checkins(dataDir, today).map((a) => a.head), { timeout: 15_000 }).toEqual([[0, 0]])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

const ROUTINE = { schema: 1, id: 'r', name: 'Poranna', archived: false, normal: [{ id: 'woda', name: 'woda', min: 2 }, { id: 'kot', name: 'kot', min: 8 }], worse: [{ id: 'woda', name: 'woda', min: 2 }] }

test('N4.1 + N4.2 „Gorszy dzień”: przyjęcie (rutyna na później – tak, minięta – nie; granica −1 h, znak, dopisek na karcie), „Cofnij”; drugi raz z ręczną zmianą rutyny – „zostaje: 1 rutyna…”', async () => {
  const at = runDayAt()
  const dataDir = tmp('n4')
  const today = seed(dataDir, at, [
    { id: 'rutPast', categoryId: 'rutyny', startMin: hm(14), durationMin: 10, fixed: true, routine: 'r' },
    { id: 'rutNext', categoryId: 'rutyny', startMin: hm(16), durationMin: 10, fixed: false, routine: 'r' },
    { id: 'work', categoryId: 'analiza', startMin: hm(16, 30), durationMin: 60, fixed: false }
  ])
  write(dataDir, 'routines/r.json', ROUTINE)
  const file = () => readJson(join(dataDir, paths.day(today))) as { routineSteps?: Record<string, { version: string }>; worseDay?: { earlierMin: number; undoneAt?: number | null }; asked?: Record<string, string> }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 950 }).catch(() => undefined)
      await toCheckin(page)
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      const boundary = page.getByTestId('boundary')
      await expect(boundary).toContainText('Propozycja granicy: 17:45', { timeout: 15_000 })
      await page.getByTestId('worse-day').click()
      const line = page.getByRole('status').filter({ hasText: 'Gorszy dzień:' })
      await expect(line).toContainText('Gorszy dzień: 1 rutyna na gorsze dni, granica 17:45 → 16:45')
      await expect(line.getByTestId('toast-action')).toHaveText('Cofnij')
      await expect.poll(() => file().routineSteps?.rutNext?.version, { timeout: 15_000 }).toBe('worse')
      expect(file().routineSteps?.rutPast).toBeUndefined()
      await expect(boundary).toContainText('Propozycja granicy: 16:45')
      await expect(page.getByTestId('boundary-worse')).toHaveText('; gorszy dzień – 1 h wcześniej')
      await expect(page.getByTestId('worse-day-mark')).toContainText('Gorszy dzień')
      await expect(page.getByTestId('worse-day-undo')).toHaveText('Cofnij')
      await page.getByTestId('morning-plan').scrollIntoViewIfNeeded()
      await shot(page, 'N4.1-1-przyjety')
      // N4.2: „Cofnij” at the mark.
      await page.getByTestId('worse-day-undo').click()
      await expect(page.getByRole('status').filter({ hasText: 'Cofnięto gorszy dzień.' })).toBeVisible({ timeout: 15_000 })
      await expect.poll(() => file().routineSteps?.rutNext).toBeUndefined()
      expect(file().asked?.worseDay).toBe('no')
      await expect(boundary).toContainText('Propozycja granicy: 17:45')
      await expect(page.getByTestId('boundary-worse')).toHaveCount(0)
      await expect(page.getByTestId('worse-day-mark')).toHaveCount(0)
      await expect(page.getByTestId('worse-day')).toBeVisible()
      await expect(page.getByTestId('worse-day-proposal')).toHaveCount(0)
      await shot(page, 'N4.2-1-cofniety')
      // The second time: accepted, then the routine set back to „zwykła” by hand, then „Cofnij” from the line.
      await page.getByTestId('worse-day').click()
      await expect.poll(() => file().routineSteps?.rutNext?.version, { timeout: 15_000 }).toBe('worse')
      const line2 = page.getByRole('status').filter({ hasText: 'Gorszy dzień: 1 rutyna' }).last()
      await expect(line2).toBeVisible()
      const tile = page.getByTestId('block-rutNext')
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile.click()
      await page.getByTestId('block-steps').getByTestId('steps-routine-version').getByRole('radio', { name: 'zwykła' }).click()
      await expect.poll(() => file().routineSteps?.rutNext?.version, { timeout: 15_000 }).toBe('normal')
      await page.getByTestId('block-editor-close').click()
      await page.getByTestId('morning-plan').scrollIntoViewIfNeeded()
      await page.getByTestId('worse-day-undo').click()
      const said = page.getByRole('status').filter({ hasText: 'zostaje: 1 rutyna zmieniona w międzyczasie' })
      await expect(said).toBeVisible({ timeout: 15_000 })
      test.info().annotations.push({ type: 'dymek', description: (await said.textContent()) ?? '' })
      expect(file().routineSteps?.rutNext?.version).toBe('normal')
      await expect(page.getByTestId('worse-day-mark')).toHaveCount(0)
      await shot(page, 'N4.2-2-zostaje')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N4.3 propozycja „Gorszy dzień?”: check-in „tak” w dwóch pulach bez ustawienia – brak; ustawienie od dziś – „Gorszy dzień? · Przyjmij · ×”; „×” chowa do końca dnia', async () => {
  const at = runDayAt()
  const dataDir = tmp('n4-3')
  const today = seed(dataDir, at, [{ id: 'work', categoryId: 'analiza', startMin: hm(16, 30), durationMin: 60, fixed: false }])
  const file = () => readJson(join(dataDir, paths.day(today))) as { asked?: Record<string, string>; worseDay?: unknown }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 950 }).catch(() => undefined)
      await toCheckin(page)
      await page.getByTestId('checkin-unfold').click()
      // „tak” in the head (question 1 of 2) and in the body (question 1 of 2).
      await answer(page, 0, 'tak').click()
      await answer(page, 6, 'tak').click()
      await page.getByTestId('checkin-save').click()
      await expect.poll(() => checkins(dataDir, today).length, { timeout: 15_000 }).toBe(1)
      await expect(page.getByTestId('boundary')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('worse-day-proposal')).toHaveCount(0)
      await page.getByTestId('morning-plan').scrollIntoViewIfNeeded()
      await shot(page, 'N4.3-1-bez-ustawienia')
      // Ustawienia → Plan dnia: „od dziś”, the switch on.
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('settings-from-mode').getByRole('radio', { name: 'od dziś' }).click()
      await page.getByTestId('toc-settings-plan').click()
      const toggle = page.getByTestId('settings-plan').getByTestId('setting-worseDay.propose')
      await expect(toggle).toHaveAttribute('aria-checked', 'false')
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-checked', 'true')
      await shot(page, 'N4.3-2-ustawienie')
      await page.getByTestId('nav-today').click()
      const proposal = page.getByTestId('worse-day-proposal')
      await expect(proposal).toBeVisible({ timeout: 20_000 })
      await expect(proposal).toContainText('Gorszy dzień?')
      await expect(page.getByTestId('worse-day-accept')).toHaveText('Przyjmij')
      await expect(page.getByTestId('worse-day-dismiss')).toBeVisible()
      test.info().annotations.push({ type: 'propozycja', description: (await proposal.textContent()) ?? '' })
      await proposal.scrollIntoViewIfNeeded()
      await shot(page, 'N4.3-3-propozycja')
      await page.getByTestId('worse-day-dismiss').click()
      await expect(proposal).toHaveCount(0)
      await expect.poll(() => file().asked?.worseDay).toBe('no')
      expect(file().worseDay ?? null).toBeNull()
      await page.getByTestId('nav-week').click()
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('worse-day-proposal')).toHaveCount(0)
      await shot(page, 'N4.3-4-po-x')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
