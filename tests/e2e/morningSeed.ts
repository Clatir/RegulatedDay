/**
 * A data folder with a „heavier” morning (D1108, D1110) for the tests of the computer and of the phone: yesterday not closed with its end of work confirmed
 * at 17:40, the day before with none (its work ended by the planned end alone), today a day whose session asks in the morning, a sprawa due today. The logs
 * are the events the app writes (`Scenario`, `day.create` first).
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { marketDay, type Market } from '../../src/shared/calendar/holidays'
import { paths } from '../../src/shared/data/paths'
import { derivedId } from '../../src/shared/model/ids'
import { DEFAULT_SESSIONS } from '../../src/shared/model/settings'
import { logicalDayOf, placeLogical } from '../../src/shared/time/day'
import { addDays, weekday } from '../../src/shared/time/zone'
import { block, Scenario } from '../unit/engine/dsl'
import { seedAwake } from './seedAwake'

const put = (dir: string, rel: string, value: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), typeof value === 'string' ? value : JSON.stringify(value, null, 2))
}

const MARKETS: readonly Market[] = ['NYSE', 'CME_FX', 'UK', 'PL']

/**
 * The day the test runs in: the last Tuesday–Friday (a session asks, no „Strona B”) with no holiday of any market on it nor in the 7 days ahead – the morning
 * asks about those too, and the run would then have more rows at Christmas than in July.
 */
export function morningDay(now = Date.now()): string {
  const holiday = (day: string) => MARKETS.some((m) => marketDay(m, day).names.length > 0)
  let day = logicalDayOf(now)
  while (weekday(day) < 2 || weekday(day) > 5 || Array.from({ length: 8 }, (_, i) => addDays(day, i)).some(holiday)) day = addDays(day, -1)
  return day
}

export interface MorningSeed {
  today: string
  yesterday: string
  before: string
  at: number
}

/** `sessions` – left asking; `days` – the two days not closed; `due` – the sprawa of today. All on by default; `goals` – left to set;
 * `asked` – yesterday without its end confirmed either (both days ask): its last block ended by itself after two questions without an answer and the
 * computer was used on to 18:30 – the time „Pracowałem do …” explains. */
export function seedMorning(dir: string, o: { sessions?: boolean; days?: boolean; due?: boolean; goals?: boolean; asked?: boolean; hour?: number; blocks?: Record<string, unknown>[] } = {}): MorningSeed {
  const today = morningDay()
  const at = placeLogical(today, o.hour ?? 8 * 60)
  const yesterday = addDays(today, -1)
  const before = addDays(today, -2)
  const plan = o.blocks ?? [
    { id: 'raport', categoryId: 'analiza', startMin: 10 * 60, durationMin: 90, fixed: false, origin: 'user', name: 'Raport tygodniowy' },
    { id: 'obiad', categoryId: 'posilek', startMin: 13 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Obiad' },
    { id: 'notatki', categoryId: 'analiza', startMin: 16 * 60, durationMin: 90, fixed: false, origin: 'user', name: 'Porządkowanie notatek' }
  ]
  const { dayFile } = seedAwake(dir, plan, { at })
  const file = JSON.parse(readFileSync(dayFile, 'utf8')) as Record<string, unknown>
  if (o.sessions !== false) {
    // The day of remote classes asks for every session; the others of the day answered – one question.
    file.dayType = 'zjazd-zdalny'
    file.sessions = Object.fromEntries(DEFAULT_SESSIONS.filter((s) => s.id !== 'ny').map((s) => [s.id, 'no']))
  }
  writeFileSync(dayFile, JSON.stringify(file, null, 2))
  const rd = join(dir, 'rd.json')
  const month = today.slice(0, 7)
  const raw = JSON.parse(readFileSync(rd, 'utf8')) as Record<string, unknown>
  writeFileSync(rd, JSON.stringify({ ...raw, ritualFrom: o.days === false ? today : before, gameFrom: before, ...(o.goals ? {} : { goals: { [month]: { skipped: true } } }) }, null, 2))
  if (o.days !== false)
    for (const [date, ended] of [[before, false], [yesterday, o.asked !== true]] as const) {
      const blocks = [block({ id: 'w1', cat: 'analiza', at: '09:00', min: 120, origin: 'user' }), block({ id: 'w2', cat: 'analiza', at: '16:00', min: 100, origin: 'user' })]
      put(dir, paths.day(date), { schema: 1, date, dayType: 'zwykly', wakeMin: 7 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks })
      const s = new Scenario({ date, plan: blocks, wake: '07:00' }, 'seed')
      s.presence('07:00').start('w1', '09:00').end('w1', '11:00').start('w2', '16:00').end('w2', '17:40')
      if (ended) s.workEnd('17:40')
      if (date === yesterday && !ended) {
        // As the leader writes it: the automatic end with its rule in the place of your click.
        const last = s.events.findLastIndex((e) => (e.k as string) === 'block.end')
        s.events.splice(last, 1)
        s.write([{ id: 'auto-w2', k: 'block.end', block: 'w2', at: s.at('17:40'), done: null, rule: 'twoQuestions', autoRule: 'twoQuestions' }], s.at('18:20')).using('07:00', '18:30')
      }
      const first = s.events[0]!
      const create = { id: derivedId(date, 'day.create'), c: 'seed', n: 999, t: first.t - 1000, l: first.l - 1000, v: first.v, day: date, dom: 'timer', k: 'day.create', snapshot: s.snapshot }
      put(dir, paths.log(date, 'seed'), [create, ...s.events].map((e) => `${JSON.stringify(e)}\n`).join(''))
    }
  if (o.due !== false)
    put(dir, paths.record('request', 'umowa'), { schema: 1, id: 'umowa', kind: 'task', title: 'Umowa', person: null, estimateMin: 30, categoryId: 'inne', note: '', createdAt: at - 86_400_000, state: 'queued', day: null, block: null, list: 'inbox', listDay: null, doneAt: null, dueDate: today })
  return { today, yesterday, before, at }
}

type Written = Record<string, unknown> & { k: string; id: string }
const lines = (file: string): Written[] => readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Written)

/**
 * The events of a day in the folder, of every computer: the undone ones left out. `journal` – this computer's journal file, which has an event at once
 * (its log in the folder follows in the background, T6696): what the app has written, not how fast the disk is.
 */
export function logged(dir: string, date: string, journal?: string): Written[] {
  const folder = dirname(join(dir, paths.log(date, 'seed')))
  let names: string[] = []
  try {
    names = readdirSync(folder)
  } catch {
    if (!journal) return []
  }
  const all = [...new Map([...names.flatMap((n) => lines(join(folder, n))), ...(journal ? lines(journal).filter((e) => e.day === date) : [])].map((e) => [e.id, e])).values()]
  const undone = new Set(all.filter((e) => e.k === 'undo').map((e) => e.target))
  return all.filter((e) => e.k !== 'undo' && !undone.has(e.id))
}

/** A day's file as it stands on the disk. */
export const dayJson = (dir: string, date: string): Record<string, unknown> => JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')) as Record<string, unknown>

/** A sprawa's record as it stands on the disk. */
export const caseJson = (dir: string, id: string): Record<string, unknown> => JSON.parse(readFileSync(join(dir, paths.record('request', id)), 'utf8')) as Record<string, unknown>
