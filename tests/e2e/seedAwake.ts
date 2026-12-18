/**
 * A data folder whose today is an ordinary day with the blocks given and no night's quiet in it (the bar's lines are
 * not there then – D346): the day's wake 04:00, tomorrow's 12:00 and the ordinary day's bedtime 03:59 of the night after.
 * No sessions that day (answered „nie” – the ordinary template's sessions, D511): nothing else stands between the blocks. A test
 * that needs the bar's lines runs at any hour but the end of the logical day (it says how much of it it needs).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { defaultTemplates, firstComputerRecords } from '../../src/shared/model/defaults'
import { DEFAULT_GENERAL, rdFrom } from '../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS, type RulesSettings } from '../../src/shared/model/settings'
import { paths } from '../../src/shared/data/paths'
import { addDays } from '../../src/shared/time/zone'
import { logicalToday } from './app'

/**
 * `extra` – shared settings of the test on top of the defaults (e.g. `deskChain`, N1); `maxMin` – the ordinary day's
 * maximum (a logical minute; default as the settings' – 19:00, N5).
 */
export function seedAwake(dir: string, blocks: ReadonlyArray<Record<string, unknown>>, o: Partial<RulesSettings> & { maxMin?: number } = {}): { today: string; dayFile: string } {
  const today = logicalToday()
  const { maxMin, ...extra } = o
  const zwykly = { ...DEFAULT_SETTINGS.dayTypes.zwykly, bedtimeMin: 27 * 60 + 59, ...(maxMin != null ? { maxMin } : {}) }
  const settings = { ...DEFAULT_SETTINGS, ...extra, dayTypes: { ...DEFAULT_SETTINGS.dayTypes, zwykly } }
  const records = firstComputerRecords(
    { settings, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} },
    Date.now(),
    'seed'
  )
  const write = (rel: string, value: unknown) => writeJson(dir, rel, value)
  for (const r of records) write(r.rel, r.value)
  write(paths.day(today), { schema: 1, date: today, dayType: 'zwykly', wakeMin: 4 * 60, sessions: NO_SESSIONS, blocks })
  const tomorrow = addDays(today, 1)
  write(paths.day(tomorrow), { schema: 1, date: tomorrow, wakeMin: 12 * 60 })
  return { today, dayFile: join(dir, paths.day(today)) }
}

/**
 * A day of the ordinary type with every session answered „nie” and no blocks of its own: its plan is empty on any weekday (T6249). A day file without
 * a type takes its weekday's (T528) – a Saturday the weekend's template with „Analiza tygodniowa”, Monday to Friday the ordinary one's sessions –, so
 * a test on a day after today otherwise depends on the day CI runs (from Friday 04:00 tomorrow is a Saturday).
 */
export function seedPlainDay(dir: string, date: string, wakeMin?: number): void {
  writeJson(dir, paths.day(date), { schema: 1, date, dayType: 'zwykly', ...(wakeMin != null ? { wakeMin } : {}), sessions: NO_SESSIONS })
}

const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))

function writeJson(dir: string, rel: string, value: unknown): void {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}
