/**
 * A data folder with a whole week gone by in the app (D1129), for the tests of „Co poprawić” at every level: Monday to Sunday live in the real data folder of the
 * main process (`DataFolder` with its clock) – it makes each day from the template, starts what starts by itself, takes the clicks of the timer and closes the
 * days; the block of „Obiad” is put elsewhere by the very edit of a drag. Nothing in the logs is written by hand. Today is the Monday after it, 08:00.
 */
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { marketDay } from '../../src/shared/calendar/holidays'
import { recordEdit } from '../../src/shared/data/merge'
import { paths } from '../../src/shared/data/paths'
import { createDay, dayPlan, templateBlockId } from '../../src/shared/engine/createDay'
import { patchedDay } from '../../src/shared/engine/groupEdit'
import { defaultTemplates, firstComputerRecords } from '../../src/shared/model/defaults'
import { dayFileFrom, planBlock, templateFrom, type PlanBlock, type Template } from '../../src/shared/model/plan'
import { DEFAULT_GENERAL, rdFrom, type GeneralSettings } from '../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { placeLogical } from '../../src/shared/time/day'
import { addDays } from '../../src/shared/time/zone'

type Raw = Record<string, unknown>
/** The real data folder of the main process – by its path (its types belong to another project). */
export interface SeedFolder {
  noteInput(at: number, outside: boolean): void
  check(): Promise<unknown>
  timerClick(a: Raw): Promise<{ ok: boolean; why: string | null }>
  confirmPast(day: string, ids: string[]): Promise<{ ok: boolean; why: string | null }>
  closeDay(day: string, how: string): Promise<{ ok: boolean; why: string | null }>
  userEvents(drafts: Raw[]): Promise<string[]>
  edit(entries: unknown[]): Promise<Array<{ status: string }>>
  readDay(day: string): Promise<{ events: Raw[] }>
  dayFile(day: string): Promise<unknown>
  close(why: string): Promise<void>
}
const FOLDER = '../../src/main/data/folder'
const FSIO = '../../src/main/data/fsio'
/** Playwright compiles a test to CommonJS and maps the aliases (`@shared`) only of what is required; Vitest – of what is imported. */
declare const require: (path: string) => unknown
const vitest = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.VITEST != null
const load = async <T>(path: string): Promise<T> => (vitest ? await import(/* @vite-ignore */ path) : require(path)) as T

/** Monday with a week behind it and a week ahead without a holiday of any market (the morning asks about those too). */
export const WEEK_TODAY = '2026-10-19'
export const WEEK_TEMPLATE = 'roboczy'
export const WEEK_TEMPLATE_NAME = 'Roboczy'

const H = 60
const ofTemplate = (id: string, name: string, categoryId: string, startMin: number | null, durationMin: number, o: Partial<PlanBlock> = {}): PlanBlock => planBlock({ id, name, categoryId, startMin, durationMin, origin: 'template', ...o })
/** The template of the week: „Analiza” 09:00 (1 h), „Obiad” 13:00, „Kawa” after it, „Samotny spacer” 17:30 that nothing starts by itself. */
export const WEEK_BLOCKS = (): PlanBlock[] => [
  ofTemplate('analiza', 'Analiza', 'analiza', 9 * H, 60, { autoStart: false }),
  ofTemplate('obiad', 'Obiad', 'inne', 13 * H, 30, { autoStart: false }),
  ofTemplate('kawa', 'Kawa', 'inne', null, 15, { anchor: 'obiad', autoStart: false }),
  ofTemplate('spacer', 'Samotny spacer', 'inne', 17 * H + 30, 30, { autoStart: false })
]

/** What happens on one of its days: each block by its id in the template. */
export interface WeekDayPlan {
  /** The app not used that day at all: nothing of it in the folder (the day before it stays open). */
  away?: true
  /** Put at that hour of the day by a drag, before it. */
  move?: Record<string, number>
  /** Begun and ended by clicks: from – to (logical minutes). */
  ran?: Record<string, [number, number]>
  /** More of the day's file (its type, „Gorszy dzień” …). */
  file?: Raw
  /** How the next morning closes it (default – „jak zapisano”); null – left open. */
  close?: string | null
  /** Something of its own at the end of the day, with the clock there. */
  more?: (f: SeedFolder, day: string, at: (min: number) => void) => Promise<void>
}

const LUNCH = 14 * H
/** The week of the mock-up: „Obiad” about 14:00 on four days of five, „Analiza” 75 min, „Samotny spacer” never, „Kawa” on two days. */
export const WEEK_DAYS: readonly WeekDayPlan[] = [
  { move: { obiad: LUNCH }, ran: { analiza: [9 * H, 10 * H + 15], obiad: [LUNCH, LUNCH + 30] } },
  { move: { obiad: LUNCH }, ran: { analiza: [9 * H + 5, 10 * H + 20], obiad: [LUNCH + 5, LUNCH + 35] } },
  { move: { obiad: LUNCH }, ran: { analiza: [9 * H, 10 * H + 15], obiad: [LUNCH - 5, LUNCH + 25] } },
  { ran: { analiza: [9 * H, 10 * H + 10], obiad: [LUNCH, LUNCH + 30], kawa: [LUNCH + 30, LUNCH + 45] } },
  { ran: { analiza: [9 * H, 10 * H + 20], obiad: [13 * H, 13 * H + 30], kawa: [13 * H + 30, 13 * H + 45] } }
]

export interface WeekSeed {
  today: string
  /** Its Monday. */
  week: string
  at: number
  template: string
}

export interface WeekOptions {
  days?: readonly WeekDayPlan[]
  blocks?: PlanBlock[]
  general?: Partial<GeneralSettings>
  /** Today's hour (min; 8:00). */
  hour?: number
}

/** The weeks lived in this process, by the name of each – a week takes seconds, so a test file lives each of its weeks once and gets a copy. */
const lived = new Map<string, { dir: string; seed: WeekSeed }>()
/** … and gone with it (`afterAll`). */
export function forgetWeeks(): void {
  for (const { dir } of lived.values()) rmSync(dir, { recursive: true, force: true })
  lived.clear()
}

/** The folder of a week in `dir`: `name` – the week (the same name – the same options). */
export async function seedWeek(dir: string, o: WeekOptions = {}, name = 'makieta'): Promise<WeekSeed> {
  let of = lived.get(name)
  if (!of) {
    const own = mkdtempSync(join(tmpdir(), 'rd-tydzien-'))
    of = { dir: own, seed: await liveWeek(own, o) }
    lived.set(name, of)
  }
  cpSync(of.dir, dir, { recursive: true })
  return of.seed
}

/** The days of `days` from the Monday of the week that ended (the rest of the week – you at the computer, nothing planned), and the folder as they left it. */
async function liveWeek(dir: string, o: WeekOptions): Promise<WeekSeed> {
  const { DataFolder } = await load<{ DataFolder: { open(o: Raw): Promise<SeedFolder> } }>(FOLDER)
  const { nodeFs } = await load<{ nodeFs: unknown }>(FSIO)
  const { days = WEEK_DAYS, blocks = WEEK_BLOCKS() } = o
  const today = WEEK_TODAY
  const week = addDays(today, -7)
  const put = (rel: string, value: unknown) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
  }
  const own: Template = { id: WEEK_TEMPLATE, name: WEEK_TEMPLATE_NAME, dayType: 'zwykly', weekdays: [1, 2, 3, 4, 5], archived: false, versions: [{ from: '2026-01-01', blocks, budgetMin: null, maxMin: null }] }
  const general = { ...DEFAULT_GENERAL, ...o.general }
  const records = firstComputerRecords({ settings: DEFAULT_SETTINGS, general, categories: rdFrom(undefined).categories, people: [], templates: [...defaultTemplates().filter((t) => t.id === 'zwykly'), own], lectures: [], days: {} }, placeLogical(week, 7 * H), 'pca')
  for (const r of records) put(r.rel, r.rel === paths.settings ? { ...r.value, ritualFrom: week, gameFrom: week, goals: { [today.slice(0, 7)]: { skipped: true } } } : r.value)
  // No session on any of these days: nothing else asks in the morning.
  const sessions = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
  for (let i = -7; i <= 8; i++) put(paths.day(addDays(today, i)), { schema: 1, date: addDays(today, i), sessions, ...(i < 0 ? days[i + 7]?.file : {}) })
  const state = mkdtempSync(join(tmpdir(), 'rd-tydzien-stan-'))
  const clock = { now: placeLogical(week, 7 * H + 50) }
  const f = await DataFolder.open({ fs: nodeFs, dataDir: dir, stateDir: state, computer: 'pca', computerName: 'PC A', appVersion: '1.75.0', clock: { wall: () => clock.now, mono: () => clock.now }, holidays: marketDay, oneDriveRunning: () => true, ritualFrom: week, gameFrom: week })
  const ok = (what: string, r: { ok: boolean; why: string | null }) => {
    if (!r.ok) throw new Error(`${what}: ${r.why}`)
  }
  try {
    for (let i = 0; i < 7; i++) {
      const day = addDays(week, i)
      const of = days[i] ?? {}
      if (of.away) continue
      const at = (min: number) => void (clock.now = placeLogical(day, min))
      const id = (b: string) => templateBlockId(day, WEEK_TEMPLATE, b)
      at(8 * H)
      f.noteInput(clock.now, true)
      await f.check()
      if (!(await f.readDay(day)).events.some((e) => e.k === 'day.create')) throw new Error(`${day}: dzień nie powstał`)
      if (i > 0 && !days[i - 1]?.away && days[i - 1]?.close !== null) ok(`zamknięcie ${addDays(day, -1)}`, await f.closeDay(addDays(day, -1), days[i - 1]?.close ?? 'asWritten'))
      for (const [b, startMin] of Object.entries(of.move ?? {})) {
        const raw = (await f.dayFile(day)) as Raw | null
        const file = raw ? dayFileFrom(raw, day) : null
        const snapshot = ((await f.readDay(day)).events.find((e) => e.k === 'day.create') as unknown as { snapshot: ReturnType<typeof createDay> }).snapshot
        const next = patchedDay(raw, day, dayPlan(snapshot, file), [{ id: id(b), patch: { startMin, anchor: null } }])
        const out = await f.edit([recordEdit(paths.day(day), raw, next)])
        if (out.some((x) => x.status !== 'applied')) throw new Error(`${day}: przesunięcie ${b}: ${out.map((x) => x.status).join()}`)
      }
      const clicks = Object.entries(of.ran ?? {}).flatMap(([b, [from, to]]) => [{ min: from, a: { a: 'start', block: id(b) } as Raw }, { min: to, a: { a: 'finish', block: id(b) } as Raw }])
      for (const c of clicks.sort((x, y) => x.min - y.min)) {
        at(c.min)
        f.noteInput(clock.now, true)
        await f.check()
        ok(`${day} ${String(c.a.a)} ${String(c.a.block)}`, await f.timerClick(c.a))
      }
      await of.more?.(f, day, at)
      at(19 * H)
      f.noteInput(clock.now, true)
      await f.check()
    }
  } finally {
    await f.close('quit')
    rmSync(state, { recursive: true, force: true })
  }
  return { today, week, at: placeLogical(today, o.hour ?? 8 * H), template: paths.record('template', WEEK_TEMPLATE) }
}

const DAY_BUT_WALK: WeekDayPlan = { ran: { analiza: [9 * H, 10 * H], obiad: [13 * H, 13 * H + 30], kawa: [13 * H + 30, 13 * H + 45] } }
/** „Samotny spacer” left out on Monday, Tuesday and Wednesday, everything else by the template; the app not used after Thursday morning (it closed Wednesday). */
export const walkMissed: WeekOptions = { days: [DAY_BUT_WALK, DAY_BUT_WALK, DAY_BUT_WALK, {}, { away: true }, { away: true }, { away: true }] }

/** „Analiza” 75 min on its five days, everything else by the template („Samotny spacer” too): the week has one thing to say – a length, from the history of 90 days. */
export const longAnalysis: WeekOptions = {
  days: [...Array.from({ length: 5 }, (): WeekDayPlan => ({ ran: { ...DAY_BUT_WALK.ran, analiza: [9 * H, 10 * H + 15], spacer: [17 * H + 30, 18 * H] } })), {}, { away: true }]
}

/**
 * A week that says one thing only on its Friday: „Samotny spacer” (a rest, 17:30) left out on Wednesday, Thursday and Friday, everything else by the template; the app not
 * used on Monday and Tuesday nor at the weekend, so Friday is still open on Monday morning. `ended` – with its „Koniec pracy” (the row's „jak zapisano” chosen), or its
 * end of work asked. `late` – with something to say before Friday is closed too: „Obiad” put at 14:00 on its three days.
 */
export const openFriday = (ended: boolean, late = false): WeekOptions => {
  const day: WeekDayPlan = late ? { move: { obiad: LUNCH }, ran: { analiza: [9 * H, 10 * H], obiad: [LUNCH, LUNCH + 30], kawa: [LUNCH + 30, LUNCH + 45] } } : DAY_BUT_WALK
  const end: WeekDayPlan['more'] = async (f, _day, at) => {
    at(18 * H)
    const r = await f.timerClick({ a: 'workEnd' })
    if (!r.ok) throw new Error(`koniec pracy: ${r.why}`)
  }
  return {
    blocks: WEEK_BLOCKS().map((b) => (b.id === 'spacer' ? { ...b, categoryId: 'regeneracja' } : b)),
    days: [{ away: true }, { away: true }, day, day, { ...day, close: null, ...(ended ? { more: end } : {}) }, { away: true }, { away: true }]
  }
}

/** The template's record as it stands on the disk – read by the tests. */
export const templateOf = (raw: Raw): Template => templateFrom(raw)!
