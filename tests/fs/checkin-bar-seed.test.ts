/**
 * The day of the E2E `checkin-bar.spec.ts` (`checkinBarPlan`, D1069) at many hours of its window – the bar's line „Jak się czujesz?” stands from the
 * seed's moment and still a few minutes on (the test's run). The E2E runs on the real clock, so here it is the bar's engine at those hours, on the folder
 * `seedAwake` writes: a moment within a minute (a fraction of it) is what the test meets – the day's `wakeMin` must stay a whole minute (a fraction is
 * no wake: the template's stands and the line comes hours later, T6119).
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { WidgetEngine } from '../../src/main/widget'
import { defaultTemplates, firstComputerRecords } from '@shared/model/defaults'
import { DEFAULT_GENERAL, rdFrom } from '@shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS } from '@shared/model/settings'
import { addDays } from '@shared/time/zone'
import { CHECKIN_BAR_FROM, CHECKIN_BAR_TO, checkinBarPlan } from '../fixtures/checkinBar'

/** A Thursday of winter time (as the E2E's days). */
const TODAY = '2026-12-17'
const roots: string[] = []
afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true })
})

/** The folder of `tests/e2e/seedAwake.ts` (its bedtime 03:59, sessions „nie”) with the E2E's day: its wake, its reminder, its block. */
function seed(dataDir: string, today: string, now: number): void {
  const { wakeMin, afterWake, at } = checkinBarPlan(today, now)
  const zwykly = { ...DEFAULT_SETTINGS.dayTypes.zwykly, bedtimeMin: 27 * 60 + 59 }
  const settings = { ...DEFAULT_SETTINGS, reminders: { morningAfterWakeMin: afterWake, morningBeforeFixedMin: 0, ritualBeforeBedMin: 30 }, dayTypes: { ...DEFAULT_SETTINGS.dayTypes, zwykly } }
  const write = (rel: string, value: unknown) => {
    mkdirSync(dirname(join(dataDir, rel)), { recursive: true })
    writeFileSync(join(dataDir, rel), JSON.stringify(value))
  }
  for (const r of firstComputerRecords({ settings, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} }, now, 'seed')) write(r.rel, r.value)
  const blocks = [{ id: 'w1', categoryId: 'analiza', startMin: at, durationMin: 60, fixed: false, origin: 'user' }]
  write(paths.day(today), { schema: 1, date: today, dayType: 'zwykly', wakeMin, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks })
  write(paths.day(addDays(today, 1)), { schema: 1, date: addDays(today, 1), wakeMin: 12 * 60 })
}

/** The bar's lines at `minute` (logical, with its fraction) and `run` ms later, on the folder seeded at that moment. */
async function linesAt(minute: number, run: number): Promise<{ wakeMin: unknown; first: string[]; later: string[] }> {
  const root = mkdtempSync(join(tmpdir(), 'rd-checkin-bar-seed-'))
  roots.push(root)
  const dataDir = join(root, 'data')
  const clock = { wall: placeLogical(TODAY, minute), mono: 0 }
  seed(dataDir, TODAY, clock.wall)
  const folder = await DataFolder.open({ fs: nodeFs, dataDir, stateDir: join(root, 'state'), computer: 'pca', computerName: 'PC A', appVersion: '1.67.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true })
  const w = new WidgetEngine({
    folder: () => folder,
    timer: async () => ({ ok: true, why: null, confirm: null }),
    edit: async () => [],
    answer: async () => ({ ok: true, why: null, confirm: null }),
    seen: (ids, how) => folder.markSeen(ids, how),
    clickedApp: () => undefined,
    modePrefs: () => ({ sessionMode: true, classMode: true }),
    notices: () => ({ start5: false, hardEnd: false, reserve: false, reminders: false }),
    notify: () => false,
    showMain: () => undefined,
    emit: () => undefined,
    log: () => undefined,
    now: () => clock.wall,
    mono: () => clock.mono
  })
  await w.refresh()
  const first = w.current().lines.map((l) => l.id)
  clock.wall += run
  clock.mono += run
  await w.refresh()
  const later = w.current().lines.map((l) => l.id)
  const wakeMin = (JSON.parse(readFileSync(join(dataDir, paths.day(TODAY)), 'utf8')) as { wakeMin: unknown }).wakeMin
  return { wakeMin, first, later }
}

describe('folder testu E2E „Jak się czujesz?” w pasku okna (D1069)', () => {
  // Its window's ends and the hours between (wake clamped at 04:00, an hour before now, clamped at 12:00), each within a minute.
  for (const minute of [CHECKIN_BAR_FROM + 0.4, 4 * 60 + 26.7, 5 * 60 + 17.3, 6 * 60 + 0.5, 6 * 60 + 14.9, 10 * 60 + 3.2, 13 * 60 + 40.6, CHECKIN_BAR_TO + 0.9]) {
    const clock = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(Math.floor(minute % 60)).padStart(2, '0')}`
    it(`o ${clock}: pobudka w pełnej minucie, linia „Jak się czujesz?” od razu i jeszcze po 3 min testu`, async () => {
      const r = await linesAt(minute, 3 * 60_000)
      expect(Number.isInteger(r.wakeMin)).toBe(true)
      const line = `remind:${TODAY}:checkin`
      expect(r.first).toContain(line)
      expect(r.later).toContain(line)
    })
  }
})
