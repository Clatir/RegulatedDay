/**
 * D1129: what the logs of a week say for „Co poprawić” – on weeks lived in the real data folder (`weekSeed`: the leader makes the days, the timer's clicks begin and
 * end the blocks, a drag moves them, the days are closed), read back by the hub as the card and the bar read them. The hours and the lengths come from what you
 * clicked or put elsewhere – never from what ran by the plan; a day unlike the others is no habit; the bar's „Zatwierdź” takes none of the fixes – nor closes a list
 * it cannot count, a log of the week not readable now.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DayData, RawRecord } from '@shared/api'
import type { Names } from '@shared/blockName'
import { marketDay } from '@shared/calendar/holidays'
import { recordEdit } from '@shared/data/merge'
import { parsedView } from '@shared/data/parsedView'
import { paths } from '@shared/data/paths'
import { durationHint, hintRulesOf } from '@shared/durationHint'
import { templateBlockId } from '@shared/engine/createDay'
import { fixesFrom, fixesNeedHistory, morningFixes, morningHabits, type MorningWorld } from '@shared/engine/morningInput'
import { morningBarDetail } from '@shared/engine/morningList'
import { fixChange, habitDates, templateWithFixes, type HabitDay, type WeekFix } from '@shared/engine/weekFixes'
import { allDayDraft } from '@shared/model/allDay'
import { templateJson } from '@shared/model/defaults'
import { templateFrom } from '@shared/model/plan'
import { DEFAULT_GENERAL } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { nodeFs } from '../../src/main/data/fsio'
import { DataHub } from '../../src/main/data/hub'
import { forgetWeeks, seedWeek, WEEK_BLOCKS, WEEK_DAYS, WEEK_TEMPLATE, WEEK_TODAY, type WeekDayPlan } from '../e2e/weekSeed'

type Logged = Record<string, unknown> & { k: string }
const DEFAULT_RULES = hintRulesOf(DEFAULT_GENERAL)
const MON = addDays(WEEK_TODAY, -7)
let top: string
let dir: string
const open: DataHub[] = []
beforeEach(() => {
  top = mkdtempSync(join(tmpdir(), 'rd-poprawki-'))
  dir = join(top, 'data')
})
afterEach(async () => {
  for (const h of open.splice(0)) await h.close('quit')
  vi.useRealTimers()
  vi.restoreAllMocks()
  rmSync(top, { recursive: true, force: true })
})

afterAll(forgetWeeks)
// A week is lived in the first test that needs it.
vi.setConfig({ testTimeout: 90_000 })

async function week(o: Parameters<typeof seedWeek>[1], name?: string, pc = 'pca') {
  const seed = await seedWeek(dir, o, name)
  vi.useFakeTimers({ toFake: ['Date'], now: seed.at })
  const hub = new DataHub({ userData: join(top, pc), computer: () => pc, computerName: pc, appVersion: '1.75.0', runId: `run-${pc}`, holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, ritualScreens: true, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
  open.push(hub)
  expect(await hub.open(dir)).toBe(true)
  const view = await hub.view()
  const world: MorningWorld = { ...parsedView(view), calibration: false }
  const days: Record<string, DayData> = Object.fromEntries(await Promise.all(habitDates(seed.today).map(async (d) => [d, await hub.day(d)] as const)))
  const history = await hub.durationHistory()
  const names: Names = { rd: world.rd, settings: DEFAULT_SETTINGS, routines: world.routines, requests: world.requests }
  /** The days counted as the card counts them; `change` – another state of what they are read with. */
  const habits = (change: { file?: (d: string, raw: RawRecord) => RawRecord; events?: (d: string, list: Logged[]) => Logged[]; world?: Partial<MorningWorld> } = {}): HabitDay[] => {
    const { file = (_d, raw) => raw, events = (_d, list) => list } = change
    const read = Object.fromEntries(Object.entries(days).map(([d, x]) => [d, { ...x, dayFile: file(d, x.dayFile ?? {}), events: events(d, x.events as Logged[]) as DayData['events'] }]))
    return morningHabits(seed.today, read, { ...world, ...change.world }, seed.at)!
  }
  const fixes = (h: HabitDay[], w: Partial<MorningWorld> = {}): WeekFix[] => morningFixes(seed.today, h, { ...world, ...w }, names, history)!
  return { seed, hub, view, world, names, history, habits, fixes }
}
const said = (list: readonly WeekFix[]) =>
  list.map((f) => {
    const c = fixChange(f)
    return `${f.preset ? 'x' : '-'} ${f.text} | ${'words' in c ? c.words : `${c.was} → ${c.to}`}`
  })
const of = (h: readonly HabitDay[], block: string) => h.flatMap((d) => d.blocks.filter((b) => b.block === block))

describe('„Co poprawić” z prawdziwych zapisów tygodnia (D1129)', () => {
  it('makieta: „Obiad” 4 z 5 dni około 14:00, „Analiza” trwa 75 min, „Samotny spacer” 0 z 5 – usunięcie niezaznaczone, bez kosztów', async () => {
    const w = await week({})
    const h = w.habits()
    expect(h.map((d) => d.ordinary)).toEqual([true, true, true, true, true, false, false])
    expect(fixesNeedHistory(h, w.world)).toBe(true)
    expect(said(w.fixes(h))).toEqual(['x Obiad: 4 z 5 dni około 14:00 | 13:00 → 14:00', 'x Analiza: zwykle trwa 1 h 15 min | 1 h → 1 h 15 min', '- Samotny spacer: 0 z 5 dni | usuń z szablonu'])
    // The block „po bloku” has no hour of its own to change; a day outside the week (Saturday, Sunday – another template) says nothing of this one.
    expect(of(h, 'kawa').every((b) => b.startMin === null)).toBe(true)
    expect(w.fixes(h).every((f) => ['start', 'length', 'remove'].includes(f.kind))).toBe(true)
  })

  it('pasek liczy to samo: „Zatwierdź” mówi, co zostaje, i ani nie przyjmuje poprawek, ani nie zamyka listy', async () => {
    const w = await week({})
    const m = (await w.hub.morning!.list())!
    expect(m.write.waits).toEqual([{ row: 'sideB', label: '3 poprawki szablonu', why: 'przyjmuje je tylko „Przyjmij zaznaczone”' }])
    expect(morningBarDetail(m.write).whole).toMatch(/^Zapisze: check-in jak zwykle, wczoraj jak zapisano, granica \d\d:\d\d\. Bez odpowiedzi zostaje: 3 poprawki szablonu \(przyjmuje je tylko „Przyjmij zaznaczone”\)$/)
    const before = readFileSync(join(dir, w.seed.template), 'utf8')
    const why: string[] = []
    expect((await w.hub.morning!.approve(m, (x) => why.push(x)))?.text).toMatch(/^Zapisano 2 odpowiedzi/)
    expect(why).toEqual([])
    expect(readFileSync(join(dir, w.seed.template), 'utf8')).toBe(before)
    expect((JSON.parse(readFileSync(join(dir, paths.day(w.seed.today)), 'utf8')) as RawRecord).asked).toBeUndefined()
  })

  it('logu jednego dnia nie da się teraz odczytać: tydzień jest nieznany – „Zatwierdź” listy nie zamyka, a po odczycie wraca cała', async () => {
    // Friday's log of another computer, held by OneDrive for a moment.
    const held = join(dir, paths.log(addDays(MON, 4), 'pca'))
    let locked = true
    const read = nodeFs.read
    vi.spyOn(nodeFs, 'read').mockImplementation((abs) => (locked && abs === held ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' })) : read(abs)))
    const w = await week({}, undefined, 'pcb')
    const days = async () => Object.fromEntries(await Promise.all(habitDates(w.seed.today).map(async (d) => [d, await w.hub.day(d)] as const)))
    expect((await days())[addDays(MON, 4)]).toMatchObject({ complete: false, away: false })
    expect(morningHabits(w.seed.today, await days(), w.world, w.seed.at)).toBeNull()
    const m = (await w.hub.morning!.list())!
    expect(m.write.rows).not.toContain('sideB')
    expect(m.write.waits).toEqual([{ row: 'sideB', label: 'Strona B tygodnia', why: 'poprawki szablonu nie są jeszcze policzone' }])
    expect((await w.hub.morning!.approve(m, () => undefined))?.text).toMatch(/^Zapisano/)
    expect((JSON.parse(readFileSync(join(dir, paths.day(w.seed.today)), 'utf8')) as RawRecord).asked).toBeUndefined()
    locked = false
    expect(said(morningFixes(w.seed.today, morningHabits(w.seed.today, await days(), w.world, w.seed.at), w.world, w.names, await w.hub.durationHistory())!)).toHaveLength(3)
  })

  it('historii 90 dni nie da się odczytać, a tydzień ma długości – lista nieznana, nie lista bez nich; podpowiedź wyłączona – lista bez długości', async () => {
    const w = await week({})
    const h = w.habits()
    const count = (history: typeof w.history | null, world = w.world) => morningFixes(w.seed.today, h, world, w.names, history)
    expect(count(null)).toBeNull()
    // The folder away and nothing of it counted before.
    expect(count({ ...w.history, days: 0, unreadable: 90, missing: 90, byCategory: {} })).toBeNull()
    // Some days not read now but remembered – the history stands.
    expect(count({ ...w.history, days: 0, unreadable: 90, missing: 3 })).toHaveLength(3)
    vi.spyOn(w.hub.service!.folder, 'durationHistory').mockRejectedValue(new Error('EBUSY'))
    expect((await w.hub.morning!.list())!.write.waits.map((x) => x.why)).toEqual(['poprawki szablonu nie są jeszcze policzone'])
    const off = { ...w.world, rd: { ...w.world.rd, general: { ...w.world.rd.general, durationHints: false } } }
    expect(count(null, off)!.map((f) => f.kind)).toEqual(['start', 'remove'])
  })

  it('przegląd kalibracji mówi tę samą długość co lista, a po przyjęciu już jej nie proponuje', async () => {
    const w = await week({ days: WEEK_DAYS.map((d) => ({ ...d, close: 'ritual' })) }, 'rytual')
    const length = w.fixes(w.habits()).find((f) => f.kind === 'length')!
    const review = async () => (await w.hub.calibration()).time.flatMap((p) => p.blocks).filter((b) => b.template === WEEK_TEMPLATE)
    expect(await review()).toEqual([{ template: WEEK_TEMPLATE, block: 'analiza', fromMin: 60, toMin: length.to }])
    const raw = JSON.parse(readFileSync(join(dir, w.seed.template), 'utf8')) as RawRecord
    const r = templateWithFixes(templateFrom(raw)!, [length], fixesFrom(w.seed.today))
    if (typeof r === 'string') throw new Error(r)
    expect((await w.hub.edit([recordEdit(w.seed.template, raw, templateJson(r.template, raw))!])).map((o) => o.status)).toEqual(['applied'])
    expect(await review()).toEqual([])
  })

  it('co poszło samo według planu nie jest dowodem; godzina, na którą blok przesunięto, i blok, który się odbył – są', async () => {
    const H = 60
    const LUNCH = 14 * H
    const plan = (day: string, id: string) => templateBlockId(day, WEEK_TEMPLATE, id)
    const blocks = WEEK_BLOCKS().filter((b) => b.id !== 'kawa').map((b) => (b.id === 'analiza' ? { ...b, autoStart: true, fixed: true } : b.id === 'obiad' ? { ...b, autoStart: true } : b))
    // „Analiza” (fixed) begins by itself at 9:00 and is ended by a click at 9:40; „Obiad” put at 14:00 begins there by itself; „Spacer” – „odbył się” pressed at 18:30.
    const day = (move: boolean, type?: string): WeekDayPlan => ({
      ...(move ? { move: { obiad: LUNCH } } : {}),
      more: async (f, date, at) => {
        for (const [min, a] of [[9 * H, null], [9 * H + 10, null], [9 * H + 40, { a: 'finish', block: plan(date, 'analiza') }], [move ? LUNCH : 13 * H, null], [(move ? LUNCH : 13 * H) + 10, null], [(move ? LUNCH : 13 * H) + 25, { a: 'finish', block: plan(date, 'obiad') }]] as const) {
          at(min)
          f.noteInput(placeLogical(date, min), true)
          await f.check()
          if (a) expect((await f.timerClick({ ...a })).ok).toBe(true)
        }
        at(18 * H + 30)
        await f.check()
        expect((await f.confirmPast(date, [plan(date, 'spacer')])).ok).toBe(true)
        if (!type) return
        // The day's type changed in the evening – the event of its dialog (`applyTypeChange`).
        await f.userEvents([{ k: 'day.snapshot', day: date, at: Date.now(), dayType: type, reason: 'type', max: placeLogical(date, 21 * H), minRegen: null }])
      }
    })
    const w = await week({ blocks, days: [day(true), day(true), day(true), day(false, 'regeneracyjny'), day(false)] }, 'wedlug-planu')
    const h = w.habits().filter((d) => d.ordinary)
    expect(h.map((d) => d.date)).toEqual([0, 1, 2, 4].map((i) => addDays(MON, i)))
    // The hint itself counts them („zwykle trwa 40 min” – its own rule), the week does not: no length here.
    expect(durationHint(w.history.byCategory.analiza, 60, DEFAULT_RULES)?.minutes).toBe(40)
    expect(of(h, 'analiza').map((b) => [b.at, b.minutes, b.used])).toEqual(Array(4).fill([null, null, true]))
    expect(of(h, 'spacer').map((b) => [b.at, b.minutes, b.used])).toEqual(Array(4).fill([null, null, true]))
    expect(of(h, 'obiad').map((b) => b.at)).toEqual([LUNCH, LUNCH, LUNCH, null])
    expect(said(w.fixes(w.habits()))).toEqual(['x Obiad: 3 z 4 dni około 14:00 | 13:00 → 14:00'])
  })

  it('dzień niezwykły nie udaje nawyku: wolne, zmiana typu, gorszy dzień, „Wstałem teraz”, własna pobudka, święto, wyjazd', async () => {
    const free: WeekDayPlan[] = WEEK_DAYS.map((d, i) => (i === 3 ? { ...d, close: 'free' } : d))
    const w = await week({ days: free }, 'jeden-wolny')
    // Thursday closed as „wolne” in its evening: three days with the lunch about 14:00 are left of four.
    const h = w.habits()
    expect(h.map((d) => d.ordinary)).toEqual([true, true, true, false, true, false, false])
    expect(said(w.fixes(h))).toEqual(['x Obiad: 3 z 4 dni około 14:00 | 13:00 → 14:00', 'x Analiza: zwykle trwa 1 h 15 min | 1 h → 1 h 15 min', '- Samotny spacer: 0 z 4 dni | usuń z szablonu'])
    // A day neither closed nor frozen: what did not happen on it is not known; what did, is.
    const openDay = w.habits({ events: (d, list) => (d === MON ? list.filter((e) => e.k !== 'ritual.close' && e.k !== 'day.freeze') : list) })
    expect(of(openDay, 'spacer').map((b) => b.used)).toEqual([null, false, false, false, false])
    expect(of(openDay, 'obiad')[0]!.at).toBe(14 * 60)
    // Nothing of the day recorded by you: a day closed so says nothing of the blocks missing in it.
    const empty = w.habits({ events: (_d, list) => list.filter((e) => !e.k.startsWith('block.')) })
    expect(empty.flatMap((d) => d.blocks).every((b) => b.used === null && b.at === null && b.minutes === null)).toBe(true)
    expect(said(w.fixes(empty))).toEqual([])
    const only = (d: string) => (raw: RawRecord, more: RawRecord) => ({ ...raw, ...(d === MON ? more : {}) })
    const without = (more: RawRecord) => w.habits({ file: (d, raw) => only(d)(raw, more) })[0]!.ordinary
    expect(without({})).toBe(true)
    expect(without({ asked: { lateWake: 'yes' } })).toBe(false)
    expect(without({ asked: { lateWake: 'now' } })).toBe(false)
    expect(without({ asked: { lateWake: 'no' } })).toBe(true)
    expect(without({ wakeMin: 8 * 60 })).toBe(false)
    expect(without({ worseDay: { at: placeLogical(MON, 600), earlierMin: 60 } })).toBe(false)
    // Taken back – a day as the others.
    expect(without({ worseDay: { at: placeLogical(MON, 600), earlierMin: 60, undoneAt: placeLogical(MON, 610) } })).toBe(true)
    const trip = { ...allDayDraft('wyjazd', addDays(MON, 1), addDays(MON, 2)), title: 'Wyjazd', free: true }
    expect(w.habits({ world: { allDay: [trip] } }).map((d) => d.ordinary)).toEqual([true, false, false, false, true, false, false])
    expect(w.habits({ world: { allDay: [{ ...trip, free: false }] } }).map((d) => d.ordinary)).toEqual([true, true, true, false, true, false, false])
    // Two ordinary days with the lunch at 14:00 are too few.
    expect(said(w.fixes(w.habits({ world: { allDay: [trip] } })))).toEqual([])
  })
})
